import { NextResponse } from 'next/server';
import { createServiceSupabaseClient } from '../../../../lib/server-supabase';
import { normalizeOrder } from '../../../../lib/order-status';
import { generateOrderAccessToken } from '../../../../lib/order-access-token';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { normalizeGhanaPhone } from '../../../../lib/ghana-phone';

export const dynamic = 'force-dynamic';

function normalizePhone(value = '') {
  return normalizeGhanaPhone(value) || String(value || '').replace(/\s/g, '');
}

export async function POST(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const rl = checkRateLimit(`order-lookup:${ip}`, { maxAttempts: 10, windowMs: 60 * 1000 });

  if (!rl.allowed) {
    return NextResponse.json(
      { message: 'Too many lookup attempts. Please wait a minute and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }

  let orderId = '';
  let phone = '';

  try {
    const body = await request.json();
    orderId = String(body.orderId || '').trim();
    phone = normalizePhone(body.phone);
  } catch {
    return NextResponse.json({ message: 'Invalid request body.' }, { status: 400 });
  }

  if (!orderId || !phone) {
    return NextResponse.json({ message: 'Order ID and phone number are required.' }, { status: 400 });
  }

  const supabase = createServiceSupabaseClient();
  const { data: order, error } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (error || !order || normalizePhone(order.customer_phone) !== phone) {
    return NextResponse.json({ message: 'We could not find a matching order.' }, { status: 404 });
  }

  return NextResponse.json({
    order: normalizeOrder(order),
    orderAccessToken: generateOrderAccessToken(order.id, order.customer_phone),
  });
}
