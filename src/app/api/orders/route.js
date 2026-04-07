import { NextResponse } from 'next/server';
import { createServiceSupabaseClient, getAuthenticatedUser } from '../../../lib/server-supabase';
import { MAX_DELIVERY_DISTANCE_KM, calculateDistanceKm } from '../../../lib/delivery';
import { getRestaurantLocation } from '../../../lib/geocoding';
import { normalizeOrder } from '../../../lib/order-status';
import { getOrderingAvailability } from '../../../lib/scheduling';
import { generateOrderAccessToken } from '../../../lib/order-access-token';
import { formatGhanaPhoneForDisplay, normalizeGhanaPhone } from '../../../lib/ghana-phone';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

const MAX_NOTE_LENGTH = 500;
const MAX_NAME_LENGTH = 100;
const MAX_ADDRESS_LENGTH = 300;
const VALID_ORDER_TYPES = ['delivery', 'Delivery', 'online', 'in-person', 'pickup'];
const VALID_PACKAGING = ['rubber', 'paper'];
const VALID_PAYMENT_METHODS = ['mobile_money', 'momo', 'card', 'cash'];

function sanitizeString(value, maxLength) {
  return String(value || '').trim().slice(0, maxLength);
}

function normalizeIncomingOrderType(orderType, fulfillmentMethod) {
  const rawOrderType = String(orderType || '').trim().toLowerCase();
  const rawFulfillmentMethod = String(fulfillmentMethod || '').trim().toLowerCase();

  if (rawOrderType === 'in-person' || rawOrderType === 'pickup' || rawFulfillmentMethod === 'pickup') {
    return 'in-person';
  }

  return 'delivery';
}

function buildOrderPayload(body) {
  const now = new Date().toISOString();
  const orderId = body.id || crypto.randomUUID();
  const normalizedOrderType = normalizeIncomingOrderType(body.orderType, body.fulfillmentMethod);
  const deliveryFee = Math.max(0, Number(body.deliveryFee || 0));
  const packagingCost = Math.max(0, Number(body.packagingCost || 0));
  const packagingLabel = body.packaging === 'paper' ? 'Paper Bag' : 'Rubber Bag';
  const orderItems = body.items.map((item) => ({
    name: sanitizeString(item.name, 100),
    price: Math.max(0, Number(item.price) || 0),
    quantity: Math.max(1, Math.min(50, Math.floor(Number(item.quantity) || 1))),
    category: sanitizeString(item.category, 50) || 'mainPackages',
  }));

  // Server-side total recalculation to prevent tampering
  const itemsSubtotal = orderItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const serverTotal = itemsSubtotal + deliveryFee + packagingCost;

  const noteSegments = ['[Online Order]'];

  if (body.notes) noteSegments.push(sanitizeString(body.notes, MAX_NOTE_LENGTH));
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
    total: serverTotal,
    status: 'pending_payment',
    processed_by: 'Online Order',
    user_role: 'customer',
    order_type: normalizedOrderType,
    customer_name: body.customerName ? sanitizeString(body.customerName, MAX_NAME_LENGTH) : null,
    customer_phone: body.customerPhone ? sanitizeString(normalizeGhanaPhone(body.customerPhone), 15) : null,
    delivery_address: body.deliveryAddress ? sanitizeString(body.deliveryAddress, MAX_ADDRESS_LENGTH) : null,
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
    ...(normalizedOrderType === 'in-person'
      ? {
          delivery_proof_code: null,
          delivery_proof_verified_at: null,
        }
      : {}),
  };
}

async function validateOrderingRules(body) {
  const normalizedOrderType = normalizeIncomingOrderType(body.orderType, body.fulfillmentMethod);
  const fulfillmentMethod = body.fulfillmentMethod || (normalizedOrderType === 'in-person' ? 'pickup' : 'delivery');
  const scheduleType = body.scheduleType || (body.scheduleLabel === 'ASAP' ? 'asap' : 'slot');
  const orderingAvailability = getOrderingAvailability();

  if (orderingAvailability.requiresScheduling && scheduleType !== 'slot') {
    return orderingAvailability.message;
  }

  if (scheduleType === 'slot' && !body.scheduleSlot && !body.scheduleLabel) {
    return 'Pick a schedule time before placing your order.';
  }

  if (fulfillmentMethod !== 'delivery') {
    return null;
  }

  const customerLocation = body.customerLocation;
  const customerLatitude = Number(customerLocation?.latitude);
  const customerLongitude = Number(customerLocation?.longitude);

  if (!Number.isFinite(customerLatitude) || !Number.isFinite(customerLongitude)) {
    return 'Select your delivery location so we can confirm coverage.';
  }

  const explicitDistance = Number(body.deliveryDistanceKm);
  let deliveryDistanceKm = Number.isFinite(explicitDistance) ? explicitDistance : null;

  if (deliveryDistanceKm === null) {
    const restaurantLocation = await getRestaurantLocation();
    const straightLineKm = calculateDistanceKm(restaurantLocation, {
      latitude: customerLatitude,
      longitude: customerLongitude,
    });

    if (straightLineKm !== null) {
      deliveryDistanceKm = straightLineKm * 1.3;
    }
  }

  if (Number.isFinite(deliveryDistanceKm) && deliveryDistanceKm > MAX_DELIVERY_DISTANCE_KM) {
    return `Delivery is only available within ${MAX_DELIVERY_DISTANCE_KM} km of the restaurant. Please choose pickup instead.`;
  }

  return null;
}

export async function GET(request) {
  const { accessToken, user } = await getAuthenticatedUser(request);

  if (!user || !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createServiceSupabaseClient();
  const { data: profile, error: profileError } = await supabase
    .from('customers')
    .select('phone')
    .eq('id', user.id)
    .single();

  if (profileError || !profile?.phone) {
    return NextResponse.json({ orders: [] });
  }

  const normalizedPhone = normalizeGhanaPhone(profile.phone);
  const localPhone = formatGhanaPhoneForDisplay(profile.phone);

  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .in('customer_phone', [normalizedPhone, localPhone].filter(Boolean))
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

  if (body.items.length > 50) {
    return NextResponse.json({ message: 'Too many items in order' }, { status: 400 });
  }

  if (body.orderType && !VALID_ORDER_TYPES.includes(body.orderType)) {
    return NextResponse.json({ message: 'Invalid order type' }, { status: 400 });
  }

  if (body.packaging && !VALID_PACKAGING.includes(body.packaging)) {
    return NextResponse.json({ message: 'Invalid packaging option' }, { status: 400 });
  }

  if (body.total !== undefined && (typeof body.total !== 'number' || body.total < 0)) {
    return NextResponse.json({ message: 'Invalid order total' }, { status: 400 });
  }

  // Guest orders require name and phone at minimum
  if (isGuest && (!body.customerName?.trim() || !body.customerPhone?.trim())) {
    return NextResponse.json({ message: 'Name and phone are required for guest orders' }, { status: 400 });
  }

  if (body.customerPhone && !normalizeGhanaPhone(body.customerPhone)) {
    return NextResponse.json({ message: 'Enter a valid Ghana phone number (e.g. 0241234567).' }, { status: 400 });
  }

  const validationMessage = await validateOrderingRules(body);

  if (validationMessage) {
    return NextResponse.json({ message: validationMessage }, { status: 400 });
  }

  // Use authenticated client if we have a token, otherwise use anon key (requires permissive RLS)
  const supabase = createServiceSupabaseClient();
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

  const orderAccessToken = data.customer_phone
    ? generateOrderAccessToken(data.id, data.customer_phone)
    : null;

  return NextResponse.json({ order: data, orderAccessToken });
}
