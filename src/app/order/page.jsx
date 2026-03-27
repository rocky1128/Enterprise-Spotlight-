'use client';

import { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getOrderById, confirmOrderPayment } from '../../lib/orders';
import { formatPrice } from '../../lib/menu-data';
import { initiatePayment, generateReference } from '../../lib/paystack';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const STATUS_MAP = {
  pending_payment: { label: 'Awaiting Payment', color: 'bg-gray-100 text-gray-600', step: -1 },
  paid: { label: 'Preparing', color: 'bg-orange-50 text-orange-600', step: 1 },
  ready: { label: 'Ready', color: 'bg-[#E8F9ED] text-[#34C759]', step: 2 },
  picked_up: { label: 'Picked up', color: 'bg-green-50 text-green-600', step: 3 },
  delivered: { label: 'Delivered', color: 'bg-green-50 text-green-600', step: 3 },
};

const STEPS = ['Confirmed', 'Preparing', 'Ready', 'Complete'];

function readNoteSegment(notes = '', label) {
  const segment = notes.split('|').map((part) => part.trim()).find((part) => part.startsWith(`${label}:`));
  return segment ? segment.replace(`${label}:`, '').trim() : '';
}

function StatusSplash({ order }) {
  if (order.status === 'pending_payment') {
    return (
      <div className="bg-gray-50 rounded-2xl p-6 text-center mb-5 border border-gray-200">
        <div className="w-14 h-14 bg-white rounded-full flex items-center justify-center mx-auto mb-3 shadow-sm">
          <svg className="w-7 h-7 text-[#FF9500]" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h1 className="text-lg font-bold text-[#1A1A2E]">Payment still pending</h1>
        <p className="text-sm text-[#8E8E93] mt-1">Complete payment to send this order to the kitchen.</p>
      </div>
    );
  }

  if (order.status === 'ready') {
    return (
      <div className="bg-[#E8F9ED] rounded-2xl p-6 text-center mb-5 ring-2 ring-[#34C759]/30">
        <div className="w-14 h-14 bg-[#34C759] rounded-full flex items-center justify-center mx-auto mb-3">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>
        <h1 className="text-lg font-bold text-[#1A1A2E]">Your order is ready!</h1>
        <p className="text-sm text-[#8E8E93] mt-1">
          {order.order_type === 'in-person' ? 'Come pick it up.' : 'It will be delivered shortly.'}
        </p>
      </div>
    );
  }

  if (order.status === 'picked_up' || order.status === 'delivered') {
    return (
      <div className="bg-[#E8F9ED] rounded-2xl p-6 text-center mb-5">
        <div className="w-14 h-14 bg-[#34C759] rounded-full flex items-center justify-center mx-auto mb-3">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>
        <h1 className="text-lg font-bold text-[#1A1A2E]">Order complete</h1>
        <p className="text-sm text-[#8E8E93] mt-1">Thank you for your order.</p>
      </div>
    );
  }

  return (
    <div className="bg-orange-50 rounded-2xl p-6 text-center mb-5">
      <div className="w-14 h-14 bg-orange-500 rounded-full flex items-center justify-center mx-auto mb-3">
        <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v3.75m6.364 1.886l-2.652 2.652M21 12h-3.75m-1.886 6.364l-2.652-2.652M12 17.25V21m-6.364-1.886l2.652-2.652M3 12h3.75m1.886-6.364l2.652 2.652" />
        </svg>
      </div>
      <h1 className="text-lg font-bold text-[#1A1A2E]">Preparing your order</h1>
      <p className="text-sm text-[#8E8E93] mt-1">Payment confirmed - your food is being made.</p>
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

  useEffect(() => {
    if (!orderId) return undefined;

    const fetchOrder = async () => {
      try {
        const data = await getOrderById(orderId, {
          accessToken,
          phone: guestPhone,
        });
        setOrder(data);
      } catch {
        setOrder(null);
      } finally {
        setLoading(false);
      }
    };

    fetchOrder();
    const interval = setInterval(fetchOrder, 10000);
    return () => clearInterval(interval);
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
            const response = await fetch(`/api/paystack/verify?reference=${transaction.reference}`);
            const data = await response.json();

            if (data.success) {
              const updatedOrder = await confirmOrderPayment(order.id, transaction.reference, data.amount, accessToken);
              setOrder(updatedOrder);
              showToast('Payment confirmed', 'success');
              setPaymentMessage('');
            } else {
              setPaymentMessage('Payment submitted. We are still confirming it and this page will update automatically.');
            }
          } catch {
            setPaymentMessage('Payment submitted. We are still confirming it and this page will update automatically.');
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
      setPaymentMessage(error.message || 'Something went wrong while starting payment.');
      setIsRetrying(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-[#34C759] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <h2 className="text-lg font-bold text-[#1A1A2E]">Order not found</h2>
        <Link href="/" className="btn-green mt-5">Back to menu</Link>
      </div>
    );
  }

  const status = STATUS_MAP[order.status] || STATUS_MAP.pending_payment;
  const isPaid = order.status !== 'pending_payment';
  const scheduleLabel = readNoteSegment(order.notes, 'Schedule');
  const zoneLabel = readNoteSegment(order.notes, 'Zone');

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      <StatusSplash order={order} />

      {paymentMessage && (
        <div className="px-4 py-3 bg-orange-50 border border-orange-100 rounded-xl text-sm text-[#1A1A2E] font-medium mb-3">
          {paymentMessage}
        </div>
      )}

      <div className="card p-4 mb-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] text-[#8E8E93] uppercase tracking-wide font-semibold">Order #{order.id}</p>
            <span className={`inline-block mt-1 px-2.5 py-1 rounded-full text-xs font-semibold ${status.color}`}>
              {status.label}
            </span>
          </div>
          <span className="text-lg font-bold text-[#1A1A2E]">{formatPrice(order.total)}</span>
        </div>
      </div>

      <div className="card p-4 mb-3">
        <h3 className="font-semibold text-[#1A1A2E] text-sm mb-2">Fulfilment details</h3>
        <div className="space-y-1.5 text-sm text-[#8E8E93]">
          <p>{order.order_type === 'in-person' ? 'Pickup order' : 'Delivery order'}</p>
          {scheduleLabel && <p>{scheduleLabel}</p>}
          {zoneLabel && <p>{zoneLabel}</p>}
          {order.delivery_address && <p>{order.delivery_address}</p>}
        </div>
      </div>

      {order.status === 'pending_payment' && (
        <div className="card p-4 mb-3">
          <h3 className="font-semibold text-[#1A1A2E] text-sm mb-2">Complete your order</h3>
          <p className="text-sm text-[#8E8E93] leading-relaxed mb-4">
            Your items are saved. Once payment goes through, the kitchen will start preparing this order.
          </p>
          {accessToken ? (
            <button
              onClick={handleRetryPayment}
              disabled={isRetrying}
              className="btn-green w-full flex items-center justify-center gap-2"
            >
              {isRetrying ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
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
        <div className="card p-4 mb-3">
          <div className="flex items-center justify-between">
            {STEPS.map((label, index) => {
              const done = index <= status.step;
              const active = index === status.step;

              return (
                <div key={label} className="flex-1 flex flex-col items-center relative">
                  {index > 0 && (
                    <div className={`absolute top-4 right-1/2 w-full h-0.5 -translate-y-1/2 ${
                      index <= status.step ? 'bg-[#34C759]' : 'bg-[#EEEEEE]'
                    }`} />
                  )}
                  <div className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                    done ? 'bg-[#34C759] text-white' : 'bg-[#F5F5F5] text-[#8E8E93]'
                  } ${active ? 'ring-4 ring-[#34C759]/20' : ''}`}>
                    {done && index < status.step ? 'OK' : index + 1}
                  </div>
                  <span className={`text-[9px] mt-1.5 font-medium text-center ${done ? 'text-[#1A1A2E]' : 'text-[#8E8E93]'}`}>{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="card p-4 mb-3">
        <h3 className="font-semibold text-[#1A1A2E] text-sm mb-2">Items</h3>
        {order.items?.map((item, index) => (
          <div key={`${item.name}-${index}`} className="flex justify-between text-sm py-1">
            <span className="text-[#8E8E93]">{item.quantity}x {item.name}</span>
            <span className="text-[#1A1A2E] font-medium">{formatPrice(item.price * item.quantity)}</span>
          </div>
        ))}
      </div>

      <div className="space-y-2.5 mt-5">
        <Link href="/" className="btn-green w-full text-center block">Order again</Link>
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
          <div className="w-8 h-8 border-4 border-[#34C759] border-t-transparent rounded-full animate-spin" />
        </div>
      )}
    >
      <OrderContent />
    </Suspense>
  );
}
