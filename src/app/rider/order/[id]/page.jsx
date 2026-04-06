'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { formatPrice } from '../../../../lib/menu-data';
import { buildRiderAuthHeaders, clearRiderSession, getStoredRiderSession } from '../../../../lib/rider-client-session';

function readNoteSegment(notes = '', label) {
  const segment = notes.split('|').map((p) => p.trim()).find((p) => p.startsWith(`${label}:`));
  return segment ? segment.replace(`${label}:`, '').trim() : '';
}

function navigateTo(address) {
  const encoded = encodeURIComponent(address);
  window.open(`https://www.google.com/maps/search/?api=1&query=${encoded}`, '_blank');
}

const ACTION_CONFIG = {
  available: {
    label: 'Accept Order',
    sublabel: 'Claim this delivery',
    color: 'bg-brand-500 hover:bg-brand-600 shadow-btn-green',
    action: 'claim',
  },
  accepted: {
    label: 'Picked Up from Restaurant',
    sublabel: 'Confirm you have the order',
    color: 'bg-amber-500 hover:bg-amber-600',
    action: 'pickup',
  },
  picked_up: {
    label: 'Mark as Delivered',
    sublabel: 'Confirm delivery to customer',
    color: 'bg-blue-500 hover:bg-blue-600',
    action: 'deliver',
  },
  delivered: null,
};

