import { NextResponse } from 'next/server';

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

  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    console.error('PAYSTACK_SECRET_KEY not configured');
    return NextResponse.json({ success: false, message: 'Payment configuration error' }, { status: 500 });
  }

  try {
    const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
    });

    const data = await response.json();

    if (data.status && data.data.status === 'success') {
      return NextResponse.json({
        success: true,
        amount: data.data.amount / 100, // Convert pesewas to GHS
        currency: data.data.currency,
        reference: data.data.reference,
        channel: data.data.channel,
        paidAt: data.data.paid_at,
      });
    }

    return NextResponse.json({
      success: false,
      message: data.data?.gateway_response || 'Payment not successful',
      status: data.data?.status,
    });
  } catch (error) {
    console.error('Paystack verify error:', error);
    return NextResponse.json({ success: false, message: 'Verification failed' }, { status: 500 });
  }
}
