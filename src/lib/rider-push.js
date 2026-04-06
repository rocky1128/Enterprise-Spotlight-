import webpush from 'web-push';
import { readNoteSegment } from './order-notes';
import { isDeliveryOrder, normalizeOrder } from './order-status';

const PUSH_KIND_RIDER_ASSIGNED = 'rider_assigned';

let vapidConfigured = false;

export function hasWebPushConfig() {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    && process.env.VAPID_PRIVATE_KEY
    && process.env.VAPID_SUBJECT,
  );
}

function configureWebPush() {
  if (vapidConfigured || !hasWebPushConfig()) {
    return;
  }

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );

  vapidConfigured = true;
}

function buildAssignedOrderPayload(order) {
  const zone = readNoteSegment(order?.notes, 'Zone');
  const destination = zone || order?.delivery_address || 'Dispatch queue';

  return JSON.stringify({
    title: 'New order assigned',
    body: `${destination} has been assigned to you.`,
    tag: `komis-assigned-order-${order.id}`,
    url: `/order/${order.id}`,
    data: {
      orderId: order.id,
      type: PUSH_KIND_RIDER_ASSIGNED,
    },
  });
}

function isExpiredSubscription(error) {
  return error?.statusCode === 404 || error?.statusCode === 410;
}

function isDuplicateInsert(error) {
  return error?.code === '23505';
}

function isMissingTable(error, tableName) {
  return error?.code === '42P01' || String(error?.message || '').includes(tableName);
}

export async function sendAssignedOrderPushNotification(supabase, { orderId, riderId }) {
  if (!orderId || !riderId) {
    return { ok: false, reason: 'missing_params' };
  }

  if (!hasWebPushConfig()) {
    return { ok: false, reason: 'missing_vapid' };
  }

  configureWebPush();

  const { data: orderRow, error: orderError } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (orderError || !orderRow) {
    return { ok: false, reason: 'missing_order' };
  }

  const order = normalizeOrder(orderRow);
  if (!isDeliveryOrder(order)) {
    return { ok: false, reason: 'not_delivery' };
  }

  const [{ data: rider }, { data: presence }, { data: subscriptions, error: subscriptionError }] = await Promise.all([
    supabase
      .from('riders')
      .select('id, is_active')
      .eq('id', riderId)
      .maybeSingle(),
    supabase
      .from('rider_presence')
      .select('notifications_enabled')
      .eq('rider_id', riderId)
      .maybeSingle(),
    supabase
      .from('rider_push_subscriptions')
      .select('endpoint, subscription')
      .eq('rider_id', riderId),
  ]);

  if (subscriptionError) {
    if (isMissingTable(subscriptionError, 'rider_push_subscriptions')) {
      return { ok: false, reason: 'missing_subscription_table' };
    }

    throw new Error(subscriptionError.message || 'Could not load rider push subscriptions.');
  }

  if (!rider || rider.is_active === false) {
    return { ok: false, reason: 'inactive_rider' };
  }

  if (presence?.notifications_enabled === false) {
    return { ok: false, reason: 'notifications_disabled' };
  }

  const liveSubscriptions = (subscriptions || []).filter((row) => row?.subscription?.endpoint);
  if (liveSubscriptions.length === 0) {
    return { ok: false, reason: 'no_subscriptions' };
  }

  let delivered = 0;
  let duplicates = 0;
  let staleSubscriptions = 0;
  let failures = 0;

  for (const subscriptionRow of liveSubscriptions) {
    let logged = false;

    try {
      const { error: logError } = await supabase
        .from('rider_push_delivery_log')
        .insert({
          endpoint: subscriptionRow.endpoint,
          rider_id: riderId,
          order_id: order.id,
          notification_type: PUSH_KIND_RIDER_ASSIGNED,
        });

      if (logError) {
        if (isMissingTable(logError, 'rider_push_delivery_log')) {
          logged = false;
        } else if (isDuplicateInsert(logError)) {
          duplicates += 1;
          continue;
        } else {
          throw logError;
        }
      } else {
        logged = true;
      }

      await webpush.sendNotification(subscriptionRow.subscription, buildAssignedOrderPayload(order));
      delivered += 1;
    } catch (error) {
      failures += 1;

      if (logged) {
        try {
          await supabase
            .from('rider_push_delivery_log')
            .delete()
            .eq('endpoint', subscriptionRow.endpoint)
            .eq('order_id', order.id)
            .eq('notification_type', PUSH_KIND_RIDER_ASSIGNED);
        } catch {
          // Ignore cleanup failures.
        }
      }

      if (isExpiredSubscription(error)) {
        staleSubscriptions += 1;
        await supabase
          .from('rider_push_subscriptions')
          .delete()
          .eq('endpoint', subscriptionRow.endpoint);
      }
    }
  }

  return {
    ok: delivered > 0,
    delivered,
    duplicates,
    staleSubscriptions,
    failures,
  };
}