export default function RiderOrderPage() {
  const router = useRouter();
  const { id } = useParams();
  const [rider, setRider] = useState(null);
  const [riderAccessToken, setRiderAccessToken] = useState('');
  const [order, setOrder] = useState(null);
  const [assignment, setAssignment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [deliveryCode, setDeliveryCode] = useState('');
  const [error, setError] = useState('');

  const fetchOrder = useCallback(async (accessToken) => {
    if (!accessToken) {
      clearRiderSession();
      router.replace('/rider');
      return;
    }

    try {
      const res = await fetch(`/api/rider/orders/${id}`, {
        headers: buildRiderAuthHeaders(accessToken),
        cache: 'no-store',
      });

      if (res.status === 401) {
        clearRiderSession();
        router.replace('/rider');
        return;
      }

      if (!res.ok) {
        router.replace('/rider/dashboard');
        return;
      }

      const data = await res.json();
      setOrder(data.order);
      setAssignment(data.assignment);
    } catch {
      // Ignore transient fetch failures.
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    const session = getStoredRiderSession();
    if (!session?.rider || !session.accessToken) {
      clearRiderSession();
      router.replace('/rider');
      return;
    }

    setRider(session.rider);
    setRiderAccessToken(session.accessToken);
    fetchOrder(session.accessToken);
  }, [router, fetchOrder]);

  const handleAction = async (action) => {
    if (!rider) return;
    const sanitizedDeliveryCode = deliveryCode.replace(/\D/g, '').slice(0, 4);

    if (action === 'deliver' && sanitizedDeliveryCode.length !== 4) {
      setError('Enter the 4-digit code from the customer before marking this order delivered.');
      return;
    }

    setActing(true);
    setError('');

    try {
      const res = await fetch(`/api/rider/orders/${id}`, {
        method: 'PATCH',
        headers: buildRiderAuthHeaders(riderAccessToken, true),
        body: JSON.stringify({ action, deliveryCode: sanitizedDeliveryCode }),
      });
      const data = await res.json();

      if (res.status === 401) {
        clearRiderSession();
        router.replace('/rider');
        return;
      }

      if (!res.ok) {
        setError(data.message || 'Something went wrong');
        return;
      }

      if (action === 'deliver') {
        router.push('/rider/dashboard');
        return;
      }

      await fetchOrder(riderAccessToken);
    } catch {
      setError('Could not update. Try again.');
    } finally {
      setActing(false);
    }
  };

  if (!rider || loading) {
    return (
      <div className="min-h-screen bg-[#f5f5f5] flex items-center justify-center">
        <div className="w-7 h-7 border-[3px] border-brand-200 border-t-brand-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (!order) return null;

  // Determine current status from rider's perspective
  let deliveryStatus = 'available';
  if (assignment) {
    if (assignment.rider_id !== rider.id) {
      deliveryStatus = 'taken';
    } else {
      deliveryStatus = assignment.status; // accepted | picked_up | delivered
    }
  }

  const actionConfig = ACTION_CONFIG[deliveryStatus];
  const zone = readNoteSegment(order.notes, 'Zone');
  const schedule = readNoteSegment(order.notes, 'Schedule');
  const items = order.items || [];
  const requiresDeliveryCode = deliveryStatus === 'picked_up' && order.order_type !== 'in-person';

  const statusLabels = {
    available: { text: 'Awaiting Rider', bg: 'bg-brand-50 text-brand-700' },
    accepted: { text: 'Accepted — not picked up yet', bg: 'bg-amber-50 text-amber-700' },
    picked_up: { text: 'En route to customer', bg: 'bg-blue-50 text-blue-700' },
    delivered: { text: 'Delivered', bg: 'bg-green-50 text-green-700' },
    taken: { text: 'Claimed by another rider', bg: 'bg-surface-100 text-ink-500' },
  };
  const statusInfo = statusLabels[deliveryStatus] || statusLabels.available;

  return (
    <div className="min-h-screen bg-[#f5f5f5]">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#0f1117] text-white px-4 py-3 flex items-center gap-3 shadow-lg">
        <Link href="/rider/dashboard" className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition-colors">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
        </Link>
        <div className="flex-1 min-w-0">
          <p className="text-xs text-white/50">Order #{order.id.slice(-6)}</p>
          <p className="text-sm font-bold truncate">{order.customer_name || 'Customer'}</p>
        </div>
        <span className={`text-xs font-semibold px-3 py-1.5 rounded-full ${statusInfo.bg}`}>
          {statusInfo.text}
        </span>
      </header>

      <div className="max-w-lg mx-auto px-4 py-4 space-y-3 pb-36">
        {/* Customer */}
        <div className="rounded-2xl bg-white border border-ink-200/60 p-4 shadow-card">
          <p className="text-2xs font-bold uppercase tracking-wider text-ink-400 mb-2.5">Customer</p>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center shrink-0">
              <span className="text-white text-base font-bold">
                {(order.customer_name || 'C')[0].toUpperCase()}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-base font-bold text-ink-900">{order.customer_name || '—'}</p>
              {order.customer_phone && (
                <a
                  href={`tel:${order.customer_phone}`}
                  className="text-sm text-brand-600 font-semibold hover:text-brand-700 flex items-center gap-1 mt-0.5"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                  </svg>
                  {order.customer_phone}
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Delivery address */}
        <div className="rounded-2xl bg-white border border-ink-200/60 p-4 shadow-card">
          <p className="text-2xs font-bold uppercase tracking-wider text-ink-400 mb-2.5">Delivery address</p>
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-50 flex items-center justify-center shrink-0 mt-0.5">
              <svg className="w-4.5 h-4.5 text-brand-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-ink-900 leading-snug">
                {order.delivery_address || 'Address not provided'}
              </p>
              {zone && <p className="text-xs text-ink-500 mt-0.5">{zone}</p>}
            </div>
          </div>
          {order.delivery_address && (
            <button
              type="button"
              onClick={() => navigateTo(order.delivery_address)}
              className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#4285F4] text-white text-sm font-semibold hover:bg-blue-600 active:scale-[0.98] transition-all"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
              </svg>
              Navigate with Google Maps
            </button>
          )}
        </div>

        {/* Order details */}
        <div className="rounded-2xl bg-white border border-ink-200/60 p-4 shadow-card">
          <p className="text-2xs font-bold uppercase tracking-wider text-ink-400 mb-3">Order details</p>
          <div className="space-y-2">
            {items.map((item, i) => (
              <div key={i} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-5 h-5 rounded-md bg-ink-100 text-ink-600 text-xs font-bold flex items-center justify-center shrink-0">
                    {item.quantity}
                  </span>
                  <span className="text-sm font-medium text-ink-900 truncate">{item.name}</span>
                </div>
                <span className="text-sm font-semibold text-ink-700 shrink-0">{formatPrice(item.price * item.quantity)}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 pt-3 border-t border-ink-100 flex items-center justify-between">
            <span className="text-sm font-bold text-ink-900">Total</span>
            <span className="text-lg font-bold text-ink-900">{formatPrice(order.total)}</span>
          </div>
          {schedule && schedule !== 'ASAP' && (
            <div className="mt-2 pt-2 border-t border-ink-100 flex items-center gap-2 text-xs text-amber-700 font-semibold">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Scheduled: {schedule}
            </div>
          )}
        </div>

        {/* Timeline */}
        <div className="rounded-2xl bg-white border border-ink-200/60 p-4 shadow-card">
          <p className="text-2xs font-bold uppercase tracking-wider text-ink-400 mb-3">Timeline</p>
          <div className="space-y-2.5">
            {[
              { label: 'Order placed', time: order.timestamp, done: true },
              { label: 'Accepted by rider', time: assignment?.assigned_at, done: !!assignment },
              { label: 'Picked up from restaurant', time: assignment?.picked_up_at, done: !!assignment?.picked_up_at },
              { label: 'Delivered', time: assignment?.delivered_at, done: !!assignment?.delivered_at },
            ].map(({ label, time, done }) => (
              <div key={label} className="flex items-center gap-3">
                <div className={`w-4 h-4 rounded-full shrink-0 flex items-center justify-center ${done ? 'bg-brand-500' : 'bg-ink-200'}`}>
                  {done && (
                    <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                  )}
                </div>
                <div className="flex-1 flex items-center justify-between">
                  <span className={`text-xs font-medium ${done ? 'text-ink-900' : 'text-ink-400'}`}>{label}</span>
                  {time && (
                    <span className="text-2xs text-ink-400">
                      {new Date(time).toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sticky action button */}
      {actionConfig && deliveryStatus !== 'taken' && (
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/95 backdrop-blur-md border-t border-ink-200/60 shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
          <div className="max-w-lg mx-auto">
            {error && (
              <p className="text-sm text-red-600 font-medium text-center mb-2">{error}</p>
            )}
            {requiresDeliveryCode && (
              <div className="mb-3 rounded-2xl border border-blue-200 bg-blue-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-700">Delivery code required</p>
                <p className="mt-1 text-sm text-blue-900">Ask the customer for their 4-digit code before you complete this drop-off.</p>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="Enter 4-digit code"
                  value={deliveryCode}
                  onChange={(event) => {
                    setDeliveryCode(event.target.value.replace(/\D/g, '').slice(0, 4));
                    if (error) {
                      setError('');
                    }
                  }}
                  className="mt-3 w-full rounded-2xl border border-blue-200 bg-white px-4 py-3 text-center text-lg font-bold tracking-[0.4em] text-ink-900 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            )}
            <button
              type="button"
              disabled={acting || (requiresDeliveryCode && deliveryCode.length !== 4)}
              onClick={() => handleAction(actionConfig.action)}
              className={`w-full py-4 rounded-2xl text-white font-bold text-base transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${actionConfig.color}`}
            >
              {acting ? 'Please wait...' : actionConfig.label}
            </button>
            <p className="text-xs text-ink-500 text-center mt-2">{actionConfig.sublabel}</p>
          </div>
        </div>
      )}
    </div>
  );
}
