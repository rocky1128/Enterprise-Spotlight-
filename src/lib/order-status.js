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
const DELIVERY_TIMELINE_STEPS = ['Confirmed', 'Preparing', 'Ready', 'Rider assigned', 'Rider accepted order', 'Rider at Komis', 'On the way', 'Delivered'];
const PICKUP_TIMELINE_STEPS = ['Confirmed', 'Preparing', 'Ready', 'Picked up'];

const DELIVERY_STATUS_META = {
  pending_payment: { label: 'Awaiting Payment', color: 'badge-neutral', step: -1 },
  preparing: { label: 'Preparing', color: 'badge-warning', step: 1 },
  ready: { label: 'Ready for rider', color: 'badge-success', step: 2 },
  rider_assigned: { label: 'Rider assigned', color: 'badge-warning', step: 3 },
  rider_accepted: { label: 'Rider accepted order', color: 'badge-warning', step: 4 },
  rider_at_restaurant: { label: 'Rider at Komis', color: 'badge-warning', step: 5 },
  on_the_way: { label: 'On the way', color: 'badge-warning', step: 6 },
  delivered: { label: 'Delivered', color: 'badge-success', step: 7 },
};

const PICKUP_STATUS_META = {
  pending_payment: { label: 'Awaiting Payment', color: 'badge-neutral', step: -1 },
  preparing: { label: 'Preparing', color: 'badge-warning', step: 1 },
  ready: { label: 'Ready', color: 'badge-success', step: 2 },
  picked_up: { label: 'Picked up', color: 'badge-success', step: 3 },
};

function matchesAnyStatus(status, values) {
  return values.includes(status);
}

function normalizeRawStatus(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function matchesAlias(normalizedStatus, aliases) {
  return aliases.includes(normalizedStatus);
}

function getSafeOrder(order) {
  return order && typeof order === 'object' ? order : {};
}

function isPickupOrder(order = {}) {
  const safeOrder = getSafeOrder(order);
  const normalizedStatus = normalizeRawStatus(safeOrder.status);
  return safeOrder.order_type === 'in-person'
    || normalizedStatus.includes('pickup')
    || normalizedStatus.includes('collect');
}

export function isDeliveryOrder(order = {}) {
  return !isPickupOrder(order);
}

export function normalizeOrderStatus(order = {}) {
  const safeOrder = getSafeOrder(order);
  const normalizedStatus = normalizeRawStatus(safeOrder.status);
  const pickupOrder = isPickupOrder(safeOrder);

  if (safeOrder.completed_at) {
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

  if (safeOrder.ready_at) {
    return 'ready';
  }

  if (matchesAlias(normalizedStatus, STATUS_ALIASES.ready)) {
    return 'ready';
  }

  if (safeOrder.paid_at || Number(safeOrder.payment_amount) > 0) {
    return 'paid';
  }

  if (matchesAlias(normalizedStatus, STATUS_ALIASES.paid)) {
    return 'paid';
  }

  return 'pending_payment';
}

export function normalizeOrder(order) {
  const safeOrder = getSafeOrder(order);

  return {
    ...safeOrder,
    raw_status: safeOrder.status ?? null,
    status: normalizeOrderStatus(safeOrder),
  };
}

export function normalizeAssignmentStatus(value) {
  return normalizeRawStatus(value);
}

export function getCustomerOrderProgress(order = {}, assignment = null) {
  const normalizedOrder = normalizeOrder(order);
  const pickupOrder = isPickupOrder(normalizedOrder);
  const assignmentStatus = normalizeAssignmentStatus(assignment?.status);

  let state = 'pending_payment';

  if (normalizedOrder.status !== 'pending_payment') {
    if (pickupOrder) {
      if (normalizedOrder.status === 'picked_up' || normalizedOrder.status === 'delivered') {
        state = 'picked_up';
      } else if (normalizedOrder.status === 'ready') {
        state = 'ready';
      } else {
        state = 'preparing';
      }
    } else if (normalizedOrder.status === 'delivered' || assignmentStatus === 'delivered') {
      state = 'delivered';
    } else if (normalizedOrder.status === 'dispatched' || assignmentStatus === 'picked_up') {
      state = 'on_the_way';
    } else if (assignmentStatus === 'arrived_at_restaurant') {
      state = 'rider_at_restaurant';
    } else if (assignmentStatus === 'accepted') {
      state = 'rider_accepted';
    } else if (assignmentStatus === 'assigned') {
      state = 'rider_assigned';
    } else if (normalizedOrder.status === 'ready') {
      state = 'ready';
    } else {
      state = 'preparing';
    }
  }

  const metaMap = pickupOrder ? PICKUP_STATUS_META : DELIVERY_STATUS_META;
  const timelineLabels = pickupOrder ? PICKUP_TIMELINE_STEPS : DELIVERY_TIMELINE_STEPS;
  const meta = metaMap[state] || metaMap.pending_payment;
  const doneSteps = pickupOrder
    ? new Set(timelineLabels.filter((label, index) => meta.step >= index))
    : new Set([
        ...(state !== 'pending_payment' ? ['Confirmed'] : []),
        ...(state !== 'pending_payment' ? ['Preparing'] : []),
        ...(matchesAnyStatus(normalizedOrder.status, ['ready', 'dispatched', 'delivered']) ? ['Ready'] : []),
        ...(matchesAnyStatus(assignmentStatus, ['assigned', 'accepted', 'arrived_at_restaurant', 'picked_up', 'delivered'])
          ? ['Rider assigned']
          : []),
        ...(matchesAnyStatus(assignmentStatus, ['accepted', 'arrived_at_restaurant', 'picked_up', 'delivered'])
          ? ['Rider accepted order']
          : []),
        ...(matchesAnyStatus(assignmentStatus, ['arrived_at_restaurant', 'picked_up', 'delivered'])
          ? ['Rider at Komis']
          : []),
        ...(normalizedOrder.status === 'dispatched' || matchesAnyStatus(assignmentStatus, ['picked_up', 'delivered'])
          ? ['On the way']
          : []),
        ...(state === 'delivered' ? ['Delivered'] : []),
      ]);

  return {
    state,
    label: meta.label,
    color: meta.color,
    step: meta.step,
    isPickupOrder: pickupOrder,
    orderStatus: normalizedOrder.status,
    assignmentStatus,
    steps: timelineLabels.map((label, index) => ({
      label,
      done: doneSteps.has(label),
      active: meta.step === index,
    })),
  };
}

export function isCustomerOrderComplete(order = {}, assignment = null) {
  const { state } = getCustomerOrderProgress(order, assignment);
  return state === 'picked_up' || state === 'delivered';
}
