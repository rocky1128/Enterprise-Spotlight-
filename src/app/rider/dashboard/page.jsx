'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '../../../lib/supabase';

function getRiderSession() {
  try {
    const s = localStorage.getItem('komis_rider');
    return s ? JSON.parse(s) : null;
  } catch { return null; }
}

function readNoteSegment(notes = '', label) {
  const segment = notes.split('|').map((p) => p.trim()).find((p) => p.startsWith(`${label}:`));
  return segment ? segment.replace(`${label}:`, '').trim() : '';
}

function timeAgo(isoString) {
  const diff = Math.floor((Date.now() - new Date(isoString)) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.4);
  } catch { /* ignore */ }
}

export default function RiderDashboard() {
  const router = useRouter();
  const [rider, setRider] = useState(null);
  const [orders, setOrders] = useState([]);
  const [activeDelivery, setActiveDelivery] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const knownOrderIds = useRef(new Set());

  const fetchOrders = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const res = await fetch('/api/rider/orders');
      const data = await res.json();
      const incoming = data.orders || [];

      // Play sound if new orders appeared
      incoming.forEach((o) => {
        if (!knownOrderIds.current.has(o.id)) {
          if (knownOrderIds.current.size > 0) playBeep();
          knownOrderIds.current.add(o.id);
        }
      });

      setOrders(incoming);
    } catch { /* ignore */ } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const fetchActiveDelivery = useCallback(async (riderId) => {
    try {
      const { data } = await supabase
        .from('rider_assignments')
        .select('order_id, status, assigned_at, picked_up_at')
        .eq('rider_id', riderId)
        .in('status', ['accepted', 'picked_up'])
        .order('assigned_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!data) { setActiveDelivery(null); return; }

      const res = await fetch(`/api/rider/orders/${data.order_id}`);
      const { order } = await res.json();
      if (order) setActiveDelivery({ order, assignment: data });
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    const session = getRiderSession();
    if (!session) { router.replace('/rider'); return; }
    setRider(session);
    fetchOrders();
    fetchActiveDelivery(session.id);
  }, [router, fetchOrders, fetchActiveDelivery]);

  // Real-time subscription for new ready delivery orders
  useEffect(() => {
    const channel = supabase
      .channel('rider-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        fetchOrders(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rider_assignments' }, () => {
        if (rider) fetchActiveDelivery(rider.id);
        fetchOrders(true);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [rider, fetchOrders, fetchActiveDelivery]);

  const handleLogout = () => {
    localStorage.removeItem('komis_rider');
    router.push('/rider');
  };

  if (!rider) return null;

  return (
    <div className="min-h-screen bg-[#f5f5f5]">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#0f1117] text-white px-4 py-3 flex items-center justify-between shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-brand-500 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
            </svg>
          </div>
          <div>
            <p className="text-xs text-white/50 leading-none">Komis Rider</p>
            <p className="text-sm font-bold leading-tight">{rider.name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchOrders(true)}
            disabled={refreshing}
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition-colors disabled:opacity-40"
            aria-label="Refresh"
          >
            <svg className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
            </svg>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
            aria-label="Log out"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
            </svg>
          </button>
        </div>
      </header>

      <div className="max-w-lg mx-auto px-4 py-4 space-y-4">
        {/* Active delivery */}
        {activeDelivery && (
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-600 mb-2 flex items-center gap-1.5">
              <span className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
              Active delivery
            </p>
            <Link
              href={`/rider/order/${activeDelivery.order.id}`}
              className="block rounded-2xl bg-amber-50 border-2 border-amber-300 p-4 hover:bg-amber-100 transition-colors"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink-900 truncate">{activeDelivery.order.customer_name || 'Customer'}</p>
                  <p className="text-xs text-ink-600 mt-0.5 line-clamp-1">{activeDelivery.order.delivery_address || 'No address'}</p>
                  <p className="text-xs text-amber-700 font-semibold mt-1.5">
                    {activeDelivery.assignment.status === 'accepted' ? '• Picked up from restaurant yet?' : '• En route to customer'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-base font-bold text-ink-900">GH₵ {Number(activeDelivery.order.total).toFixed(2)}</p>
                  <p className="text-xs text-ink-500 mt-0.5">{(activeDelivery.order.items || []).length} item{activeDelivery.order.items?.length !== 1 ? 's' : ''}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-end gap-1 text-xs font-semibold text-amber-700">
                <span>View order</span>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </div>
            </Link>
          </div>
        )}

        {/* Available orders */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-500">
              Available orders
              {orders.length > 0 && (
                <span className="ml-2 inline-flex items-center justify-center w-5 h-5 rounded-full bg-brand-500 text-white text-[10px] font-bold">{orders.length}</span>
              )}
            </p>
          </div>

          {loading ? (
            <div className="flex justify-center py-12">
              <div className="w-6 h-6 border-[3px] border-brand-200 border-t-brand-500 rounded-full animate-spin" />
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl bg-white border border-ink-200/60 p-8 text-center shadow-card">
              <div className="w-14 h-14 bg-surface-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
                <svg className="w-7 h-7 text-ink-300" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <p className="text-sm font-semibold text-ink-700">All caught up!</p>
              <p className="text-xs text-ink-400 mt-1">No new delivery orders. You'll be notified when one comes in.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => {
                const zone = readNoteSegment(order.notes, 'Zone');
                const itemCount = (order.items || []).length;

                return (
                  <Link
                    key={order.id}
                    href={`/rider/order/${order.id}`}
                    className="block rounded-2xl bg-white border border-ink-200/60 p-4 shadow-card hover:shadow-card-hover hover:-translate-y-px transition-all duration-150"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-ink-400">#{order.id.slice(-6)}</span>
                          <span className="text-xs text-ink-400">{timeAgo(order.timestamp)}</span>
                        </div>
                        <p className="text-base font-bold text-ink-900 mt-0.5 truncate">{order.customer_name || 'Customer'}</p>
                        <p className="text-sm text-ink-500 mt-0.5 line-clamp-1">
                          {zone || order.delivery_address || 'Address not specified'}
                        </p>
                        <p className="text-xs text-ink-400 mt-1">{itemCount} item{itemCount !== 1 ? 's' : ''}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-lg font-bold text-ink-900">GH₵ {Number(order.total).toFixed(2)}</p>
                        <span className="inline-block mt-1 text-xs font-semibold text-brand-600 bg-brand-50 px-2.5 py-1 rounded-full">
                          Accept →
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
