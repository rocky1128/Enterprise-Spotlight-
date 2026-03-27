'use client';

import { useState } from 'react';
import Link from 'next/link';
import { getOrderById, getMyOrders } from '../../lib/orders';
import { formatPrice } from '../../lib/menu-data';
import { useAuth } from '../../context/AuthContext';

const STATUS_MAP = {
  pending_payment: { label: 'Awaiting Payment', color: 'bg-gray-100 text-gray-600' },
  paid: { label: 'Preparing', color: 'bg-orange-50 text-orange-600' },
  ready: { label: 'Ready', color: 'bg-[#E8F9ED] text-[#34C759]' },
  picked_up: { label: 'Picked up', color: 'bg-green-50 text-green-600' },
  delivered: { label: 'Delivered', color: 'bg-green-50 text-green-600' },
};

export default function TrackPage() {
  const { isAuthenticated, accessToken } = useAuth();
  const [orders, setOrders] = useState([]);
  const [guestLookup, setGuestLookup] = useState({ orderId: '', phone: '' });
  const [guestOrderPhoneMap, setGuestOrderPhoneMap] = useState({});
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');

  const handleAutoLoad = async () => {
    if (!accessToken) return;

    setLoading(true);
    setError('');

    try {
      const result = await getMyOrders(accessToken);
      setOrders(result);
      setSearched(true);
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
      const order = await getOrderById(guestLookup.orderId.trim(), {
        phone: guestLookup.phone.replace(/\s/g, ''),
      });

      setOrders(order ? [order] : []);

      if (order) {
        setGuestOrderPhoneMap((current) => ({
          ...current,
          [order.id]: guestLookup.phone.replace(/\s/g, ''),
        }));
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not find that order.');
      setOrders([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      <h1 className="text-lg font-bold text-[#1A1A2E] mb-1">Order Tracking</h1>
      <p className="text-sm text-[#8E8E93] mb-5">A more secure flow: signed-in users can load their order history, while guests track with both order ID and phone number.</p>

      {isAuthenticated && (
        <div className="card p-4 mb-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-[#1A1A2E]">My recent orders</h2>
              <p className="text-xs text-[#8E8E93] mt-1">Load your authenticated order history instantly.</p>
            </div>
            <button onClick={handleAutoLoad} className="btn-green !px-4 !py-2.5 !text-xs">
              Load orders
            </button>
          </div>
        </div>
      )}

      <div className="card p-4 mb-5">
        <div className="mb-3">
          <h2 className="text-sm font-bold text-[#1A1A2E]">Track as a guest</h2>
          <p className="text-xs text-[#8E8E93] mt-1">Enter the exact order ID and phone number used at checkout.</p>
        </div>

        <form onSubmit={handleGuestSearch} className="space-y-3">
          <input
            type="text"
            value={guestLookup.orderId}
            onChange={(event) => setGuestLookup((current) => ({ ...current, orderId: event.target.value }))}
            placeholder="Order ID"
            className="input-field"
          />
          <input
            type="tel"
            value={guestLookup.phone}
            onChange={(event) => setGuestLookup((current) => ({ ...current, phone: event.target.value }))}
            placeholder="024 123 4567"
            className="input-field"
          />
          <button type="submit" disabled={loading} className="btn-outline w-full">
            {loading ? 'Checking...' : 'Track this order'}
          </button>
        </form>
      </div>

      {error && (
        <div className="px-4 py-3 bg-red-50 border border-red-100 rounded-xl text-sm text-[#FF3B30] font-medium mb-4">
          {error}
        </div>
      )}

      {loading && (
        <div className="flex justify-center py-10">
          <div className="w-8 h-8 border-4 border-[#34C759] border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && searched && orders.length === 0 && !error && (
        <div className="text-center py-12">
          <div className="w-14 h-14 bg-[#F5F5F5] rounded-full flex items-center justify-center mx-auto mb-3">
            <svg className="w-6 h-6 text-[#8E8E93]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
          </div>
          <p className="font-semibold text-[#1A1A2E]">No orders found</p>
          <p className="text-sm text-[#8E8E93] mt-1">Double-check the order ID and phone number you used at checkout.</p>
        </div>
      )}

      {orders.length > 0 && (
        <div className="space-y-2">
          {orders.map((order) => {
            const status = STATUS_MAP[order.status] || STATUS_MAP.pending_payment;
            const time = new Date(order.timestamp).toLocaleString('en-GH', {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            });
            const phoneQuery = guestOrderPhoneMap[order.id] ? `&phone=${encodeURIComponent(guestOrderPhoneMap[order.id])}` : '';

            return (
              <Link key={order.id} href={`/order?id=${order.id}${phoneQuery}`} className="card-hover p-4 block">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] text-[#8E8E93] font-medium">#{order.id}</p>
                    <p className="text-sm font-medium text-[#1A1A2E] mt-0.5 truncate">
                      {order.items?.map((item) => `${item.quantity}x ${item.name}`).join(', ')}
                    </p>
                    <p className="text-[11px] text-[#8E8E93] mt-1">{time}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${status.color}`}>
                      {status.label}
                    </span>
                    <p className="text-sm font-bold text-[#1A1A2E] mt-1">{formatPrice(order.total)}</p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
