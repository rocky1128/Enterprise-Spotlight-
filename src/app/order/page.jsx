'use client';

import { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getOrderById, confirmOrderPayment } from '../../lib/orders';
import { formatPrice } from '../../lib/menu-data';
import { normalizeOrder } from '../../lib/order-status';
import { initiatePayment, generateReference } from '../../lib/paystack';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useRoutePrefetch } from '../../hooks/useRoutePrefetch';

const STATUS_MAP = {
  pending_payment: { label: 'Awaiting Payment', color: 'badge-neutral', step: -1 },
  paid: { label: 'Preparing', color: 'badge-warning', step: 1 },
  ready: { label: 'Ready', color: 'badge-success', step: 2 },
  dispatched: { label: 'Out for delivery', color: 'badge-warning', step: 3 },
  picked_up: { label: 'Picked up', color: 'badge-success', step: 3 },
  delivered: { label: 'Delivered', color: 'badge-success', step: 3 },
};

const STEPS = ['Confirmed', 'Preparing', 'Ready', 'Complete'];

function readNoteSegment(notes = '', label) {
  const segment = notes.split('|').map((part) => part.trim()).find((part) => part.startsWith(`${label}:`));
  return segment ? segment.replace(`${label}:`, '').trim() : '';
}

function StatusSplash({ order }) {
  if (order.status === 'pending_payment') {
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

  if (order.status === 'ready') {
    return (
      <div className="bg-brand-50 rounded-2xl p-6 text-center mb-5 ring-2 ring-brand-300/40">
        <div className="w-14 h-14 bg-gradient-to-br from-brand-400 to-brand-600 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-btn-green">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Your order is ready!</h1>
        <p className="text-base text-ink-500 mt-1.5">
          {order.order_type === 'in-person' ? 'Come pick it up at the counter.' : 'It will be delivered shortly.'}
        </p>
      </div>
    );
  }

  if (order.status === 'picked_up' || order.status === 'delivered') {
    return (
      <div className="bg-brand-50 rounded-2xl p-6 text-center mb-5">
        <div className="w-14 h-14 bg-gradient-to-br from-brand-400 to-brand-600 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Order complete</h1>
        <p className="text-base text-ink-500 mt-1.5">Thank you for ordering with Komis Kenkey.</p>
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

function OrderContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('id');
  const guestPhone = searchParams.get('phone') || '';
  const { user, accessToken } = useAuth();
  const { showToast } = useToast();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRetrying, setIsRetrying] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState('');

  useRoutePrefetch(['/menu', '/track', '/cart']);

  useEffect(() => {
    if (!orderId) return undefined;

    const fetchOrder = async (showInitialLoader = false) => {
      if (showInitialLoader) {
        setLoading(true);
      }

      try {
        const data = await getOrderById(orderId, { accessToken, phone: guestPhone });
        setOrder(data);
      } catch {
        if (showInitialLoader) {
          setOrder(null);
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

    fetchOrder(true);
    const interval = setInterval(fetchOrder, 5000);
    window.addEventListener('focus', fetchOrder);
    document.addEventListener('visibilitychange', handleVisibilityRefresh);

    // Subscribe to real-time updates from Supabase for near-instant status sync
    let realtimeChannel = null;
    try {
      realtimeChannel = supabase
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
    } catch {
      // Real-time is optional — polling is the primary mechanism
    }

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', fetchOrder);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
      if (realtimeChannel) {
        supabase.removeChannel(realtimeChannel);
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

  const status = STATUS_MAP[order.status] || STATUS_MAP.pending_payment;
  const isPaid = order.status !== 'pending_payment';
  const scheduleLabel = readNoteSegment(order.notes, 'Schedule');
  const zoneLabel = readNoteSegment(order.notes, 'Zone');

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-6">
      <StatusSplash order={order} />

      {paymentMessage && (
        <div className="alert-warning mb-3">{paymentMessage}</div>
      )}

      {/* Order header */}
      <div className="card p-4 mb-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-2xs text-ink-500 uppercase tracking-wider font-semibold">Order #{order.id}</p>
            <span className={`inline-block mt-1.5 ${status.color}`}>
              {status.label}
            </span>
          </div>
          <span className="text-xl font-bold text-ink-900 tabular-nums">{formatPrice(order.total)}</span>
        </div>
      </div>

      {/* Fulfilment */}
      <div className="card p-4 mb-3">
        <h3 className="font-semibold text-ink-900 text-sm mb-2.5">Fulfilment details</h3>
        <div className="space-y-1.5 text-base text-ink-500">
          <p>{order.order_type === 'in-person' ? 'Pickup order' : 'Delivery order'}</p>
          {scheduleLabel && <p>{scheduleLabel}</p>}
          {zoneLabel && <p>{zoneLabel}</p>}
          {order.delivery_address && <p className="text-ink-700 font-medium">{order.delivery_address}</p>}
        </div>
      </div>

      {/* Retry payment */}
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

      {/* Progress timeline */}
      {isPaid && (
        <div className="card p-5 mb-3">
          <div className="flex items-center justify-between">
            {STEPS.map((label, index) => {
              const done = index <= status.step;
              const active = index === status.step;

              return (
                <div key={label} className="flex-1 flex flex-col items-center relative">
                  {index > 0 && (
                    <div className={`absolute top-[14px] right-1/2 w-full h-[2px] -translate-y-1/2 rounded-full ${
                      index <= status.step ? 'bg-brand-500' : 'bg-ink-100'
                    }`} />
                  )}
                  <div className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                    done ? 'bg-brand-500 text-white' : 'bg-surface-100 text-ink-400'
                  } ${active ? 'ring-4 ring-brand-200' : ''}`}>
                    {done && index < status.step ? (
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
