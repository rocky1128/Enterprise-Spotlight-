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
import OrderTrackingMap from '../../components/OrderTrackingMap';

/* ───────── helpers ───────── */

function readNoteSegment(notes = '', label) {
  const segment = notes.split('|').map((part) => part.trim()).find((part) => part.startsWith(`${label}:`));
  return segment ? segment.replace(`${label}:`, '').trim() : '';
}

function parseNotesCoords(notes = '') {
  const raw = readNoteSegment(notes, 'Coords');
  if (!raw) return null;
  const [lat, lng] = raw.split(',').map(Number);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { latitude: lat, longitude: lng };
  return null;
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

function formatEventTime(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function formatDeliveryProofCode(value) {
  const digits = `${value || ''}`.replace(/\D/g, '').slice(0, 4);
  return digits.length === 4 ? digits.split('') : [];
}

function getStatusMessage(progress, tracking) {
  if (progress.state === 'pending_payment') return 'Complete payment to start your order';
  if (progress.state === 'preparing') return 'Your order is being prepared';
  if (progress.state === 'ready') return progress.isPickupOrder ? 'Your order is ready for pickup!' : 'Your order is ready for a rider';
  if (progress.state === 'rider_assigned') return 'A rider has been assigned to your order';
  if (progress.state === 'rider_accepted') return 'Rider is on their way to pickup your order';
  if (progress.state === 'rider_at_restaurant') return 'Rider is at Komis collecting your food';
  if (progress.state === 'on_the_way') return 'Rider is on the way to you';
  if (progress.state === 'delivered' || progress.state === 'picked_up') return progress.isPickupOrder ? 'Order complete. Enjoy!' : 'Your order has been delivered!';
  return 'Processing your order';
}

function getLatestEvent(order, tracking, progress) {
  const assignedAt = tracking?.assignment?.assigned_at;
  const pickedUpAt = tracking?.assignment?.picked_up_at;
  const deliveredAt = tracking?.assignment?.delivered_at;

  if (progress.state === 'delivered' && deliveredAt) {
    return { time: formatEventTime(deliveredAt), text: 'Your order has been delivered.' };
  }
  if (progress.state === 'on_the_way' && pickedUpAt) {
    return { time: formatEventTime(pickedUpAt), text: 'Rider has picked up your order and is on the way.' };
  }
  if ((progress.state === 'rider_accepted' || progress.state === 'rider_assigned') && assignedAt) {
    return { time: formatEventTime(assignedAt), text: 'Your order has been assigned to a rider.' };
  }
  if (order?.ready_at) {
    return { time: formatEventTime(order.ready_at), text: 'Your food is ready.' };
  }
  if (order?.paid_at) {
    return { time: formatEventTime(order.paid_at), text: 'Payment confirmed. Your order is being prepared.' };
  }
  if (order?.timestamp) {
    return { time: formatEventTime(order.timestamp), text: 'Order placed successfully.' };
  }
  return null;
}

const RESTAURANT_LOCATION = {
  latitude: Number(process.env.NEXT_PUBLIC_RESTAURANT_LATITUDE) || 5.6382923,
  longitude: Number(process.env.NEXT_PUBLIC_RESTAURANT_LONGITUDE) || -0.1536789,
};

const LOW_RATING_THRESHOLD = 3;
const LOW_RATING_OPTIONS = {
  food: ['Food was cold', 'Taste was not right', 'Portion was too small', 'Order was incomplete', 'Took too long'],
  rider: ['Delivery took too long', 'Could not find my location', 'Poor communication', 'Order handling issue', 'Unprofessional behavior'],
};

function normalizeFeedbackReasons(value) {
  return Array.isArray(value) ? [...new Set(value.map((reason) => `${reason}`.trim()).filter(Boolean))] : [];
}

function createEmptyRatingFeedback() {
  return { rating: 0, reasons: [], note: '' };
}

function createDefaultRatingsState() {
  return { food: createEmptyRatingFeedback(), rider: createEmptyRatingFeedback() };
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

/* ───────── sub‑components ───────── */

function ProgressBar({ steps }) {
  const totalSegments = steps.length;
  const completedCount = steps.filter((s) => s.done).length;

  return (
    <div className="flex gap-1.5">
      {steps.map((step, index) => (
        <div
          key={step.label}
          className={`h-[5px] flex-1 rounded-full transition-all duration-500 ${
            step.done ? 'bg-brand-500' : 'bg-brand-100'
          }`}
        />
      ))}
    </div>
  );
}

function RiderCard({ tracking }) {
  if (!tracking?.rider) return null;

  return (
    <div className="flex items-center justify-between gap-3 py-4 px-1">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-full bg-surface-200 flex items-center justify-center flex-shrink-0">
          <svg className="w-6 h-6 text-ink-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
          </svg>
        </div>
        <div>
          <p className="text-base font-bold text-ink-900">{tracking.rider.name}</p>
          <p className="text-sm text-ink-500">Your rider</p>
        </div>
      </div>

      {tracking.rider?.phone && (
        <a
          href={`tel:${tracking.rider.phone}`}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-brand-200 text-brand-600 font-bold text-sm hover:bg-brand-50 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
          </svg>
          CALL RIDER
        </a>
      )}
    </div>
  );
}

function DeliveryPinDisplay({ code }) {
  const digits = formatDeliveryProofCode(code);
  if (digits.length !== 4) return null;

  return (
    <div className="py-5 border-t border-ink-100">
      <p className="text-xs text-ink-500 uppercase tracking-wider font-medium mb-3">Delivery PIN</p>
      <div className="flex items-center gap-4">
        <p className="text-sm font-semibold text-ink-700 leading-snug max-w-[120px]">
          Share this code with your rider
        </p>
        <div className="flex gap-2 flex-1 justify-end">
          {digits.map((digit, index) => (
            <div
              key={index}
              className="w-12 h-14 flex items-center justify-center rounded-xl border-2 border-brand-200 bg-brand-50"
            >
              <span className="text-xl font-bold text-brand-600">{digit}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DeliveryPinVerified({ code }) {
  const digits = formatDeliveryProofCode(code);
  if (digits.length !== 4) return null;

  return (
    <div className="py-5 border-t border-ink-100">
      <div className="flex items-center gap-2 mb-3">
        <svg className="w-4 h-4 text-brand-500" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="text-xs text-brand-600 uppercase tracking-wider font-semibold">Delivery verified</p>
      </div>
      <div className="flex gap-2">
        {digits.map((digit, index) => (
          <div
            key={index}
            className="w-12 h-14 flex items-center justify-center rounded-xl border-2 border-brand-200 bg-brand-50 opacity-60"
          >
            <span className="text-xl font-bold text-brand-600">{digit}</span>
          </div>
        ))}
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

/* ───────── main content ───────── */

function OrderContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('id');
  const paymentReference = searchParams.get('ref') || '';
  const guestPhone = searchParams.get('phone') || '';
  const orderAccessToken = searchParams.get('token') || '';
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
  const paymentRecoveryAttemptedRef = useRef('');

  useRoutePrefetch(['/menu', '/track', '/cart']);

  /* ── data fetching ── */

  useEffect(() => {
    if (!orderId) return undefined;

    const trackingOptions = { accessToken, orderAccessToken, phone: guestPhone };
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
      if (showInitialLoader) setLoading(true);
      try {
        await refreshTracking();
      } catch {
        if (showInitialLoader) {
          setOrder(null);
          setTracking(null);
        }
      } finally {
        if (showInitialLoader) setLoading(false);
      }
    };

    const handleVisibilityRefresh = () => {
      if (document.visibilityState === 'visible') fetchOrder();
    };
    const handleFocusRefresh = () => fetchOrder();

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
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` }, () => refreshTracking())
        .subscribe();
      assignmentsChannel = supabase
        .channel(`order-assignment-${orderId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rider_assignments', filter: `order_id=eq.${orderId}` }, () => refreshTracking())
        .subscribe();
      presenceChannel = supabase
        .channel(`order-presence-${orderId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rider_presence', filter: `current_order_id=eq.${orderId}` }, () => refreshTracking())
        .subscribe();
    } catch { /* Real-time is optional */ }

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
      if (ordersChannel) supabase.removeChannel(ordersChannel);
      if (assignmentsChannel) supabase.removeChannel(assignmentsChannel);
      if (presenceChannel) supabase.removeChannel(presenceChannel);
    };
  }, [orderId, accessToken, guestPhone]);

  useEffect(() => {
    if (!orderId || !paymentReference || !order || order.status !== 'pending_payment') {
      return;
    }

    const recoveryKey = `${orderId}:${paymentReference}`;
    if (paymentRecoveryAttemptedRef.current === recoveryKey) {
      return;
    }

    paymentRecoveryAttemptedRef.current = recoveryKey;
    setPaymentMessage('Confirming your payment...');

    (async () => {
      try {
        const response = await fetch(`/api/paystack/verify?reference=${encodeURIComponent(paymentReference)}`, {
          cache: 'no-store',
        });
        const data = await response.json();

        if (!response.ok || !data.success) {
          setPaymentMessage('');
          return;
        }

        const updatedOrder = await confirmOrderPayment(orderId, paymentReference, data.amount, {
          accessToken,
          orderAccessToken,
          phone: guestPhone,
        });

        setOrder(updatedOrder);
        setTracking((current) => (current ? { ...current, order: updatedOrder } : current));
        setPaymentMessage('');
        showToast('Payment confirmed', 'success');
      } catch {
        setPaymentMessage('Payment received. Confirming now. This page will update automatically.');
      }
    })();
  }, [orderId, paymentReference, order, accessToken, orderAccessToken, guestPhone, showToast]);

  /* ── ratings hydration ── */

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
  }, [order?.id, order?.food_feedback_note, order?.food_feedback_reasons, order?.food_rating, order?.rider_feedback_note, order?.rider_feedback_reasons, order?.rider_rating, ratingsDirty]);

  useEffect(() => () => {
    if (ratingsSaveTimeoutRef.current) window.clearTimeout(ratingsSaveTimeoutRef.current);
  }, []);

  /* ── payment retry ── */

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
        metadata: { orderId: order.id, customerName: order.customer_name, address: order.delivery_address },
        onSuccess: async (transaction) => {
          try {
            const response = await fetch(`/api/paystack/verify?reference=${transaction.reference}`, { cache: 'no-store' });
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
        onCancel: () => { setPaymentMessage('Payment cancelled. You can try again anytime.'); setIsRetrying(false); },
        onError: (error) => { setPaymentMessage(error?.message || 'Payment failed. Please try again.'); setIsRetrying(false); },
      });
    } catch (error) {
      setPaymentMessage(error.message || 'Something went wrong.');
      setIsRetrying(false);
    }
  };

  /* ── ratings save logic ── */

  const progress = getCustomerOrderProgress(order, tracking?.assignment);
  const isPaid = progress.state !== 'pending_payment';
  const shouldShowTracking = !progress.isPickupOrder && progress.state !== 'pending_payment';
  const canRateOrder = progress.state === 'picked_up' || progress.state === 'delivered';
  const canRateRider = canRateOrder && !progress.isPickupOrder && !!tracking?.assignment;
  const shouldShowDeliveryProof = !progress.isPickupOrder
    && progress.state !== 'pending_payment'
    && (progress.state !== 'delivered' || Boolean(order?.delivery_proof_verified_at));
  const isDeliveryVerified = Boolean(order?.delivery_proof_verified_at);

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
    if (ratingsSaveTimeoutRef.current) { window.clearTimeout(ratingsSaveTimeoutRef.current); ratingsSaveTimeoutRef.current = null; }
    if (ratingsSaveInFlightRef.current || !order?.id) return;
    const nextRatings = queuedRatingsRef.current;
    if (!nextRatings) return;
    const payload = buildRatingsPayload(nextRatings);
    if (!Object.keys(payload).length) { queuedRatingsRef.current = null; setRatingsDirty(false); return; }
    queuedRatingsRef.current = null;
    ratingsSaveInFlightRef.current = true;
    try {
      const updatedOrder = await submitOrderRatings(order.id, payload, { accessToken, orderAccessToken, phone: guestPhone });
      if (updatedOrder) {
        setOrder(updatedOrder);
        setTracking((current) => current ? { ...current, order: updatedOrder } : current);
      }
      if (!queuedRatingsRef.current) setRatingsDirty(false);
    } catch (error) {
      queuedRatingsRef.current = null;
      setRatings(buildRatingsStateFromOrder(order));
      setRatingsDirty(false);
      showToast(error.message || 'Could not save your feedback right now.', 'error');
    } finally {
      ratingsSaveInFlightRef.current = false;
      if (queuedRatingsRef.current) flushQueuedRatings();
    }
  };

  const queueRatingsSave = (nextRatings, delayMs = 120) => {
    queuedRatingsRef.current = nextRatings;
    setRatings(nextRatings);
    setRatingsDirty(true);
    if (ratingsSaveTimeoutRef.current) window.clearTimeout(ratingsSaveTimeoutRef.current);
    ratingsSaveTimeoutRef.current = window.setTimeout(() => { ratingsSaveTimeoutRef.current = null; flushQueuedRatings(); }, delayMs);
  };

  const handleRatingChange = (field, value) => {
    if (!order) return;
    if (!ratingsDirty && ratings[field]?.rating === value) return;
    const currentFeedback = ratings[field] || createEmptyRatingFeedback();
    queueRatingsSave({
      ...ratings,
      [field]: {
        rating: value,
        reasons: value <= LOW_RATING_THRESHOLD ? currentFeedback.reasons : [],
        note: value <= LOW_RATING_THRESHOLD ? currentFeedback.note : '',
      },
    });
  };

  const handleFeedbackReasonToggle = (field, reason) => {
    if (!order) return;
    const currentFeedback = ratings[field] || createEmptyRatingFeedback();
    const nextReasons = currentFeedback.reasons.includes(reason)
      ? currentFeedback.reasons.filter((item) => item !== reason)
      : [...currentFeedback.reasons, reason];
    queueRatingsSave({ ...ratings, [field]: { ...currentFeedback, reasons: nextReasons } });
  };

  const handleFeedbackNoteChange = (field, note) => {
    if (!order) return;
    const currentFeedback = ratings[field] || createEmptyRatingFeedback();
    queueRatingsSave({ ...ratings, [field]: { ...currentFeedback, note } }, 500);
  };

  /* ── share handler ── */

  const handleShare = async () => {
    const shareData = {
      title: 'Order Tracking',
      text: `Track my order from Komis Kenkey! Order #${order?.id?.slice(-6) || ''}`,
      url: window.location.href,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(window.location.href);
        showToast('Link copied!', 'success');
      }
    } catch { /* user cancelled share */ }
  };

  /* ── derived data ── */

  const customerName = order?.customer_name?.split(' ')[0] || 'there';
  const customerCoords = order ? parseNotesCoords(order.notes) : null;
  const latestEvent = order ? getLatestEvent(order, tracking, progress) : null;
  const showMap = shouldShowTracking && (customerCoords || tracking?.liveLocation);

  /* ── render ── */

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
    <div className="max-w-lg mx-auto">
      {/* ── Header bar ── */}
      <div className="sticky top-0 z-20 bg-white border-b border-ink-100 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <Link href="/track" className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-surface-100 transition-colors">
            <svg className="w-5 h-5 text-ink-900" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={handleShare}
              className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-surface-100 transition-colors"
            >
              <svg className="w-5 h-5 text-ink-700" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      <div className="px-4 sm:px-6 py-5">
        {/* ── Greeting + status message ── */}
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex-1">
            <h1 className="text-2xl font-bold text-ink-900 tracking-tight">Hi {customerName},</h1>
            <p className="text-base text-ink-600 mt-1 leading-relaxed">
              {getStatusMessage(progress, tracking)}
            </p>
          </div>
          {/* Food icon */}
          <div className="w-16 h-16 rounded-2xl bg-brand-50 flex items-center justify-center flex-shrink-0">
            <svg className="w-9 h-9 text-brand-500" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8.1 13.34l2.83-2.83L3.91 3.5a4.008 4.008 0 000 5.66l4.19 4.18zm6.78-1.81c1.53.71 3.68.21 5.27-1.38 1.91-1.91 2.28-4.65.81-6.12-1.46-1.46-4.2-1.1-6.12.81-1.59 1.59-2.09 3.74-1.38 5.27L3.7 19.87l1.41 1.41L12 14.41l6.88 6.88 1.41-1.41L13.41 13l1.47-1.47z"/>
            </svg>
          </div>
        </div>

        {/* ── Progress bar ── */}
        {isPaid && (
          <div className="mb-5">
            <ProgressBar steps={progress.steps} />
          </div>
        )}

        {/* ── Latest event ── */}
        {latestEvent && isPaid && (
          <div className="flex items-start gap-2 mb-5 px-1">
            <div className="w-1.5 h-1.5 rounded-full bg-brand-500 mt-2 flex-shrink-0" />
            <p className="text-sm text-ink-600">
              <span className="font-semibold text-ink-900">{latestEvent.time}</span>
              {' \u2013 '}
              {latestEvent.text}
            </p>
          </div>
        )}

        {/* ── Payment alert ── */}
        {paymentMessage && (
          <div className="alert-warning mb-4">{paymentMessage}</div>
        )}

        {/* ── Payment pending CTA ── */}
        {progress.state === 'pending_payment' && (
          <div className="card p-5 mb-4">
            <h3 className="font-semibold text-ink-900 text-base mb-2">Complete your order</h3>
            <p className="text-sm text-ink-500 leading-relaxed mb-4">
              Your items are saved. Complete payment to start preparation.
            </p>
            {accessToken ? (
              <button onClick={handleRetryPayment} disabled={isRetrying} className="btn-green w-full flex items-center justify-center gap-2">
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
              <Link href="/auth/login" className="btn-green w-full text-center block">Sign in to pay</Link>
            )}
          </div>
        )}

        {/* ── Rider card ── */}
        {shouldShowTracking && tracking?.assignment && (
          <RiderCard tracking={tracking} />
        )}

        {/* ── Map ── */}
        {showMap && (
          <div className="mb-4">
            <OrderTrackingMap
              restaurantLocation={RESTAURANT_LOCATION}
              customerLocation={customerCoords}
              riderLocation={tracking?.liveLocation}
              className="h-[300px] rounded-2xl shadow-card border border-ink-100"
            />
          </div>
        )}

        {/* ── Live location link if no map coords but have rider location ── */}
        {shouldShowTracking && !showMap && tracking?.liveLocation && (
          <div className="card p-4 mb-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-ink-900">Live rider tracking</p>
                <p className="text-xs text-ink-500 mt-0.5">Last update: {formatTimeAgo(tracking.liveLocation.updatedAt)}</p>
              </div>
              <a
                href={buildLocationLink(tracking.liveLocation)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-green !px-4 !py-2.5 !text-sm"
              >
                Open map
              </a>
            </div>
          </div>
        )}

        {/* ── Delivery PIN ── */}
        {shouldShowDeliveryProof && (
          isDeliveryVerified
            ? <DeliveryPinVerified code={order.delivery_proof_code} />
            : <DeliveryPinDisplay code={order.delivery_proof_code} />
        )}

        {/* ── Delivery address ── */}
        {order.delivery_address && (
          <div className="py-4 border-t border-ink-100">
            <p className="text-xs text-ink-500 uppercase tracking-wider font-medium mb-1.5">Address</p>
            <p className="text-sm text-ink-900 leading-snug">{order.delivery_address}</p>
          </div>
        )}

        {/* ── Order summary ── */}
        <div className="py-4 border-t border-ink-100">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-ink-500 uppercase tracking-wider font-medium">Order summary</p>
            <p className="text-xs text-ink-500 font-medium">#{order.id.slice(-6)}</p>
          </div>
          {order.items?.map((item, index) => (
            <div key={`${item.name}-${index}`} className="flex justify-between text-sm py-1.5">
              <span className="text-ink-600">{item.quantity}x {item.name}</span>
              <span className="text-ink-900 font-medium tabular-nums">{formatPrice(item.price * item.quantity)}</span>
            </div>
          ))}
          <div className="flex justify-between text-base font-bold text-ink-900 pt-3 mt-2 border-t border-ink-100">
            <span>Total</span>
            <span className="tabular-nums">{formatPrice(order.total)}</span>
          </div>
        </div>

        {/* ── Vertical progress steps (expandable detail) ── */}
        {isPaid && (
          <div className="py-4 border-t border-ink-100">
            <p className="text-xs text-ink-500 uppercase tracking-wider font-medium mb-4">Order progress</p>
            <div className="space-y-0">
              {progress.steps.map(({ label, done, active }, index) => {
                const isLast = index === progress.steps.length - 1;
                return (
                  <div key={label} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
                        done ? 'bg-brand-500' : 'bg-surface-200'
                      } ${active ? 'ring-3 ring-brand-100' : ''}`}>
                        {done && !active ? (
                          <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                          </svg>
                        ) : (
                          <span className={`text-2xs font-bold ${done ? 'text-white' : 'text-ink-400'}`}>{index + 1}</span>
                        )}
                      </div>
                      {!isLast && (
                        <div className={`w-0.5 flex-1 my-0.5 rounded-full ${done ? 'bg-brand-400' : 'bg-ink-100'}`} style={{ minHeight: '16px' }} />
                      )}
                    </div>
                    <div className={`pb-3 flex-1 ${isLast ? 'pb-0' : ''}`}>
                      <p className={`text-sm font-medium leading-6 ${done ? 'text-ink-900' : 'text-ink-400'} ${active ? 'text-brand-600 font-semibold' : ''}`}>
                        {label}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Ratings ── */}
        {canRateOrder && (
          <div className="py-4 border-t border-ink-100">
            <p className="text-xs text-ink-500 uppercase tracking-wider font-medium mb-4">Rate your order</p>
            <div className="space-y-3">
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

        {/* ── Footer actions ── */}
        <div className="space-y-2.5 pt-4 pb-6">
          <Link href="/menu" className="btn-green w-full text-center block">Order again</Link>
          <Link href="/track" className="btn-outline w-full text-center block">My orders</Link>
        </div>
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
