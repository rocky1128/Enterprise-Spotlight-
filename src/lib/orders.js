import { supabase } from './supabase';

/**
 * Create a new order in the POS database (Supabase)
 * This creates the order with status 'pending_payment'.
 * When payment is confirmed, the status updates to 'paid' and appears in POS queue.
 */
export async function createOrder({ items, total, customerName, customerPhone, deliveryAddress, notes, paymentReference, packaging = 'rubber' }) {
  const now = new Date().toISOString();
  const orderId = Date.now().toString();

  const orderItems = items.map(item => ({
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    category: item.category || 'mainPackages',
  }));

  const payload = {
    id: orderId,
    timestamp: now,
    last_modified: now,
    items: orderItems,
    bundles: [{ id: Date.now(), name: 'Online Order', items: orderItems }],
    total: Number(total),
    status: 'pending_payment',
    processed_by: 'Online Order',
    user_role: 'customer',
    order_type: 'online',
    customer_name: customerName || null,
    customer_phone: customerPhone || null,
    delivery_address: deliveryAddress || null,
    notes: notes ? `[Online] ${notes}` : '[Online Order]',
    payment_amount: null,
    balance_given: null,
    payment_method: 'momo', // Paystack handles MoMo/Card
    split_payments: null,
    paid_at: null,
    ready_at: null,
    completed_at: null,
    version: 1,
    adjustments: [],
    approval: null,
    due_amount: null,
    refund_due: null,
    packaging,
    payment_reference: paymentReference || null,
  };

  const { data, error } = await supabase
    .from('orders')
    .upsert(payload, { onConflict: 'id' })
    .select()
    .single();

  if (error) {
    console.error('Create order error:', error);
    throw new Error('Failed to create order. Please try again.');
  }

  return data;
}

/**
 * Update order status to 'paid' after successful payment
 */
export async function confirmOrderPayment(orderId, paymentReference) {
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from('orders')
    .update({
      status: 'paid',
      paid_at: now,
      last_modified: now,
      payment_method: 'momo',
      payment_amount: null,
      notes: `[Online Order] Payment ref: ${paymentReference}`,
    })
    .eq('id', orderId)
    .select()
    .single();

  if (error) {
    console.error('Confirm payment error:', error);
    throw new Error('Failed to confirm payment.');
  }

  return data;
}

/**
 * Get order by ID for tracking
 */
export async function getOrderById(orderId) {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .single();

  if (error) {
    console.error('Get order error:', error);
    return null;
  }

  return data;
}

/**
 * Get orders by phone number for tracking
 */
export async function getOrdersByPhone(phone) {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('customer_phone', phone)
    .order('timestamp', { ascending: false })
    .limit(10);

  if (error) {
    console.error('Get orders by phone error:', error);
    return [];
  }

  return data;
}
