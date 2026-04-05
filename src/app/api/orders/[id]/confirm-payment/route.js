import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getAuthenticatedUser } from '../../../../../lib/server-supabase';
import { verifyPaystackTransaction } from '../../../../../lib/paystack-server';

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

export async function POST(request, { params }) {
  const { accessToken, user } = await getAuthenticatedUser(request);

  if (!user || !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const supabase = createServerSupabaseClient(accessToken);

  const { data: profile } = await supabase
    .from('customers')
    .select('phone')
    .eq('id', user.id)
    .single();

  const { data: existingOrder, error: orderError } = await supabase
    .from('orders')
    .select('*')
    .eq('id', params.id)
    .single();

  if (orderError || !existingOrder) {
    return NextResponse.json({ message: 'Order not found' }, { status: 404 });
  }

  if (!profile?.phone || normalizePhone(profile.phone) !== normalizePhone(existingOrder.customer_phone)) {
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

  const { data, error } = await supabase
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
