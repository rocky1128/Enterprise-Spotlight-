'use client';

import { useState } from 'react';
import { getOrderById, getOrdersByPhone } from '../../lib/orders';
import { formatPrice } from '../../lib/menu-data';
import { useAuth } from '../../context/AuthContext';
import Link from 'next/link';

const STATUS_MAP = {
  pending_payment: { label: 'Awaiting Payment', color: 'bg-gray-100 text-gray-600' },
  paid: { label: 'In Kitchen', color: 'bg-blue-50 text-blue-600' },
  ready: { label: 'Ready', color: 'bg-amber-50 text-amber-600' },
  picked_up: { label: 'Picked Up', color: 'bg-green-50 text-green-600' },
  delivered: { label: 'Delivered', color: 'bg-green-50 text-green-600' },
};

export default function TrackPage() {
  const { profile, isAuthenticated } = useAuth();
  const [searchType, setSearchType] = useState('phone');
  const [query, setQuery] = useState('');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  // Auto-load orders if logged in
  const handleAutoLoad = async () => {
    if (profile?.phone) {
      setLoading(true);
      const result = await getOrdersByPhone(profile.phone);
      setOrders(result);
      setSearched(true);
      setLoading(false);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setSearched(true);

    if (searchType === 'phone') {
      const result = await getOrdersByPhone(query.replace(/\s/g, ''));
      setOrders(result);
    } else {
      const result = await getOrderById(query.trim());
      setOrders(result ? [result] : []);
    }
    setLoading(false);
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      <h1 className="text-lg font-bold text-[#1A1A2E] mb-1">My Orders</h1>
      <p className="text-sm text-[#8E8E93] mb-5">Track your order status</p>

      {/* Quick load for logged-in users */}
      {isAuthenticated && profile?.phone && !searched && (
        <button onClick={handleAutoLoad} className="btn-green w-full mb-5">
          Load my orders
        </button>
      )}

      {/* Search */}
      <div className="flex bg-[#F5F5F5] rounded-xl p-1 mb-3">
        {['phone', 'id'].map(t => (
          <button
            key={t}
            onClick={() => { setSearchType(t); setQuery(''); setOrders([]); setSearched(false); }}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all ${
              searchType === t ? 'bg-white text-[#1A1A2E] shadow-sm' : 'text-[#8E8E93]'
            }`}
          >
            {t === 'phone' ? 'Phone Number' : 'Order ID'}
          </button>
        ))}
      </div>

      <form onSubmit={handleSearch} className="flex gap-2 mb-5">
        <input
          type={searchType === 'phone' ? 'tel' : 'text'}
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={searchType === 'phone' ? '024 123 4567' : 'Order ID'}
          className="input-field flex-1"
        />
        <button type="submit" disabled={loading} className="btn-green !px-5">
          {loading ? '...' : 'Search'}
        </button>
      </form>

      {/* Results */}
      {loading && (
        <div className="flex justify-center py-10">
          <div className="w-8 h-8 border-4 border-[#34C759] border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && searched && orders.length === 0 && (
        <div className="text-center py-12">
          <div className="w-14 h-14 bg-[#F5F5F5] rounded-full flex items-center justify-center mx-auto mb-3">
            <svg className="w-6 h-6 text-[#8E8E93]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
          </div>
          <p className="font-semibold text-[#1A1A2E]">No orders found</p>
          <p className="text-sm text-[#8E8E93] mt-1">Check your {searchType === 'phone' ? 'phone number' : 'order ID'}</p>
        </div>
      )}

      {orders.length > 0 && (
        <div className="space-y-2">
          {orders.map(order => {
            const status = STATUS_MAP[order.status] || STATUS_MAP.pending_payment;
            const time = new Date(order.timestamp).toLocaleString('en-GH', {
              day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
            });
            return (
              <Link key={order.id} href={`/order?id=${order.id}`} className="card-hover p-4 block">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] text-[#8E8E93] font-medium">#{order.id}</p>
                    <p className="text-sm font-medium text-[#1A1A2E] mt-0.5 truncate">
                      {order.items?.map(i => `${i.quantity}x ${i.name}`).join(', ')}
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
