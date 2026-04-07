import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { verifyPaystackTransaction } from '../../../../lib/paystack-server';
import { createServiceSupabaseClient } from '../../../../lib/server-supabase';

function buildUpdatedNotes(existingNotes = '', paymentReference = '') {
  const cleanedSegments = String(existingNotes || '')
    .split('|')
    .map((segment) => segment.trim())
    .filter(Boolean)
    .filter((segment) => !segment.startsWith('Payment ref:'));

  if (paymentReference) {
    cleanedSegments.push(`Payment ref: ${paymentReference}`);
  }

  return cleanedSegments.join(' | ') || '[Online Order]';
}

function isValidWebhookSignature(body, signature, secretKey) {
  const normalizedSignature = String(signature || '').trim();
  if (!normalizedSignature || !secretKey) {
    return false;
  }

  try {
    const expectedHash = crypto
      .createHmac('sha512', secretKey)
      .update(body)
      .digest('hex');

    const expectedBuffer = Buffer.from(expectedHash, 'hex');
    const providedBuffer = Buffer.from(normalizedSignature, 'hex');

    return expectedBuffer.length === providedBuffer.length
      && crypto.timingSafeEqual(expectedBuffer, providedBuffer);
  } catch {
    return false;
  }
}

/**
 * POST /api/paystack/webhook
 * Paystack sends webhook events here when payment status changes.
 * This is the most reliable way to confirm payment — even if the client
 * loses connection, the webhook will still fire.
 */
export async function POST(request) {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;

  if (!secretKey) {
    return NextResponse.json({ error: 'Not configured' }, { status: 500 });
  }

  // Verify webhook signature
  const body = await request.text();
  const signature = request.headers.get('x-paystack-signature');

  if (!isValidWebhookSignature(body, signature, secretKey)) {
    console.error('Invalid Paystack webhook signature');
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let event;
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  // Only handle successful charges
  if (event.event === 'charge.success') {
    const { reference, amount, metadata, paid_at } = event.data;

    try {
      const verification = await verifyPaystackTransaction(reference);

      if (!verification.success) {
        console.error('Webhook verification failed for reference:', reference);
        return NextResponse.json({ received: true });
      }

      const supabase = createServiceSupabaseClient();

      const orderId = verification.orderId || metadata?.order_id || metadata?.orderId;
      if (!orderId) {
        console.error('No orderId in webhook metadata');
        return NextResponse.json({ received: true });
      }

      const { data: existingOrder } = await supabase
        .from('orders')
        .select('notes')
        .eq('id', orderId)
        .maybeSingle();

      // Update the order to paid
      const { error } = await supabase
        .from('orders')
        .update({
          status: 'paid',
          paid_at: verification.paidAt || paid_at || new Date().toISOString(),
          last_modified: new Date().toISOString(),
          payment_method: verification.channel || 'mobile_money',
          payment_amount: verification.amount ?? amount / 100,
          notes: buildUpdatedNotes(existingOrder?.notes, verification.reference || reference),
        })
        .eq('id', orderId);

      if (error) {
        console.error('Webhook DB update error:', error);
      } else {
        console.log(`Order ${orderId} confirmed via webhook. Ref: ${verification.reference || reference}`);
      }
    } catch (err) {
      console.error('Webhook processing error:', err);
    }
  }

  // Always return 200 to acknowledge receipt
  return NextResponse.json({ received: true });
}
