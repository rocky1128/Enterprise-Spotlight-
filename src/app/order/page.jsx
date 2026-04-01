'use client';

import { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getOrderById, confirmOrderPayment, getOrderTracking } from '../../lib/orders';
import { formatPrice } from '../../lib/menu-data';
import { getCustomerOrderProgress, normalizeOrder } from '../../lib/order-status';
import { initiatePayment, generateReference } from '../../lib/paystack';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useRoutePrefetch } from '../../hooks/useRoutePrefetch';

function readNoteSegment(notes = '', label) {
  const segment = notes.split('|').map((part) => part.trim()).find((part) => part.startsWith(`${label}:`));
  return segment ? segment.replace(`${label}:`, '').trim() : '';
}

function formatTimeAgo(isoString) {
  if (!isoString) return '';

  const diff = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function buildLocationLink(liveLocation) {
  if (!liveLocation?.latitude || !liveLocation?.longitude) return '';
  return `https://www.google.com/maps/search/?api=1&query=${liveLocation.latitude},${liveLocation.longitude}`;
}

function StatusSplash({ progress }) {
  if (progress.state === 'pending_payment') {
    return (
      <div className="bg-surface-100 rounded-2xl p-6 text-center mb-5 border border-ink-200/60">
        <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-card">
          <svg className="w-7 h-7 text-amber-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Payment still pending</h1>
        <p className="text-base text-ink-500 mt-1.5">Complete payment to send your order to the kitchen.</p>
      </div>
    );
  }

  if (progress.state === 'ready') {
    return (
      <div className="bg-brand-50 rounded-2xl p-6 text-center mb-5 ring-2 ring-brand-300/40">
        <div className="w-14 h-14 bg-gradient-to-br from-brand-400 to-brand-600 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-btn-green">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">
          {progress.isPickupOrder ? 'Your order is ready!' : 'Your order is ready for pickup'}
        </h1>
        <p className="text-base text-ink-500 mt-1.5">
          {progress.isPickupOrder
            ? 'Come pick it up at the counter.'
            : 'The kitchen has finished your order. A rider can collect it now.'}
        </p>
      </div>
    );
  }

  if (progress.state === 'rider_accepted') {
    return (
      <div className="bg-[#fff7ed] rounded-2xl p-6 text-center mb-5 border border-amber-200/70">
        <div className="w-14 h-14 bg-gradient-to-br from-amber-400 to-orange-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 9.75a3.375 3.375 0 116.75 0c0 1.294-.421 2.49-1.134 3.458L12 16.5l-2.241-3.292A5.959 5.959 0 018.625 9.75z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 10.5h.008v.008H12V10.5z" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Rider accepted your order</h1>
        <p className="text-base text-ink-500 mt-1.5">Your rider is heading to the restaurant now.</p>
      </div>
    );
  }

  if (progress.state === 'on_the_way') {
    return (
      <div className="bg-[#eff6ff] rounded-2xl p-6 text-center mb-5 border border-blue-200/70">
        <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-sky-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25V15m0 0V9.75m0 5.25h6m-6 0H5.25m9.75 0H18m-3-5.25h3m-3 0V7.5m0 2.25H9m6 0a3 3 0 110-6 3 3 0 010 6zM9 20.25a3 3 0 100-6 3 3 0 000 6z" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Your order is on the way</h1>
        <p className="text-base text-ink-500 mt-1.5">The rider has picked up your food and is heading to you.</p>
      </div>
    );
  }

  if (progress.state === 'picked_up' || progress.state === 'delivered') {
    return (
      <div className="bg-brand-50 rounded-2xl p-6 text-center mb-5">
        <div className="w-14 h-14 bg-gradient-to-br from-brand-400 to-brand-600 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">
          {progress.isPickupOrder ? 'Order complete' : 'Order delivered'}
        </h1>
        <p className="text-base text-ink-500 mt-1.5">
          {progress.isPickupOrder ? 'Thank you for ordering with Komis Kenkey.' : 'Your order has been delivered. Enjoy your meal.'}
        </p>
      </div>
    );
  }

  return (
    <div className="bg-accent-orange-light rounded-2xl p-6 text-center mb-5">
      <div className="w-14 h-14 bg-gradient-to-br from-amber-400 to-orange-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
        <svg className="w-7 h-7 text-white animate-spin" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v3.75m6.364 1.886l-2.652 2.652M21 12h-3.75m-1.886 6.364l-2.652-2.652M12 17.25V21m-6.364-1.886l2.652-2.652M3 12h3.75m1.886-6.364l2.652 2.652" />
        </svg>
      </div>
      <h1 className="text-xl font-bold text-ink-900 tracking-tight">Preparing your order</h1>
      <p className="text-base text-ink-500 mt-1.5">Payment confirmed. Your food is being made.</p>
    </div>
  );
}

function LiveTrackingCard({ tracking }) {
  if (!tracking?.assignment && !tracking?.rider) return null;

  const mapUrl = buildLocationLink(tracking.liveLocation);
  const riderStatus = tracking.assignment?.status === 'picked_up' || tracking.order?.status === 'dispatched'
    ? 'Rider is on the way'
    : tracking.assignment?.status === 'accepted'
      ? 'Rider has accepted your order'
      : 'Waiting for rider update';

  return (
    <div className="card p-4 mb-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-ink-900 text-sm">Live rider tracking</h3>
          <p className="text-xs text-ink-500 mt-0.5">Updates from the rider app appear here automatically.</p>
        </div>
        {tracking.liveLocation && (
          <span className="badge-success">Live</span>
        )}
      </div>

      <div className="mt-3 space-y-2 text-sm text-ink-600">
        <p className="font-medium text-ink-900">{riderStatus}</p>
        {tracking.rider?.name && <p>Rider: {tracking.rider.name}</p>}
        {tracking.liveLocation?.updatedAt && <p>Last location update: {formatTimeAgo(tracking.liveLocation.updatedAt)}</p>}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {tracking.rider?.phone && (
          <a href={`tel:${tracking.rider.phone}`} className="btn-outline w-full text-center block">
            Call rider
          </a>
        )}
        {mapUrl && (
          <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="btn-green w-full text-center block">
            Open live map
          </a>
        )}
      </div>
    </div>
  );
}

function OrderContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('id');
  const guestPhone = searchParams.get('phone') || '';
  const { user, accessToken } = useAuth();
  const { showToast } = useToast();
  const [order, setOrder] = useState(null);
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRetrying, setIsRetrying] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState('');

  useRoutePrefetch(['/menu', '/track', '/cart']);

  useEffect(() => {
    if (!orderId) return undefined;

    const trackingOptions = { accessToken, phone: guestPhone };
    const refreshTracking = async () => {
      try {
        const trackingData = await getOrderTracking(orderId, trackingOptions);
        setTracking(trackingData);
      } catch {
        setTracking(null);
      }
    };

    const fetchOrder = async (showInitialLoader = false) => {
      if (showInitialLoader) {
        setLoading(true);
      }

      try {
        const [orderData, trackingData] = await Promise.all([
          getOrderById(orderId, trackingOptions),
          getOrderTracking(orderId, trackingOptions).catch(() => null),
        ]);
        setOrder(orderData);
        setTracking(trackingData);
      } catch {
        if (showInitialLoader) {
          setOrder(null);
          setTracking(null);
        }
      } finally {
        if (showInitialLoader) {
          setLoading(false);
        }
      }
    };

    const handleVisibilityRefresh = () => {
      if (document.visibilityState === 'visible') {
        fetchOrder();
      }
    };
    const handleFocusRefresh = () => {
      fetchOrder();
    };

    fetchOrder(true);
    const interval = setInterval(fetchOrder, 5000);
    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleVisibilityRefresh);

    let ordersChannel = null;
    let assignmentsChannel = null;
    try {
      ordersChannel = supabase
        .channel(`order-${orderId}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'orders',
            filter: `id=eq.${orderId}`,
          },
          (payload) => {
            if (payload.new) {
              setOrder(normalizeOrder(payload.new));
            }
          },
        )
        .subscribe();

      assignmentsChannel = supabase
        .channel(`order-assignment-${orderId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'rider_assignments',
            filter: `order_id=eq.${orderId}`,
          },
          () => {
            refreshTracking();
          },
        )
        .subscribe();
    } catch {
      // Real-time is optional.
    }

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
      if (ordersChannel) {
        supabase.removeChannel(ordersChannel);
      }
      if (assignmentsChannel) {
        supabase.removeChannel(assignmentsChannel);
      }
    };
  }, [orderId, accessToken, guestPhone]);

  const handleRetryPayment = async () => {
    if (!order) return;
    setIsRetrying(true);
    setPaymentMessage('');
    try {
      const reference = generateReference();
      const customerPhone = order.customer_phone?.replace(/\s/g, '') || '';
      await initiatePayment({
        email: user?.email || `${customerPhone || order.id}@customer.komiskenkey.com`,
        amount: Number(order.total),
        reference,
        phone: customerPhone,
        metadata: {
          orderId: order.id,
          customerName: order.customer_name,
          address: order.delivery_address,
        },
        onSuccess: async (transaction) => {
          try {
            const response = await fetch(`/api/paystack/verify?reference=${transaction.reference}`, {
              cache: 'no-store',
            });
            const data = await response.json();
            if (data.success) {
              const updatedOrder = await confirmOrderPayment(order.id, transaction.reference, data.amount, accessToken);
              setOrder(updatedOrder);
              showToast('Payment confirmed', 'success');
              setPaymentMessage('');
            } else {
              setPaymentMessage('Payment submitted. Confirming now. This page will update automatically.');
            }
          } catch {
            setPaymentMessage('Payment submitted. Confirming now. This page will update automatically.');
          } finally {
            setIsRetrying(false);
          }
        },
        onCancel: () => {
          setPaymentMessage('Payment cancelled. You can try again anytime.');
          setIsRetrying(false);
        },
        onError: (error) => {
          setPaymentMessage(error?.message || 'Payment failed. Please try again.');
          setIsRetrying(false);
        },
      });
    } catch (error) {
      setPaymentMessage(error.message || 'Something went wrong.');
      setIsRetrying(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 spinner" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <h2 className="text-xl font-bold text-ink-900 tracking-tight">Order not found</h2>
        <p className="text-base text-ink-500 mt-1">Check the order ID and try again</p>
        <Link href="/menu" className="btn-green mt-6">Back to menu</Link>
      </div>
    );
  }

  const progress = getCustomerOrderProgress(order, tracking?.assignment);
  const isPaid = progress.state !== 'pending_payment';
  const scheduleLabel = readNoteSegment(order.notes, 'Schedule');
  const zoneLabel = readNoteSegment(order.notes, 'Zone');
  const shouldShowTracking = !progress.isPickupOrder && progress.state !== 'pending_payment';

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-6">
      <StatusSplash progress={progress} />

      {paymentMessage && (
        <div className="alert-warning mb-3">{paymentMessage}</div>
      )}

      <div className="card p-4 mb-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-2xs text-ink-500 uppercase tracking-wider font-semibold">Order #{order.id}</p>
            <span className={`inline-block mt-1.5 ${progress.color}`}>
              {progress.label}
            </span>
          </div>
          <span className="text-xl font-bold text-ink-900 tabular-nums">{formatPrice(order.total)}</span>
        </div>
      </div>

      <div className="card p-4 mb-3">
        <h3 className="font-semibold text-ink-900 text-sm mb-2.5">Fulfilment details</h3>
        <div className="space-y-1.5 text-base text-ink-500">
          <p>{order.order_type === 'in-person' ? 'Pickup order' : 'Delivery order'}</p>
          {scheduleLabel && <p>{scheduleLabel}</p>}
          {zoneLabel && <p>{zoneLabel}</p>}
          {order.delivery_address && <p className="text-ink-700 font-medium">{order.delivery_address}</p>}
        </div>
      </div>

      {shouldShowTracking && <LiveTrackingCard tracking={tracking} />}

      {order.status === 'pending_payment' && (
        <div className="card p-4 mb-3">
          <h3 className="font-semibold text-ink-900 text-sm mb-2">Complete your order</h3>
          <p className="text-base text-ink-500 leading-relaxed mb-4">
            Your items are saved. Complete payment to start preparation.
          </p>
          {accessToken ? (
            <button
              onClick={handleRetryPayment}
              disabled={isRetrying}
              className="btn-green w-full flex items-center justify-center gap-2"
            >
              {isRetrying ? (
                <>
                  <div className="w-4 h-4 spinner border-2 border-white/30 border-t-white" />
                  Starting payment...
                </>
              ) : (
                `Pay ${formatPrice(order.total)}`
              )}
            </button>
          ) : (
            <Link href="/auth/login" className="btn-green w-full text-center block">
              Sign in to pay
            </Link>
          )}
        </div>
      )}

      {isPaid && (
        <div className="card p-5 mb-3">
          <div className="flex items-center justify-between">
            {progress.steps.map(({ label, done, active }, index) => {

              return (
                <div key={label} className="flex-1 flex flex-col items-center relative">
                  {index > 0 && (
                    <div className={`absolute top-[14px] right-1/2 w-full h-[2px] -translate-y-1/2 rounded-full ${
                      done ? 'bg-brand-500' : 'bg-ink-100'
                    }`} />
                  )}
                  <div className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                    done ? 'bg-brand-500 text-white' : 'bg-surface-100 text-ink-400'
                  } ${active ? 'ring-4 ring-brand-200' : ''}`}>
                    {done && !active ? (
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                      </svg>
                    ) : index + 1}
                  </div>
                  <span className={`text-[9px] mt-2 font-medium text-center leading-tight ${done ? 'text-ink-900' : 'text-ink-400'}`}>
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="card p-4 mb-3">
        <h3 className="font-semibold text-ink-900 text-sm mb-2.5">Items</h3>
        {order.items?.map((item, index) => (
          <div key={`${item.name}-${index}`} className="flex justify-between text-base py-1.5">
            <span className="text-ink-500">{item.quantity}x {item.name}</span>
            <span className="text-ink-900 font-medium tabular-nums">{formatPrice(item.price * item.quantity)}</span>
          </div>
        ))}
      </div>

      <div className="space-y-2.5 mt-6">
        <Link href="/menu" className="btn-green w-full text-center block">Order again</Link>
        <Link href="/track" className="btn-outline w-full text-center block">My orders</Link>
      </div>
    </div>
  );
}

export default function OrderPage() {
  return (
    <Suspense
      fallback={(
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="w-8 h-8 spinner" />
        </div>
      )}
    >
      <OrderContent />
    </Suspense>
  );
}
