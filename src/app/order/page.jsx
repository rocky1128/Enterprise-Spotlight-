'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { getOrderById } from '../../lib/orders';
import { formatPrice } from '../../lib/menu-data';
import Link from 'next/link';

const STATUS_MAP = {
  pending_payment: { label: 'Awaiting Payment', color: 'bg-gray-100 text-gray-600', step: -1 },
  paid: { label: 'Order Confirmed', color: 'bg-blue-50 text-blue-600', step: 0 },
  ready: { label: 'Ready', color: 'bg-amber-50 text-amber-600', step: 1 },
  picked_up: { label: 'Picked Up', color: 'bg-green-50 text-green-600', step: 2 },
  delivered: { label: 'Delivered', color: 'bg-green-50 text-green-600', step: 2 },
};

const STEPS = ['Confirmed', 'Preparing', 'Ready / On the way'];

function OrderContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('id');
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orderId) return;
    const fetch = async () => {
      const data = await getOrderById(orderId);
      setOrder(data);
      setLoading(false);
    };
    fetch();
    const interval = setInterval(fetch, 10000);
    return () => clearInterval(interval);
  }, [orderId]);

  if (loading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 border-4 border-[#34C759] border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!order) return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
      <h2 className="text-lg font-bold text-[#1A1A2E]">Order not found</h2>
      <Link href="/" className="btn-green mt-5">Back to menu</Link>
    </div>
  );

  const status = STATUS_MAP[order.status] || STATUS_MAP.pending_payment;
  const isPaid = order.status !== 'pending_payment';

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      {isPaid && (
        <div className="bg-[#E8F9ED] rounded-2xl p-6 text-center mb-5">
          <div className="w-14 h-14 bg-[#34C759] rounded-full flex items-center justify-center mx-auto mb-3">
            <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>
          <h1 className="text-lg font-bold text-[#1A1A2E]">Payment successful</h1>
          <p className="text-sm text-[#8E8E93] mt-1">Your order is being prepared</p>
        </div>
      )}

      {/* Status */}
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

      {/* Progress */}
      {isPaid && (
        <div className="card p-4 mb-3">
          <div className="flex items-center justify-between">
            {STEPS.map((label, i) => {
              const done = i <= status.step;
              const active = i === status.step;
              return (
                <div key={label} className="flex flex-col items-center flex-1">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                    done ? 'bg-[#34C759] text-white' : 'bg-[#F5F5F5] text-[#8E8E93]'
                  } ${active ? 'ring-4 ring-[#34C759]/20' : ''}`}>
                    {done && i < status.step ? '✓' : i + 1}
                  </div>
                  <span className={`text-[9px] mt-1 font-medium text-center ${done ? 'text-[#1A1A2E]' : 'text-[#8E8E93]'}`}>{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Items */}
      <div className="card p-4 mb-3">
        <h3 className="font-semibold text-[#1A1A2E] text-sm mb-2">Items</h3>
        {order.items?.map((item, i) => (
          <div key={i} className="flex justify-between text-sm py-1">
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
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-[#34C759] border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <OrderContent />
    </Suspense>
  );
}
