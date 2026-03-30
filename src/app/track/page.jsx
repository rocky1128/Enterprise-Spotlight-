'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getOrderById, getMyOrders } from '../../lib/orders';
import { formatPrice } from '../../lib/menu-data';
import { useAuth } from '../../context/AuthContext';
import { useRoutePrefetch } from '../../hooks/useRoutePrefetch';

const STATUS_MAP = {
  pending_payment: { label: 'Awaiting Payment', color: 'badge-neutral' },
  paid: { label: 'Preparing', color: 'badge-warning' },
  ready: { label: 'Ready', color: 'badge-success' },
  picked_up: { label: 'Picked up', color: 'badge-success' },
  delivered: { label: 'Delivered', color: 'badge-success' },
};

export default function TrackPage() {
  const { isAuthenticated, accessToken } = useAuth();
  const [orders, setOrders] = useState([]);
  const [guestLookup, setGuestLookup] = useState({ orderId: '', phone: '' });
  const [guestOrderPhoneMap, setGuestOrderPhoneMap] = useState({});
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');

  useRoutePrefetch(['/menu', '/cart', '/profile', '/order']);

  useEffect(() => {
    if (!isAuthenticated || !accessToken) return undefined;

    handleAutoLoad();

    // Auto-refresh every 10 seconds so status changes from POS are reflected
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
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Order Tracking</h1>
        <p className="text-base text-ink-500 mt-1">
          {isAuthenticated
            ? 'Load your order history or track a specific order.'
            : 'Track your order with the order ID and phone number used at checkout.'}
        </p>
      </div>

      {/* Authenticated user — load orders */}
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

      {/* Guest lookup */}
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

      {/* Error */}
      {error && (
        <div className="alert-error mb-4">{error}</div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex justify-center py-10">
          <div className="w-8 h-8 spinner" />
        </div>
      )}

      {/* Empty state */}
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

      {/* Orders list */}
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
              <Link key={order.id} href={`/order?id=${order.id}${phoneQuery}`} className="card-hover p-4 block group">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-2xs text-ink-500 font-medium tabular-nums">#{order.id}</p>
                    <p className="text-base font-medium text-ink-900 mt-0.5 truncate">
                      {order.items?.map((item) => `${item.quantity}x ${item.name}`).join(', ')}
                    </p>
                    <p className="text-2xs text-ink-400 mt-1">{time}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className={status.color}>
                      {status.label}
                    </span>
                    <p className="text-base font-bold text-ink-900 mt-1.5 tabular-nums">{formatPrice(order.total)}</p>
                  </div>
                </div>
                {/* Subtle arrow indicator */}
                <div className="flex justify-end mt-2">
                  <span className="text-2xs text-ink-400 font-medium group-hover:text-brand-600 transition-colors flex items-center gap-1">
                    View details
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                    </svg>
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
