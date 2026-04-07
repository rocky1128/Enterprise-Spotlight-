import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createServerSupabaseClient, getAuthenticatedUser } from '../../../../../lib/server-supabase';
import { verifyPaystackTransaction } from '../../../../../lib/paystack-server';
import { verifyOrderAccessToken } from '../../../../../lib/order-access-token';

function normalizePhone(value = '') {
  return value.replace(/\s/g, '');
}

function normalizeCurrencyAmount(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return null;
  }

  return Number(numeric.toFixed(2));
}

function buildUpdatedNotes(existingNotes = '', paymentReference = '') {
  const cleanedSegments = existingNotes
    .split('|')
    .map((segment) => segment.trim())
    .filter(Boolean)
    .filter((segment) => !segment.startsWith('Payment ref:'));

  if (paymentReference) {
    cleanedSegments.push(`Payment ref: ${paymentReference}`);
  }

  return cleanedSegments.join(' | ') || '[Online Order]';
}

function createPrivilegedSupabaseClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function POST(request, { params }) {
  const { accessToken, user } = await getAuthenticatedUser(request);

  const body = await request.json();
  const privilegedSupabase = createPrivilegedSupabaseClient();
  const orderReader = privilegedSupabase || createServerSupabaseClient();
  const { data: existingOrder, error: orderError } = await orderReader
    .from('orders')
    .select('*')
    .eq('id', params.id)
    .single();

  if (orderError || !existingOrder) {
    return NextResponse.json({ message: 'Order not found' }, { status: 404 });
  }

  let authorized = false;

  if (user && accessToken) {
    const supabase = createServerSupabaseClient(accessToken);
    const { data: profile } = await supabase
      .from('customers')
      .select('phone')
      .eq('id', user.id)
      .single();

    authorized = Boolean(profile?.phone && normalizePhone(profile.phone) === normalizePhone(existingOrder.customer_phone));
  }

  if (!authorized) {
    const accessTokenParam = request.nextUrl.searchParams.get('token') || '';
    authorized = Boolean(
      accessTokenParam
      && verifyOrderAccessToken(existingOrder.id, existingOrder.customer_phone, accessTokenParam),
    );
  }

  if (!authorized) {
    const phoneParam = request.nextUrl.searchParams.get('phone') || '';
    authorized = Boolean(normalizePhone(phoneParam) && normalizePhone(phoneParam) === normalizePhone(existingOrder.customer_phone));
  }

  if (!authorized) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }

  const paymentReference = String(body.paymentReference || '').trim();
  if (!paymentReference) {
    return NextResponse.json({ message: 'Payment reference is required' }, { status: 400 });
  }

  let verification;

  try {
    verification = await verifyPaystackTransaction(paymentReference);
  } catch (error) {
    console.error('Confirm payment verification error:', error);
    return NextResponse.json({ message: 'Could not verify payment right now' }, { status: 502 });
  }

  if (!verification.success) {
    return NextResponse.json({ message: verification.message || 'Payment has not been confirmed' }, { status: 400 });
  }

  if (!verification.orderId || verification.orderId !== params.id) {
    return NextResponse.json({ message: 'Payment reference does not belong to this order' }, { status: 400 });
  }

  const verifiedAmount = normalizeCurrencyAmount(verification.amount);
  const expectedAmount = normalizeCurrencyAmount(existingOrder.total);

  if (verifiedAmount === null || expectedAmount === null || verifiedAmount !== expectedAmount) {
    return NextResponse.json({ message: 'Payment amount does not match this order' }, { status: 400 });
  }

  const orderWriter = privilegedSupabase || createServerSupabaseClient();
  const { data, error } = await orderWriter
    .from('orders')
    .update({
      status: 'paid',
      paid_at: verification.paidAt || new Date().toISOString(),
      last_modified: new Date().toISOString(),
      payment_method: body.paymentMethod || verification.channel || existingOrder.payment_method || 'mobile_money',
      payment_amount: verifiedAmount,
      notes: buildUpdatedNotes(existingOrder.notes, verification.reference || paymentReference),
    })
    .eq('id', params.id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ message: 'Failed to confirm payment' }, { status: 500 });
  }

  return NextResponse.json({ order: data });
}
