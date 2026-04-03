'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getOrderById, getMyOrders, getOrderTracking } from '../../lib/orders';
import { formatPrice } from '../../lib/menu-data';
import { getCustomerOrderProgress } from '../../lib/order-status';
import { useAuth } from '../../context/AuthContext';
import { useRoutePrefetch } from '../../hooks/useRoutePrefetch';
import { supabase } from '../../lib/supabase';

function formatTimeAgo(isoString) {
  if (!isoString) return '';

  const diff = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function buildLiveMapUrl(liveLocation) {
  if (!liveLocation?.latitude || !liveLocation?.longitude) return '';
  return `https://www.google.com/maps/search/?api=1&query=${liveLocation.latitude},${liveLocation.longitude}`;
}

function formatOrderItemSummary(items) {
  if (Array.isArray(items) && items.length > 0) {
    return items.map((item) => `${item.quantity}x ${item.name}`).join(', ');
  }

  if (typeof items === 'string' && items.trim()) {
    try {
      const parsed = JSON.parse(items);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item) => `${item.quantity}x ${item.name}`).join(', ');
      }
    } catch {
      return items;
    }
  }

  return 'Order details unavailable';
}

function formatOrderShortId(orderId) {
  return String(orderId || '').slice(-6) || '------';
}

function formatDeliveryProofCode(value) {
  const digits = `${value || ''}`.replace(/\D/g, '').slice(0, 4);
  return digits.length === 4 ? digits.split('').join(' ') : '';
}

