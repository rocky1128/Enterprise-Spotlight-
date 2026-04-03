'use client';

import { useEffect, useRef, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getOrderById, confirmOrderPayment, getOrderTracking, submitOrderRatings } from '../../lib/orders';
import { formatPrice } from '../../lib/menu-data';
import { getCustomerOrderProgress } from '../../lib/order-status';
import { initiatePayment, generateReference } from '../../lib/paystack';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useRoutePrefetch } from '../../hooks/useRoutePrefetch';

function readNoteSegment(notes = '', label) {
  const segment = notes.split('|').map((part) => part.trim()).find((part) => part.startsWith(`${label}:`));
  return segment ? segment.replace(`${label}:`, '').trim() : '';
}

function buildLocationLink(liveLocation) {
  if (!liveLocation?.latitude || !liveLocation?.longitude) return null;
  return `https://www.google.com/maps/search/?api=1&query=${liveLocation.latitude},${liveLocation.longitude}`;
}

function formatTimeAgo(dateString) {
  const seconds = Math.floor((Date.now() - new Date(dateString).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

function formatDeliveryProofCode(value) {
  const digits = `${value || ''}`.replace(/\D/g, '').slice(0, 4);
  return digits.length === 4 ? digits.split('').join(' ') : '';
}

const LOW_RATING_THRESHOLD = 3;
const LOW_RATING_OPTIONS = {
  food: [
    'Food was cold',
    'Taste was not right',
    'Portion was too small',
    'Order was incomplete',
    'Took too long',
  ],
  rider: [
    'Delivery took too long',
    'Could not find my location',
    'Poor communication',
    'Order handling issue',
    'Unprofessional behavior',
  ],
};

function normalizeFeedbackReasons(value) {
  return Array.isArray(value)
    ? [...new Set(value.map((reason) => `${reason}`.trim()).filter(Boolean))]
    : [];
}

function createEmptyRatingFeedback() {
  return {
    rating: 0,
    reasons: [],
    note: '',
  };
}

function createDefaultRatingsState() {
  return {
    food: createEmptyRatingFeedback(),
    rider: createEmptyRatingFeedback(),
  };
}

function buildRatingsStateFromOrder(order) {
  const foodRating = Number(order?.food_rating) || 0;
  const riderRating = Number(order?.rider_rating) || 0;

  return {
    food: {
      rating: foodRating,
      reasons: foodRating <= LOW_RATING_THRESHOLD ? normalizeFeedbackReasons(order?.food_feedback_reasons) : [],
      note: foodRating <= LOW_RATING_THRESHOLD ? `${order?.food_feedback_note || ''}` : '',
    },
    rider: {
      rating: riderRating,
      reasons: riderRating <= LOW_RATING_THRESHOLD ? normalizeFeedbackReasons(order?.rider_feedback_reasons) : [],
      note: riderRating <= LOW_RATING_THRESHOLD ? `${order?.rider_feedback_note || ''}` : '',
    },
  };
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

  if (progress.state === 'rider_assigned') {
    return (
      <div className="bg-[#fff7ed] rounded-2xl p-6 text-center mb-5 border border-amber-200/70">
        <div className="w-14 h-14 bg-gradient-to-br from-amber-400 to-orange-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 9.75a3.375 3.375 0 116.75 0c0 1.294-.421 2.49-1.134 3.458L12 16.5l-2.241-3.292A5.959 5.959 0 018.625 9.75z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 10.5h.008v.008H12V10.5z" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Rider assigned to your order</h1>
        <p className="text-base text-ink-500 mt-1.5">A rider has been assigned and will accept the trip shortly.</p>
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

  if (progress.state === 'rider_at_restaurant') {
    return (
      <div className="bg-[#eff6ff] rounded-2xl p-6 text-center mb-5 border border-blue-200/70">
        <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-sky-600 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.016a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 1.189a3 3 0 01-.621 4.72m-13.5 8.65h3.75a.75.75 0 00.75-.75V13.5a.75.75 0 00-.75-.75H6.75a.75.75 0 00-.75.75v3.75c0 .415.336.75.75.75z" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Rider is at Komis</h1>
        <p className="text-base text-ink-500 mt-1.5">Your rider has arrived at the restaurant and is collecting your order.</p>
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
  const assignStatus = tracking.assignment?.status;
  const riderStatus = (assignStatus === 'picked_up' || tracking.order?.status === 'dispatched')
    ? 'Rider is on the way'
    : assignStatus === 'arrived_at_restaurant'
      ? 'Rider has arrived at Komis'
      : assignStatus === 'accepted'
        ? 'Rider has accepted your order'
        : assignStatus === 'assigned'
          ? 'Rider assigned to your order'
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
        {tracking.rider?.name && (
          <div className="flex items-center gap-2">
            {tracking.rider.avatarUrl ? (
              <img src={tracking.rider.avatarUrl} alt={tracking.rider.name} className="w-6 h-6 rounded-full object-cover shrink-0" />
            ) : (
              <div className="w-6 h-6 rounded-full bg-brand-100 flex items-center justify-center shrink-0">
                <span className="text-[10px] font-bold text-brand-700">{tracking.rider.name[0].toUpperCase()}</span>
              </div>
            )}
            <span>{tracking.rider.name}</span>
          </div>
        )}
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

function DeliveryProofCard({ code, verified }) {
  const formattedCode = formatDeliveryProofCode(code);

  if (!formattedCode) {
    return null;
  }

  return (
    <div className={`card p-4 mb-3 ${verified ? 'border border-brand-200/70 bg-brand-50' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-ink-900">Delivery confirmation code</h3>
          <p className="mt-0.5 text-xs text-ink-500">
            {verified
              ? 'This delivery was completed with your confirmation code.'
              : 'Share this 4-digit code with the rider only after your order is in your hands.'}
          </p>
        </div>
        {verified && (
          <span className="badge-success">Verified</span>
        )}
      </div>

      <div className="mt-4 rounded-2xl border border-ink-200/70 bg-white px-4 py-4 text-center">
        <p className="text-3xl font-bold tracking-[0.35em] text-ink-900">{formattedCode}</p>
      </div>
    </div>
  );
}

function RatingFollowUp({ options, reasons, note, onToggleReason, onNoteChange }) {
  return (
    <div className="mt-3 rounded-2xl border border-amber-200/70 bg-white p-3">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-600">Help us improve</p>
      <p className="mt-1 text-sm text-ink-500">Select all that apply and tell us anything we missed.</p>

      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((option) => {
          const active = reasons.includes(option);
          return (
            <button
              key={option}
              type="button"
              onClick={() => onToggleReason(option)}
              className={`rounded-full border px-3 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'border-brand-500 bg-brand-500 text-white'
                  : 'border-ink-200 bg-surface-50 text-ink-600 hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700'
              }`}
            >
              {option}
            </button>
          );
        })}
      </div>

      <textarea
        value={note}
        onChange={(event) => onNoteChange(event.target.value)}
        placeholder="Share more details if you want..."
        rows={3}
        className="mt-3 w-full rounded-2xl border border-ink-200 bg-surface-50 px-4 py-3 text-sm text-ink-900 placeholder-ink-400 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
      />
    </div>
  );
}

function RatingSelector({ title, subtitle, value, onChange, children }) {
  return (
    <div className="rounded-2xl border border-ink-200/60 bg-surface-50 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink-900">{title}</p>
          <p className="mt-0.5 text-xs text-ink-500">{subtitle}</p>
        </div>
        <span className="text-xs font-semibold text-ink-400">{value ? `${value}/5` : 'Tap to rate'}</span>
      </div>

      <div className="mt-3 flex items-center gap-2">
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= value;
          return (
            <button
              key={star}
              type="button"
              onClick={() => onChange(star)}
              className={`flex h-10 w-10 items-center justify-center rounded-2xl border transition-colors ${
                active
                  ? 'border-amber-300 bg-amber-50 text-amber-500'
                  : 'border-ink-100 bg-white text-ink-300 hover:border-amber-200 hover:text-amber-400'
              }`}
              aria-label={`${star} star${star === 1 ? '' : 's'}`}
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8">
                <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.5a.6.6 0 011.04 0l2.33 4.72 5.21.76a.6.6 0 01.33 1.02l-3.77 3.68.89 5.19a.6.6 0 01-.87.63L12 17.06 7.35 19.5a.6.6 0 01-.87-.63l.89-5.19-3.77-3.68a.6.6 0 01.33-1.02l5.21-.76 2.34-4.72z" />
              </svg>
            </button>
          );
        })}
      </div>

      {children}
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
  const [ratings, setRatings] = useState(createDefaultRatingsState);
  const [ratingsDirty, setRatingsDirty] = useState(false);
  const ratingsOrderIdRef = useRef('');
  const ratingsSaveInFlightRef = useRef(false);
  const queuedRatingsRef = useRef(null);
  const ratingsSaveTimeoutRef = useRef(null);

  useRoutePrefetch(['/menu', '/track', '/cart']);

  useEffect(() => {
    if (!orderId) return undefined;

    const trackingOptions = { accessToken, phone: guestPhone };
    const refreshTracking = async () => {
      try {
        const trackingData = await getOrderTracking(orderId, trackingOptions);
        setOrder(trackingData?.order || null);
        setTracking(trackingData);
      } catch {
        const fallbackOrder = await getOrderById(orderId, trackingOptions).catch(() => null);
        setOrder(fallbackOrder);
        setTracking(null);
      }
    };

    const fetchOrder = async (showInitialLoader = false) => {
      if (showInitialLoader) {
        setLoading(true);
      }

      try {
        await refreshTracking();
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
    const interval = setInterval(fetchOrder, 2500);
    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleVisibilityRefresh);

    let ordersChannel = null;
    let assignmentsChannel = null;
    let presenceChannel = null;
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
          () => {
            refreshTracking();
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

      presenceChannel = supabase
        .channel(`order-presence-${orderId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'rider_presence',
            filter: `current_order_id=eq.${orderId}`,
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
      if (presenceChannel) {
        supabase.removeChannel(presenceChannel);
      }
    };
  }, [orderId, accessToken, guestPhone]);

  useEffect(() => {
    if (!order?.id) return;

    const nextRatings = buildRatingsStateFromOrder(order);
    const isNewOrder = ratingsOrderIdRef.current !== order.id;

    if (isNewOrder || !ratingsDirty) {
      ratingsOrderIdRef.current = order.id;
      queuedRatingsRef.current = null;
      ratingsSaveInFlightRef.current = false;
      if (ratingsSaveTimeoutRef.current) {
        window.clearTimeout(ratingsSaveTimeoutRef.current);
        ratingsSaveTimeoutRef.current = null;
      }
      setRatings(nextRatings);
      setRatingsDirty(false);
    }
  }, [
    order?.id,
    order?.food_feedback_note,
    order?.food_feedback_reasons,
    order?.food_rating,
    order?.rider_feedback_note,
    order?.rider_feedback_reasons,
    order?.rider_rating,
    ratingsDirty,
  ]);

  useEffect(() => () => {
    if (ratingsSaveTimeoutRef.current) {
      window.clearTimeout(ratingsSaveTimeoutRef.current);
    }
  }, []);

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

  const progress = getCustomerOrderProgress(order, tracking?.assignment);
  const isPaid = progress.state !== 'pending_payment';
  const shouldShowTracking = !progress.isPickupOrder && progress.state !== 'pending_payment';
  const canRateOrder = progress.state === 'picked_up' || progress.state === 'delivered';
  const canRateRider = canRateOrder && !progress.isPickupOrder && !!tracking?.assignment;
  const shouldShowDeliveryProof = !progress.isPickupOrder
    && progress.state !== 'pending_payment'
    && (progress.state !== 'delivered' || Boolean(order.delivery_proof_verified_at));

  const buildRatingsPayload = (nextRatings) => {
    const payload = {};
    const foodFeedback = nextRatings.food || createEmptyRatingFeedback();
    const riderFeedback = nextRatings.rider || createEmptyRatingFeedback();

    if (Number.isInteger(foodFeedback.rating) && foodFeedback.rating >= 1 && foodFeedback.rating <= 5) {
      payload.foodRating = foodFeedback.rating;
      payload.foodFeedbackReasons = foodFeedback.rating <= LOW_RATING_THRESHOLD ? normalizeFeedbackReasons(foodFeedback.reasons) : [];
      payload.foodFeedbackNote = foodFeedback.rating <= LOW_RATING_THRESHOLD ? `${foodFeedback.note || ''}` : '';
    }

    if (canRateRider && Number.isInteger(riderFeedback.rating) && riderFeedback.rating >= 1 && riderFeedback.rating <= 5) {
      payload.riderRating = riderFeedback.rating;
      payload.riderFeedbackReasons = riderFeedback.rating <= LOW_RATING_THRESHOLD ? normalizeFeedbackReasons(riderFeedback.reasons) : [];
      payload.riderFeedbackNote = riderFeedback.rating <= LOW_RATING_THRESHOLD ? `${riderFeedback.note || ''}` : '';
    }

    return payload;
  };

  const flushQueuedRatings = async () => {
    if (ratingsSaveTimeoutRef.current) {
      window.clearTimeout(ratingsSaveTimeoutRef.current);
      ratingsSaveTimeoutRef.current = null;
    }

    if (ratingsSaveInFlightRef.current || !order?.id) return;

    const nextRatings = queuedRatingsRef.current;
    if (!nextRatings) return;

    const payload = buildRatingsPayload(nextRatings);
    if (!Object.keys(payload).length) {
      queuedRatingsRef.current = null;
      setRatingsDirty(false);
      return;
    }

    queuedRatingsRef.current = null;
    ratingsSaveInFlightRef.current = true;

    try {
      const updatedOrder = await submitOrderRatings(
        order.id,
        payload,
        {
          accessToken,
          phone: guestPhone,
        },
      );

      if (updatedOrder) {
        setOrder(updatedOrder);
        setTracking((current) => (
          current
            ? {
                ...current,
                order: updatedOrder,
              }
            : current
        ));
      }

      if (!queuedRatingsRef.current) {
        setRatingsDirty(false);
      }
    } catch (error) {
      queuedRatingsRef.current = null;
      setRatings(buildRatingsStateFromOrder(order));
      setRatingsDirty(false);
      showToast(error.message || 'Could not save your feedback right now.', 'error');
    } finally {
      ratingsSaveInFlightRef.current = false;
      if (queuedRatingsRef.current) {
        flushQueuedRatings();
      }
    }
  };

  const queueRatingsSave = (nextRatings, delayMs = 120) => {
    queuedRatingsRef.current = nextRatings;
    setRatings(nextRatings);
    setRatingsDirty(true);

    if (ratingsSaveTimeoutRef.current) {
      window.clearTimeout(ratingsSaveTimeoutRef.current);
    }

    ratingsSaveTimeoutRef.current = window.setTimeout(() => {
      ratingsSaveTimeoutRef.current = null;
      flushQueuedRatings();
    }, delayMs);
  };

  const handleRatingChange = (field, value) => {
    if (!order) return;
    if (!ratingsDirty && ratings[field]?.rating === value) return;

    const currentFeedback = ratings[field] || createEmptyRatingFeedback();
    const nextRatings = {
      ...ratings,
      [field]: {
        rating: value,
        reasons: value <= LOW_RATING_THRESHOLD ? currentFeedback.reasons : [],
        note: value <= LOW_RATING_THRESHOLD ? currentFeedback.note : '',
      },
    };

    queueRatingsSave(nextRatings);
  };

  const handleFeedbackReasonToggle = (field, reason) => {
    if (!order) return;

    const currentFeedback = ratings[field] || createEmptyRatingFeedback();
    const nextReasons = currentFeedback.reasons.includes(reason)
      ? currentFeedback.reasons.filter((item) => item !== reason)
      : [...currentFeedback.reasons, reason];

    queueRatingsSave({
      ...ratings,
      [field]: {
        ...currentFeedback,
        reasons: nextReasons,
      },
    });
  };

  const handleFeedbackNoteChange = (field, note) => {
    if (!order) return;

    const currentFeedback = ratings[field] || createEmptyRatingFeedback();
    queueRatingsSave({
      ...ratings,
      [field]: {
        ...currentFeedback,
        note,
      },
    }, 500);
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

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-6">
      <StatusSplash progress={progress} />

      {paymentMessage && (
        <div className="alert-warning mb-3">{paymentMessage}</div>
      )}

      {/* Order ID + status badge */}
      <div className="card p-4 mb-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-2xs text-ink-500 uppercase tracking-wider font-semibold">Order #{order.id.slice(-6)}</p>
            <span className={`inline-block mt-1.5 ${progress.color}`}>
              {progress.label}
            </span>
          </div>
          <span className="text-xl font-bold text-ink-900 tabular-nums">{formatPrice(order.total)}</span>
        </div>
        {order.delivery_address && (
          <p className="mt-2 text-sm text-ink-500 leading-snug">{order.delivery_address}</p>
        )}
      </div>

      {/* Rider info card (delivery only) */}
      {shouldShowTracking && tracking?.assignment && (
        <div className="card p-4 mb-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {tracking.rider && (
                tracking.rider.avatarUrl ? (
                  <img
                    src={tracking.rider.avatarUrl}
                    alt={tracking.rider.name}
                    className="w-11 h-11 rounded-full object-cover shrink-0 ring-2 ring-ink-100"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-brand-100 flex items-center justify-center shrink-0 ring-2 ring-ink-100">
                    <span className="text-sm font-bold text-brand-700">
                      {(tracking.rider.name || 'R')[0].toUpperCase()}
                    </span>
                  </div>
                )
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink-900">
                  {tracking.assignment?.status === 'picked_up' || order.status === 'dispatched'
                    ? 'Rider is on the way'
                    : tracking.assignment?.status === 'arrived_at_restaurant'
                      ? 'Rider has arrived at Komis'
                      : tracking.assignment?.status === 'accepted'
                        ? 'Rider accepted your order'
                        : 'Rider assigned to your order'}
                </p>
                {tracking.rider?.name && (
                  <p className="text-sm text-ink-500 mt-0.5">{tracking.rider.name}</p>
                )}
              </div>
            </div>
            {tracking.rider?.phone && (
              <a
                href={`tel:${tracking.rider.phone}`}
                className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-100 text-sm font-semibold text-ink-800 hover:bg-surface-200 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                </svg>
                Call
              </a>
            )}
          </div>
        </div>
      )}

      {shouldShowDeliveryProof && (
        <DeliveryProofCard
          code={order.delivery_proof_code}
          verified={Boolean(order.delivery_proof_verified_at)}
        />
      )}

      {/* Payment pending */}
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

      {/* Vertical progress steps */}
      {isPaid && (
        <div className="card p-5 mb-3">
          <p className="text-xs font-bold uppercase tracking-widest text-ink-400 mb-4">Order progress</p>
          <div className="space-y-0">
            {progress.steps.map(({ label, done, active }, index) => {
              const isLast = index === progress.steps.length - 1;
              return (
                <div key={label} className="flex gap-3">
                  {/* Line + dot column */}
                  <div className="flex flex-col items-center">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
                      done ? 'bg-brand-500' : 'bg-surface-100'
                    } ${active ? 'ring-4 ring-brand-100' : ''}`}>
                      {done && !active ? (
                        <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                        </svg>
                      ) : (
                        <span className={`text-xs font-bold ${done ? 'text-white' : 'text-ink-400'}`}>{index + 1}</span>
                      )}
                    </div>
                    {!isLast && (
                      <div className={`w-0.5 flex-1 my-1 rounded-full ${done ? 'bg-brand-400' : 'bg-ink-100'}`} style={{ minHeight: '20px' }} />
                    )}
                  </div>
                  {/* Label */}
                  <div className={`pb-4 flex-1 ${isLast ? 'pb-0' : ''}`}>
                    <p className={`text-sm font-semibold leading-7 ${done ? 'text-ink-900' : 'text-ink-400'} ${active ? 'text-brand-600' : ''}`}>
                      {label}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Items */}
      <div className="card p-4 mb-3">
        <h3 className="font-semibold text-ink-900 text-sm mb-2.5">Items</h3>
        {order.items?.map((item, index) => (
          <div key={`${item.name}-${index}`} className="flex justify-between text-base py-1.5">
            <span className="text-ink-500">{item.quantity}x {item.name}</span>
            <span className="text-ink-900 font-medium tabular-nums">{formatPrice(item.price * item.quantity)}</span>
          </div>
        ))}
      </div>

      {canRateOrder && (
        <div className="card p-4 mb-3">
          <h3 className="text-sm font-semibold text-ink-900">Rate your order</h3>

          <div className="mt-4 space-y-3">
            <RatingSelector
              title="Food rating"
              subtitle="How was the meal?"
              value={ratings.food.rating}
              onChange={(value) => handleRatingChange('food', value)}
            >
              {ratings.food.rating > 0 && ratings.food.rating <= LOW_RATING_THRESHOLD && (
                <RatingFollowUp
                  options={LOW_RATING_OPTIONS.food}
                  reasons={ratings.food.reasons}
                  note={ratings.food.note}
                  onToggleReason={(reason) => handleFeedbackReasonToggle('food', reason)}
                  onNoteChange={(value) => handleFeedbackNoteChange('food', value)}
                />
              )}
            </RatingSelector>

            {canRateRider && (
              <RatingSelector
                title="Rider rating"
                subtitle={tracking?.rider?.name ? `How was ${tracking.rider.name}?` : 'How was the delivery rider?'}
                value={ratings.rider.rating}
                onChange={(value) => handleRatingChange('rider', value)}
              >
                {ratings.rider.rating > 0 && ratings.rider.rating <= LOW_RATING_THRESHOLD && (
                  <RatingFollowUp
                    options={LOW_RATING_OPTIONS.rider}
                    reasons={ratings.rider.reasons}
                    note={ratings.rider.note}
                    onToggleReason={(reason) => handleFeedbackReasonToggle('rider', reason)}
                    onNoteChange={(value) => handleFeedbackNoteChange('rider', value)}
                  />
                )}
              </RatingSelector>
            )}
          </div>
        </div>
      )}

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
