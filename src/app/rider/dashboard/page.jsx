'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { buildRiderAuthHeaders, clearRiderSession, getStoredRiderSession } from '../../../lib/rider-client-session';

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
  } catch {
    // Ignore audio failures.
  }
}

export default function RiderDashboard() {
  const router = useRouter();
  const [rider, setRider] = useState(null);
  const [riderAccessToken, setRiderAccessToken] = useState('');
  const [orders, setOrders] = useState([]);
  const [activeDelivery, setActiveDelivery] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const knownOrderIds = useRef(new Set());

  const fetchOrders = useCallback(async (accessToken, silent = false) => {
    if (!accessToken) {
      clearRiderSession();
      router.replace('/rider');
      return;
    }

    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const res = await fetch('/api/rider/orders', {
        headers: buildRiderAuthHeaders(accessToken),
        cache: 'no-store',
      });

      if (res.status === 401) {
        clearRiderSession();
        router.replace('/rider');
        return;
      }

      const data = await res.json();
      const incoming = data.orders || [];

      incoming.forEach((order) => {
        if (!knownOrderIds.current.has(order.id)) {
          if (knownOrderIds.current.size > 0) playBeep();
          knownOrderIds.current.add(order.id);
        }
      });

      setOrders(incoming);
      setActiveDelivery(data.activeDelivery || null);
    } catch {
      // Ignore refresh failures and keep the previous snapshot.
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    const session = getStoredRiderSession();
    if (!session?.rider || !session.accessToken) {
      clearRiderSession();
      router.replace('/rider');
      return;
    }

    setRider(session.rider);
    setRiderAccessToken(session.accessToken);
    fetchOrders(session.accessToken);
  }, [router, fetchOrders]);

  useEffect(() => {
    if (!riderAccessToken) return undefined;

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchOrders(riderAccessToken, true);
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [riderAccessToken, fetchOrders]);

  const handleLogout = () => {
    clearRiderSession();
    router.push('/rider');
  };

  if (!rider) return null;

  return (
    <div className="min-h-screen bg-[#f5f5f5]">
      <header className="sticky top-0 z-40 flex items-center justify-between bg-[#0f1117] px-4 py-3 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500">
            <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
            </svg>
          </div>
          <div>
            <p className="leading-none text-xs text-white/50">Komis Rider</p>
            <p className="text-sm font-bold leading-tight">{rider.name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchOrders(riderAccessToken, true)}
            disabled={refreshing}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 transition-colors hover:bg-white/20 disabled:opacity-40"
            aria-label="Refresh"
          >
            <svg className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
            </svg>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 transition-colors hover:bg-white/20"
            aria-label="Log out"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
            </svg>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-lg space-y-4 px-4 py-4">
        {activeDelivery && (
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-600">
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              Active delivery
            </p>
            <Link
              href={`/rider/order/${activeDelivery.order.id}`}
              className="block rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 transition-colors hover:bg-amber-100"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink-900">{activeDelivery.order.customer_name || 'Customer'}</p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-ink-600">{activeDelivery.order.delivery_address || 'No address'}</p>
                  <p className="mt-1.5 text-xs font-semibold text-amber-700">
                    {activeDelivery.assignment.status === 'accepted' ? 'Picked up from restaurant yet?' : 'En route to customer'}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-base font-bold text-ink-900">GHC {Number(activeDelivery.order.total).toFixed(2)}</p>
                  <p className="mt-0.5 text-xs text-ink-500">{(activeDelivery.order.items || []).length} item{activeDelivery.order.items?.length !== 1 ? 's' : ''}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-end gap-1 text-xs font-semibold text-amber-700">
                <span>View order</span>
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </div>
            </Link>
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-500">
              Available orders
              {orders.length > 0 && (
                <span className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-[10px] font-bold text-white">{orders.length}</span>
              )}
            </p>
          </div>

          {loading ? (
            <div className="flex justify-center py-12">
              <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-brand-200 border-t-brand-500" />
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-ink-200/60 bg-white p-8 text-center shadow-card">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-100">
                <svg className="h-7 w-7 text-ink-300" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <p className="text-sm font-semibold text-ink-700">All caught up!</p>
              <p className="mt-1 text-xs text-ink-400">No new delivery orders. Check back shortly for the next one.</p>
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
                    className="block rounded-2xl border border-ink-200/60 bg-white p-4 shadow-card transition-all duration-150 hover:-translate-y-px hover:shadow-card-hover"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-ink-400">#{order.id.slice(-6)}</span>
                          <span className="text-xs text-ink-400">{timeAgo(order.timestamp)}</span>
                        </div>
                        <p className="mt-0.5 truncate text-base font-bold text-ink-900">{order.customer_name || 'Customer'}</p>
                        <p className="mt-0.5 line-clamp-1 text-sm text-ink-500">
                          {zone || order.delivery_address || 'Address not specified'}
                        </p>
                        <p className="mt-1 text-xs text-ink-400">{itemCount} item{itemCount !== 1 ? 's' : ''}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-lg font-bold text-ink-900">GHC {Number(order.total).toFixed(2)}</p>
                        <span className="mt-1 inline-block rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-600">
                          Accept -&gt;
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