export default function TrackPage() {
  const router = useRouter();
  const { isAuthenticated, accessToken } = useAuth();
  const [orders, setOrders] = useState([]);
  const [guestLookup, setGuestLookup] = useState({ orderId: '', phone: '' });
  const [guestOrderPhoneMap, setGuestOrderPhoneMap] = useState({});
  const [trackingMap, setTrackingMap] = useState({});
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');

  useRoutePrefetch(['/menu', '/cart', '/profile', '/order']);

  async function loadTrackingForOrders(orderList, phoneMap = guestOrderPhoneMap, token = accessToken) {
    const deliveryOrders = orderList.filter((order) => order.order_type !== 'in-person');

    const results = await Promise.all(
      deliveryOrders.map(async (order) => {
        try {
          const tracking = await getOrderTracking(order.id, {
            accessToken: token,
            phone: phoneMap[order.id],
          });
          return [order.id, tracking];
        } catch {
          return [order.id, null];
        }
      }),
    );

    setTrackingMap(Object.fromEntries(results));
  }

  useEffect(() => {
    if (!isAuthenticated || !accessToken) return undefined;

    handleAutoLoad();

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        handleAutoLoad();
      }
    }, 10000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleAutoLoad();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isAuthenticated, accessToken]);

  useEffect(() => {
    if (!orders.length) return undefined;

    const trackedOrderIds = new Set(orders.map((order) => order.id));
    const refreshTrackedOrders = async () => {
      try {
        if (isAuthenticated && accessToken) {
          const latestOrders = await getMyOrders(accessToken);
          setOrders(latestOrders);
          setSearched(true);
          await loadTrackingForOrders(latestOrders, guestOrderPhoneMap, accessToken);
          return;
        }

        const latestOrders = await Promise.all(
          orders.map(async (order) => {
            try {
              const refreshedOrder = await getOrderById(order.id, {
                phone: guestOrderPhoneMap[order.id],
              });
              return refreshedOrder || order;
            } catch {
              return order;
            }
          }),
        );

        setOrders(latestOrders);
        await loadTrackingForOrders(latestOrders, guestOrderPhoneMap, null);
      } catch {
        // Fall back to the existing polling/refresh controls.
      }
    };

    const handleOrderEvent = (payload) => {
      const changedOrderId = payload.new?.id || payload.old?.id;
      if (changedOrderId && trackedOrderIds.has(changedOrderId)) {
        refreshTrackedOrders();
      }
    };

    const handleAssignmentEvent = (payload) => {
      const changedOrderId = payload.new?.order_id || payload.old?.order_id;
      if (changedOrderId && trackedOrderIds.has(changedOrderId)) {
        refreshTrackedOrders();
      }
    };

    const handlePresenceEvent = (payload) => {
      const changedOrderId = payload.new?.current_order_id || payload.old?.current_order_id;
      if (changedOrderId && trackedOrderIds.has(changedOrderId)) {
        refreshTrackedOrders();
      }
    };

    let ordersChannel = null;
    let assignmentsChannel = null;
    let presenceChannel = null;

    try {
      ordersChannel = supabase
        .channel('tracked-orders')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, handleOrderEvent)
        .subscribe();

      assignmentsChannel = supabase
        .channel('tracked-order-assignments')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rider_assignments' }, handleAssignmentEvent)
        .subscribe();

      presenceChannel = supabase
        .channel('tracked-rider-presence')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rider_presence' }, handlePresenceEvent)
        .subscribe();
    } catch {
      return undefined;
    }

    return () => {
      if (ordersChannel) {
        supabase.removeChannel(ordersChannel);
      }
      if (assignmentsChannel) {
        supabase.removeChannel(assignmentsChannel);
      }
      if (presenceChannel) {
        supabase.removeChannel(presenceChannel);
      }
    };
  }, [orders, guestOrderPhoneMap, isAuthenticated, accessToken]);

  const handleAutoLoad = async () => {
    if (!accessToken) return;

    setLoading(true);
    setError('');

    try {
      const result = await getMyOrders(accessToken);
      setOrders(result);
      setSearched(true);
      await loadTrackingForOrders(result, guestOrderPhoneMap, accessToken);
    } catch (requestError) {
      setError(requestError.message || 'Could not load your orders.');
    } finally {
      setLoading(false);
    }
  };

  const handleGuestSearch = async (event) => {
    event.preventDefault();

    if (!guestLookup.orderId.trim() || !guestLookup.phone.trim()) {
      setError('Enter both your order ID and phone number.');
      return;
    }

    setLoading(true);
    setError('');
    setSearched(true);

    try {
      const normalizedPhone = guestLookup.phone.replace(/\s/g, '');
      const order = await getOrderById(guestLookup.orderId.trim(), {
        phone: normalizedPhone,
      });

      const nextOrders = order ? [order] : [];
      const nextPhoneMap = order
        ? { [order.id]: normalizedPhone }
        : {};

      setOrders(nextOrders);
      setGuestOrderPhoneMap((current) => ({ ...current, ...nextPhoneMap }));

      if (order) {
        await loadTrackingForOrders(nextOrders, nextPhoneMap, null);
      } else {
        setTrackingMap({});
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not find that order.');
      setOrders([]);
      setTrackingMap({});
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-6">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Order Tracking</h1>
        <p className="text-base text-ink-500 mt-1">
          {isAuthenticated
            ? 'Load your order history or track a specific order.'
            : 'Track your order with the order ID and phone number used at checkout.'}
        </p>
      </div>

      {isAuthenticated && (
        <div className="card p-4 mb-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-ink-900">My recent orders</h2>
              <p className="text-xs text-ink-500 mt-0.5">Your latest orders refresh here automatically</p>
            </div>
            <button onClick={handleAutoLoad} disabled={loading} className="btn-green !px-4 !py-2.5 !text-xs !rounded-xl">
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>
      )}

      <div className="card p-4 mb-5">
        <div className="mb-3.5">
          <h2 className="text-sm font-bold text-ink-900">Track as a guest</h2>
          <p className="text-xs text-ink-500 mt-0.5">Enter your order ID and phone number from checkout.</p>
        </div>

        <form onSubmit={handleGuestSearch} className="space-y-3">
          <div>
            <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-1.5">Order ID</label>
            <input
              type="text"
              value={guestLookup.orderId}
              onChange={(event) => setGuestLookup((current) => ({ ...current, orderId: event.target.value }))}
              placeholder="Paste your order ID"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-1.5">Phone number</label>
            <input
              type="tel"
              value={guestLookup.phone}
              onChange={(event) => setGuestLookup((current) => ({ ...current, phone: event.target.value }))}
              placeholder="024 123 4567"
              className="input-field"
            />
          </div>
          <button type="submit" disabled={loading} className="btn-outline w-full">
            {loading && !searched ? 'Checking...' : 'Track this order'}
          </button>
        </form>
      </div>

      {error && (
        <div className="alert-error mb-4">{error}</div>
      )}

      {loading && (
        <div className="flex justify-center py-10">
          <div className="w-8 h-8 spinner" />
        </div>
      )}

      {!loading && searched && orders.length === 0 && !error && (
        <div className="text-center py-14">
          <div className="w-14 h-14 bg-surface-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <svg className="w-6 h-6 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
          </div>
          <p className="font-semibold text-ink-900">No orders found</p>
          <p className="text-sm text-ink-500 mt-1">Double-check the order ID and phone number.</p>
        </div>
      )}

      {orders.length > 0 && (
        <div className="space-y-2">
          {orders.map((order) => {
            const time = new Date(order.timestamp).toLocaleString('en-GH', {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            });
            const phoneQuery = guestOrderPhoneMap[order.id] ? `&phone=${encodeURIComponent(guestOrderPhoneMap[order.id])}` : '';
            const tracking = trackingMap[order.id];
            const effectiveOrder = tracking?.order || order;
            const status = getCustomerOrderProgress(effectiveOrder, tracking?.assignment);
            const liveMapUrl = buildLiveMapUrl(tracking?.liveLocation);
            const orderDetailsHref = `/order?id=${order.id}${phoneQuery}`;
            const deliveryProofCode = !status.isPickupOrder && status.state !== 'delivered'
              ? formatDeliveryProofCode(effectiveOrder.delivery_proof_code)
              : '';

            return (
              <div
                key={order.id}
                role="link"
                tabIndex={0}
                onClick={() => router.push(orderDetailsHref)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    router.push(orderDetailsHref);
                  }
                }}
                className="card-hover p-4 block group cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-2xs text-ink-500 font-medium tabular-nums">#{formatOrderShortId(order.id)}</p>
                    <p className="text-base font-medium text-ink-900 mt-0.5 truncate">
                      {formatOrderItemSummary(order.items)}
                    </p>
                    <p className="text-2xs text-ink-400 mt-1">{time}</p>
                    {tracking?.rider?.name && (
                      <div className="flex items-center gap-1.5 mt-2">
                        {tracking.rider.avatarUrl ? (
                          <img src={tracking.rider.avatarUrl} alt={tracking.rider.name} className="w-5 h-5 rounded-full object-cover shrink-0" />
                        ) : (
                          <div className="w-5 h-5 rounded-full bg-brand-100 flex items-center justify-center shrink-0">
                            <span className="text-[9px] font-bold text-brand-700">{tracking.rider.name[0].toUpperCase()}</span>
                          </div>
                        )}
                        <p className="text-xs text-ink-500">Rider: {tracking.rider.name}</p>
                      </div>
                    )}
                    {tracking?.liveLocation?.updatedAt && (
                      <p className="text-xs text-brand-600 mt-1 font-medium">Live location updated {formatTimeAgo(tracking.liveLocation.updatedAt)}</p>
                    )}
                    {deliveryProofCode && (
                      <div className="mt-2 inline-flex items-center gap-2 rounded-xl border border-brand-100 bg-brand-50 px-2.5 py-2">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-700">Code</span>
                        <span className="text-sm font-bold tracking-[0.3em] text-ink-900">{deliveryProofCode}</span>
                      </div>
                    )}
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className={status.color}>
                      {status.label}
                    </span>
                    <p className="text-base font-bold text-ink-900 mt-1.5 tabular-nums">{formatPrice(order.total)}</p>
                  </div>
                </div>
                {(tracking?.rider || tracking?.liveLocation) && (
                  <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                    <span className="text-ink-500">
                      {tracking?.liveLocation ? 'Live rider tracking available' : 'Rider assigned'}
                    </span>
                    {liveMapUrl && (
                      <a
                        href={liveMapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-brand-600 font-semibold"
                        onClick={(event) => event.stopPropagation()}
                      >
                        Open map
                      </a>
                    )}
                  </div>
                )}
                <div className="flex justify-end mt-2">
                  <Link
                    href={orderDetailsHref}
                    className="text-2xs text-ink-400 font-medium group-hover:text-brand-600 transition-colors flex items-center gap-1"
                    onClick={(event) => event.stopPropagation()}
                  >
                    View details
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                    </svg>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
