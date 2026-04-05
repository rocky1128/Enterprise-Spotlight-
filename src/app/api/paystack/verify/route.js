import { NextResponse } from 'next/server';
import { verifyPaystackTransaction } from '../../../../lib/paystack-server';

/**
 * GET /api/paystack/verify?reference=xxx
 * Verifies a Paystack transaction using the secret key (server-side only).
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const reference = searchParams.get('reference');

  if (!reference) {
    return NextResponse.json({ success: false, message: 'Missing reference' }, { status: 400 });
  }

  try {
    const verification = await verifyPaystackTransaction(reference);

    if (verification.success) {
      return NextResponse.json({
        success: true,
        amount: verification.amount,
        currency: verification.currency,
        reference: verification.reference,
        channel: verification.channel,
        paidAt: verification.paidAt,
        orderId: verification.orderId || null,
      });
    }

    return NextResponse.json({
      success: false,
      message: verification.message || 'Payment not successful',
      status: verification.status,
    });
  } catch (error) {
    console.error('Paystack verify error:', error);
    return NextResponse.json({ success: false, message: 'Verification failed' }, { status: 500 });
  }
}
