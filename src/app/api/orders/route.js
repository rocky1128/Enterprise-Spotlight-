import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getAuthenticatedUser } from '../../../lib/server-supabase';
import { normalizeOrder } from '../../../lib/order-status';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

function buildOrderPayload(body) {
  const now = new Date().toISOString();
  const orderId = body.id || Date.now().toString();
  const deliveryFee = Number(body.deliveryFee || 0);
  const packagingCost = Number(body.packagingCost || 0);
  const packagingLabel = body.packaging === 'paper' ? 'Paper Bag' : 'Rubber Bag';
  const orderItems = body.items.map((item) => ({
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    category: item.category || 'mainPackages',
  }));

  const noteSegments = ['[Online Order]'];

  if (body.notes) noteSegments.push(body.notes.trim());
  if (body.scheduleLabel) noteSegments.push(`Schedule: ${body.scheduleLabel}`);
  if (body.zoneName) noteSegments.push(`Zone: ${body.zoneName}`);
  if (body.addressLabel) noteSegments.push(`Address: ${body.addressLabel}`);
  if (body.customerLocation?.latitude && body.customerLocation?.longitude) {
    noteSegments.push(`Coords: ${body.customerLocation.latitude},${body.customerLocation.longitude}`);
  }
  if (body.customerLocation?.confirmed) noteSegments.push('Pin: confirmed');
  if (body.customerLocation?.source) noteSegments.push(`Location Source: ${body.customerLocation.source}`);
  if (body.customerLocation?.accuracy) noteSegments.push(`Location Accuracy: ${Math.round(Number(body.customerLocation.accuracy))}m`);
  if (body.paymentReference) noteSegments.push(`Ref: ${body.paymentReference}`);
  if (body.packaging) noteSegments.push(`Packaging: ${packagingLabel} (GHS ${packagingCost.toFixed(2)})`);
  if (deliveryFee > 0) noteSegments.push(`Delivery Fee: GHS ${deliveryFee.toFixed(2)}`);
  if (body.paymentMethod) noteSegments.push(`Payment: ${body.paymentMethod}`);

  return {
    id: orderId,
    timestamp: now,
    last_modified: now,
    items: orderItems,
    bundles: [{ id: Date.now(), name: 'Online Order', items: orderItems }],
    total: Number(body.total),
    status: 'pending_payment',
    processed_by: 'Online Order',
    user_role: 'customer',
    order_type: body.orderType,
    customer_name: body.customerName || null,
    customer_phone: body.customerPhone || null,
    delivery_address: body.deliveryAddress || null,
    notes: noteSegments.join(' | '),
    payment_amount: null,
    balance_given: null,
    payment_method: body.paymentMethod || 'mobile_money',
    split_payments: null,
    paid_at: null,
    ready_at: null,
    completed_at: null,
    version: 1,
    adjustments: deliveryFee > 0
      ? [{
          type: 'delivery_fee',
          amount: deliveryFee,
          source: 'checkout',
          label: body.zoneName || '',
          timestamp: now,
        }]
      : [],
    approval: null,
    due_amount: null,
    refund_due: null,
    packaging: body.packaging || 'rubber',
  };
}

export async function GET(request) {
  const { accessToken, user } = await getAuthenticatedUser(request);

  if (!user || !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createServerSupabaseClient(accessToken);
  const { data: profile, error: profileError } = await supabase
    .from('customers')
    .select('phone')
    .eq('id', user.id)
    .single();

  if (profileError || !profile?.phone) {
    return NextResponse.json({ orders: [] });
  }

  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('customer_phone', profile.phone)
    .order('timestamp', { ascending: false })
    .limit(10);

  if (error) {
    return NextResponse.json({ message: 'Failed to load orders' }, { status: 500 });
  }

  return NextResponse.json(
    { orders: (data || []).map(normalizeOrder) },
    { headers: NO_STORE_HEADERS },
  );
}

export async function POST(request) {
  const { accessToken, user } = await getAuthenticatedUser(request);
  const isGuest = !user || !accessToken;

  const body = await request.json();

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ message: 'Order items are required' }, { status: 400 });
  }

  // Guest orders require name and phone at minimum
  if (isGuest && (!body.customerName?.trim() || !body.customerPhone?.trim())) {
    return NextResponse.json({ message: 'Name and phone are required for guest orders' }, { status: 400 });
  }

  // Use authenticated client if we have a token, otherwise use anon key (requires permissive RLS)
  const supabase = createServerSupabaseClient(isGuest ? undefined : accessToken);
  const payload = buildOrderPayload(body);
  if (isGuest) {
    payload.notes = `[Guest] ${payload.notes}`;
  }

  const { data, error } = await supabase
    .from('orders')
    .upsert(payload, { onConflict: 'id' })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ message: 'Failed to create order' }, { status: 500 });
  }

  return NextResponse.json({ order: data });
}
