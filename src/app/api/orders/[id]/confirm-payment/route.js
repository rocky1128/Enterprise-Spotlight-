import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getAuthenticatedUser } from '../../../../../lib/server-supabase';

function normalizePhone(value = '') {
  return value.replace(/\s/g, '');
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

  const { data, error } = await supabase
    .from('orders')
    .update({
      status: 'paid',
      paid_at: new Date().toISOString(),
      last_modified: new Date().toISOString(),
      payment_method: 'momo',
      payment_amount: body.paymentAmount == null ? null : Number(body.paymentAmount),
      notes: `[Online Order] Payment ref: ${body.paymentReference}`,
    })
    .eq('id', params.id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ message: 'Failed to confirm payment' }, { status: 500 });
  }

  return NextResponse.json({ order: data });
}
