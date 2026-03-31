const STATUS_ALIASES = {
  pending_payment: [
    'pending_payment',
    'pending',
    'awaiting_payment',
    'payment_pending',
    'unpaid',
    'created',
    'new',
    'draft',
  ],
  paid: [
    'paid',
    'confirmed',
    'accepted',
    'approved',
    'processing',
    'preparing',
    'in_progress',
    'queued',
  ],
  ready: [
    'ready',
    'order_ready',
    'ready_for_pickup',
    'ready_for_delivery',
    'ready_to_pickup',
    'ready_to_collect',
    'done',
    'cooked',
    'food_ready',
    'awaiting_pickup',
    'awaiting_delivery',
  ],
  picked_up: [
    'picked_up',
    'picked-up',
    'collected',
    'collected_by_customer',
    'pickup_complete',
    'completed_pickup',
  ],
  dispatched: [
    'dispatched',
    'out_for_delivery',
    'en_route',
  ],
  delivered: [
    'delivered',
    'delivery_complete',
    'completed_delivery',
    'dispatched_confirmed',
    'rider_delivered',
  ],
};

const GENERIC_COMPLETED_STATUSES = ['complete', 'completed', 'fulfilled', 'served'];

function normalizeRawStatus(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function matchesAlias(normalizedStatus, aliases) {
  return aliases.includes(normalizedStatus);
}

function isPickupOrder(order = {}) {
  const normalizedStatus = normalizeRawStatus(order.status);
  return order.order_type === 'in-person'
    || normalizedStatus.includes('pickup')
    || normalizedStatus.includes('collect');
}

export function normalizeOrderStatus(order = {}) {
  const normalizedStatus = normalizeRawStatus(order.status);
  const pickupOrder = isPickupOrder(order);

  if (order.completed_at) {
    return pickupOrder ? 'picked_up' : 'delivered';
  }

  if (matchesAlias(normalizedStatus, STATUS_ALIASES.delivered)) {
    return 'delivered';
  }

  if (matchesAlias(normalizedStatus, STATUS_ALIASES.picked_up)) {
    return 'picked_up';
  }

  if (matchesAlias(normalizedStatus, GENERIC_COMPLETED_STATUSES)) {
    return pickupOrder ? 'picked_up' : 'delivered';
  }

  if (matchesAlias(normalizedStatus, STATUS_ALIASES.dispatched)) {
    return 'dispatched';
  }

  if (order.ready_at) {
    return 'ready';
  }

  if (matchesAlias(normalizedStatus, STATUS_ALIASES.ready)) {
    return 'ready';
  }

  if (order.paid_at || Number(order.payment_amount) > 0) {
    return 'paid';
  }

  if (matchesAlias(normalizedStatus, STATUS_ALIASES.paid)) {
    return 'paid';
  }

  return 'pending_payment';
}

export function normalizeOrder(order) {
  if (!order) return order;

  return {
    ...order,
    raw_status: order.status,
    status: normalizeOrderStatus(order),
  };
}
