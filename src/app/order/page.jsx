'use client';

import { useEffect, useRef, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getOrderById, confirmOrderPayment, getOrderTracking } from '../../lib/orders';
import { formatPrice } from '../../lib/menu-data';
import { getCustomerOrderProgress } from '../../lib/order-status';
import { initiatePayment, generateReference } from '../../lib/paystack';
import { getMapboxAccessToken, getMapboxStyleUrl } from '../../lib/mapbox';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useRoutePrefetch } from '../../hooks/useRoutePrefetch';

const MAPBOX_GL_JS_URL = 'https://api.mapbox.com/mapbox-gl-js/v3.9.0/mapbox-gl.js';
const MAPBOX_GL_CSS_URL = 'https://api.mapbox.com/mapbox-gl-js/v3.9.0/mapbox-gl.css';
const DEFAULT_CENTER = { latitude: 5.6037, longitude: -0.1870 };
const RESTAURANT_POINT = {
  latitude: Number(process.env.NEXT_PUBLIC_RESTAURANT_LATITUDE || 0),
  longitude: Number(process.env.NEXT_PUBLIC_RESTAURANT_LONGITUDE || 0),
};

let mapAssetsPromise = null;

function readNoteSegment(notes = '', label) {
  const segment = notes.split('|').map((part) => part.trim()).find((part) => part.startsWith(`${label}:`));
  return segment ? segment.replace(`${label}:`, '').trim() : '';
}

function parseCoordinateSegment(notes = '') {
  const coords = readNoteSegment(notes, 'Coords');
  if (!coords) return null;

  const [latitude, longitude] = coords.split(',').map((value) => Number(value.trim()));
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  return { latitude, longitude };
}

function toLatLng(location) {
  const latitude = Number(location?.latitude);
  const longitude = Number(location?.longitude);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  return { latitude, longitude };
}

function createMarkerElement(color, border, size = 18) {
  const el = document.createElement('div');
  el.style.cssText = `width:${size}px;height:${size}px;border-radius:999px;background:${color};border:3px solid ${border};box-shadow:0 6px 18px rgba(11,16,32,0.18);`;
  return el;
}

function buildOsmStyle() {
  return {
    version: 8,
    sources: {
      osm: {
        type: 'raster',
        tiles: [
          'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
          'https://b.tile.openstreetmap.org/{z}/{x}/{y}.png',
          'https://c.tile.openstreetmap.org/{z}/{x}/{y}.png',
        ],
        tileSize: 256,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxzoom: 19,
      },
    },
    layers: [{ id: 'osm-tiles', type: 'raster', source: 'osm', paint: {} }],
  };
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }

      existing.addEventListener('load', resolve, { once: true });
      existing.addEventListener('error', () => reject(new Error('Could not load the live map.')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => reject(new Error('Could not load the live map.'));
    document.body.appendChild(script);
  });
}

function loadMapAssets() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.mapboxgl) return Promise.resolve({ mapboxgl: window.mapboxgl });

  if (!mapAssetsPromise) {
    mapAssetsPromise = new Promise((resolve, reject) => {
      if (!document.querySelector(`link[href="${MAPBOX_GL_CSS_URL}"]`)) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = MAPBOX_GL_CSS_URL;
        document.head.appendChild(link);
      }

      loadScript(MAPBOX_GL_JS_URL)
        .then(() => resolve({ mapboxgl: window.mapboxgl }))
        .catch(reject);
    });
  }

  return mapAssetsPromise;
}

function formatTimeAgo(isoString) {
  if (!isoString) return '';

  const diff = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function buildLocationLink(liveLocation) {
  if (!liveLocation?.latitude || !liveLocation?.longitude) return '';
  return `https://www.google.com/maps/search/?api=1&query=${liveLocation.latitude},${liveLocation.longitude}`;
}

function EmbeddedLiveMap({ tracking, customerPoint }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const riderMarkerRef = useRef(null);
  const customerMarkerRef = useRef(null);
  const restaurantMarkerRef = useRef(null);
  const isMountedRef = useRef(true);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');

  const riderPoint = toLatLng(tracking?.liveLocation);
  const deliveryPoint = toLatLng(customerPoint);
  const restaurantPoint = toLatLng(RESTAURANT_POINT);
  const shouldShowMap = Boolean(riderPoint || deliveryPoint || restaurantPoint);

  useEffect(() => {
    if (!shouldShowMap) return undefined;
    isMountedRef.current = true;

    loadMapAssets()
      .then(({ mapboxgl }) => {
        if (!isMountedRef.current || !mapContainerRef.current || !mapboxgl || mapRef.current) return;

        const token = getMapboxAccessToken();
        if (token) {
          mapboxgl.accessToken = token;
        }

        const initialPoint = riderPoint || deliveryPoint || restaurantPoint || DEFAULT_CENTER;
        const map = new mapboxgl.Map({
          container: mapContainerRef.current,
          style: token ? getMapboxStyleUrl() : buildOsmStyle(),
          center: [initialPoint.longitude, initialPoint.latitude],
          zoom: riderPoint && deliveryPoint ? 12 : 14,
        });

        map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');

        map.on('load', () => {
          if (!isMountedRef.current) return;
          setMapReady(true);
        });

        mapRef.current = map;
      })
      .catch((error) => {
        if (isMountedRef.current) {
          setMapError(error.message || 'Could not load the live map.');
        }
      });

    return () => {
      isMountedRef.current = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [shouldShowMap, riderPoint?.latitude, riderPoint?.longitude, deliveryPoint?.latitude, deliveryPoint?.longitude, restaurantPoint?.latitude, restaurantPoint?.longitude]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.mapboxgl) return;

    const points = [];

    if (restaurantPoint) {
      if (!restaurantMarkerRef.current) {
        restaurantMarkerRef.current = new window.mapboxgl.Marker({ element: createMarkerElement('#34C759', '#1A1A2E', 16) })
          .setPopup(new window.mapboxgl.Popup({ offset: 12 }).setText('Restaurant'))
          .addTo(map);
      }
      restaurantMarkerRef.current.setLngLat([restaurantPoint.longitude, restaurantPoint.latitude]);
      points.push([restaurantPoint.longitude, restaurantPoint.latitude]);
    }

    if (deliveryPoint) {
      if (!customerMarkerRef.current) {
        customerMarkerRef.current = new window.mapboxgl.Marker({ element: createMarkerElement('#FF3B30', '#ffffff', 18) })
          .setPopup(new window.mapboxgl.Popup({ offset: 12 }).setText('Delivery address'))
          .addTo(map);
      }
      customerMarkerRef.current.setLngLat([deliveryPoint.longitude, deliveryPoint.latitude]);
      points.push([deliveryPoint.longitude, deliveryPoint.latitude]);
    }

    if (riderPoint) {
      if (!riderMarkerRef.current) {
        riderMarkerRef.current = new window.mapboxgl.Marker({ element: createMarkerElement('#2563EB', '#ffffff', 20) })
          .setPopup(new window.mapboxgl.Popup({ offset: 12 }).setText('Rider live location'))
          .addTo(map);
      }
      riderMarkerRef.current.setLngLat([riderPoint.longitude, riderPoint.latitude]);
      points.push([riderPoint.longitude, riderPoint.latitude]);
    }

    if (points.length === 1) {
      map.easeTo({ center: points[0], zoom: 15, duration: 800 });
      return;
    }

    if (points.length > 1) {
      const bounds = new window.mapboxgl.LngLatBounds(points[0], points[0]);
      points.slice(1).forEach((point) => bounds.extend(point));
      map.fitBounds(bounds, { padding: 48, duration: 800, maxZoom: 15 });
    }
  }, [riderPoint?.latitude, riderPoint?.longitude, deliveryPoint?.latitude, deliveryPoint?.longitude, restaurantPoint?.latitude, restaurantPoint?.longitude]);

  if (!shouldShowMap) {
    return null;
  }

  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-ink-200/70 bg-surface-50">
      <div className="flex items-center justify-between px-4 py-3 border-b border-ink-200/60">
        <div>
          <p className="text-sm font-semibold text-ink-900">Live map</p>
          <p className="text-xs text-ink-500 mt-0.5">Track the rider’s latest reported position.</p>
        </div>
        {tracking?.liveLocation && <span className="badge-success">Live</span>}
      </div>

      <div className="relative h-[260px] w-full bg-surface-100">
        <div ref={mapContainerRef} className="h-full w-full" />
        {!mapReady && !mapError && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-100/90">
            <div className="w-7 h-7 spinner" />
          </div>
        )}
        {mapError && (
          <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-ink-500 bg-surface-100/95">
            {mapError}
          </div>
        )}
      </div>

      <div className="px-4 py-3 grid grid-cols-1 gap-2 text-xs text-ink-500 sm:grid-cols-3">
        <span className="flex items-center gap-2">
          <span className="inline-block w-3 h-3 rounded-full bg-blue-600 border-2 border-white shadow-sm" />
          Rider
        </span>
        {deliveryPoint && (
          <span className="flex items-center gap-2">
            <span className="inline-block w-3 h-3 rounded-full bg-[#FF3B30] border-2 border-white shadow-sm" />
            Delivery point
          </span>
        )}
        {restaurantPoint && (
          <span className="flex items-center gap-2">
            <span className="inline-block w-3 h-3 rounded-full bg-[#34C759] border-2 border-[#1A1A2E] shadow-sm" />
            Restaurant
          </span>
        )}
      </div>
    </div>
  );
}

function StatusSplash({ progress }) {
  if (progress.state === 'pending_payment') {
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

  if (progress.state === 'ready') {
    return (
      <div className="bg-brand-50 rounded-2xl p-6 text-center mb-5 ring-2 ring-brand-300/40">
        <div className="w-14 h-14 bg-gradient-to-br from-brand-400 to-brand-600 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-btn-green">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">
          {progress.isPickupOrder ? 'Your order is ready!' : 'Your order is ready for pickup'}
        </h1>
        <p className="text-base text-ink-500 mt-1.5">
          {progress.isPickupOrder
            ? 'Come pick it up at the counter.'
            : 'The kitchen has finished your order. A rider can collect it now.'}
        </p>
      </div>
    );
  }

  if (progress.state === 'rider_accepted') {
    return (
      <div className="bg-[#fff7ed] rounded-2xl p-6 text-center mb-5 border border-amber-200/70">
        <div className="w-14 h-14 bg-gradient-to-br from-amber-400 to-orange-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 9.75a3.375 3.375 0 116.75 0c0 1.294-.421 2.49-1.134 3.458L12 16.5l-2.241-3.292A5.959 5.959 0 018.625 9.75z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 10.5h.008v.008H12V10.5z" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Rider accepted your order</h1>
        <p className="text-base text-ink-500 mt-1.5">Your rider is heading to the restaurant now.</p>
      </div>
    );
  }

  if (progress.state === 'rider_at_restaurant') {
    return (
      <div className="bg-[#eff6ff] rounded-2xl p-6 text-center mb-5 border border-blue-200/70">
        <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-sky-600 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.016a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 1.189a3 3 0 01-.621 4.72m-13.5 8.65h3.75a.75.75 0 00.75-.75V13.5a.75.75 0 00-.75-.75H6.75a.75.75 0 00-.75.75v3.75c0 .415.336.75.75.75z" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Rider is at Komis</h1>
        <p className="text-base text-ink-500 mt-1.5">Your rider has arrived at the restaurant and is collecting your order.</p>
      </div>
    );
  }

  if (progress.state === 'on_the_way') {
    return (
      <div className="bg-[#eff6ff] rounded-2xl p-6 text-center mb-5 border border-blue-200/70">
        <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-sky-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25V15m0 0V9.75m0 5.25h6m-6 0H5.25m9.75 0H18m-3-5.25h3m-3 0V7.5m0 2.25H9m6 0a3 3 0 110-6 3 3 0 010 6zM9 20.25a3 3 0 100-6 3 3 0 000 6z" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Your order is on the way</h1>
        <p className="text-base text-ink-500 mt-1.5">The rider has picked up your food and is heading to you.</p>
      </div>
    );
  }

  if (progress.state === 'picked_up' || progress.state === 'delivered') {
    return (
      <div className="bg-brand-50 rounded-2xl p-6 text-center mb-5">
        <div className="w-14 h-14 bg-gradient-to-br from-brand-400 to-brand-600 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">
          {progress.isPickupOrder ? 'Order complete' : 'Order delivered'}
        </h1>
        <p className="text-base text-ink-500 mt-1.5">
          {progress.isPickupOrder ? 'Thank you for ordering with Komis Kenkey.' : 'Your order has been delivered. Enjoy your meal.'}
        </p>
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

function LiveTrackingCard({ tracking }) {
  if (!tracking?.assignment && !tracking?.rider) return null;

  const mapUrl = buildLocationLink(tracking.liveLocation);
  const assignStatus = tracking.assignment?.status;
  const riderStatus = (assignStatus === 'picked_up' || tracking.order?.status === 'dispatched')
    ? 'Rider is on the way'
    : assignStatus === 'arrived_at_restaurant'
      ? 'Rider has arrived at Komis'
      : (assignStatus === 'accepted' || assignStatus === 'assigned')
        ? 'Rider has accepted your order'
        : 'Waiting for rider update';

  return (
    <div className="card p-4 mb-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-ink-900 text-sm">Live rider tracking</h3>
          <p className="text-xs text-ink-500 mt-0.5">Updates from the rider app appear here automatically.</p>
        </div>
        {tracking.liveLocation && (
          <span className="badge-success">Live</span>
        )}
      </div>

      <div className="mt-3 space-y-2 text-sm text-ink-600">
        <p className="font-medium text-ink-900">{riderStatus}</p>
        {tracking.rider?.name && <p>Rider: {tracking.rider.name}</p>}
        {tracking.liveLocation?.updatedAt && <p>Last location update: {formatTimeAgo(tracking.liveLocation.updatedAt)}</p>}
      </div>
      
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {tracking.rider?.phone && (
          <a href={`tel:${tracking.rider.phone}`} className="btn-outline w-full text-center block">
            Call rider
          </a>
        )}
        {mapUrl && (
          <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="btn-green w-full text-center block">
            Open live map
          </a>
        )}
      </div>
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
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRetrying, setIsRetrying] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState('');

  useRoutePrefetch(['/menu', '/track', '/cart']);

  useEffect(() => {
    if (!orderId) return undefined;

    const trackingOptions = { accessToken, phone: guestPhone };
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
      if (showInitialLoader) {
        setLoading(true);
      }

      try {
        await refreshTracking();
      } catch {
        if (showInitialLoader) {
          setOrder(null);
          setTracking(null);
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
    const handleFocusRefresh = () => {
      fetchOrder();
    };

    fetchOrder(true);
    const interval = setInterval(fetchOrder, 5000);
    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleVisibilityRefresh);

    let ordersChannel = null;
    let assignmentsChannel = null;
    try {
      ordersChannel = supabase
        .channel(`order-${orderId}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'orders',
            filter: `id=eq.${orderId}`,
          },
          () => {
            refreshTracking();
          },
        )
        .subscribe();

      assignmentsChannel = supabase
        .channel(`order-assignment-${orderId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'rider_assignments',
            filter: `order_id=eq.${orderId}`,
          },
          () => {
            refreshTracking();
          },
        )
        .subscribe();
    } catch {
      // Real-time is optional.
    }

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
      if (ordersChannel) {
        supabase.removeChannel(ordersChannel);
      }
      if (assignmentsChannel) {
        supabase.removeChannel(assignmentsChannel);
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

  const progress = getCustomerOrderProgress(order, tracking?.assignment);
  const isPaid = progress.state !== 'pending_payment';
  const scheduleLabel = readNoteSegment(order.notes, 'Schedule');
  const zoneLabel = readNoteSegment(order.notes, 'Zone');
  const customerPoint = parseCoordinateSegment(order.notes);
  const shouldShowTracking = !progress.isPickupOrder && progress.state !== 'pending_payment';

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-6">
      <StatusSplash progress={progress} />

      {paymentMessage && (
        <div className="alert-warning mb-3">{paymentMessage}</div>
      )}

      <div className="card p-4 mb-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-2xs text-ink-500 uppercase tracking-wider font-semibold">Order #{order.id}</p>
            <span className={`inline-block mt-1.5 ${progress.color}`}>
              {progress.label}
            </span>
          </div>
          <span className="text-xl font-bold text-ink-900 tabular-nums">{formatPrice(order.total)}</span>
        </div>
      </div>

      <div className="card p-4 mb-3">
        <h3 className="font-semibold text-ink-900 text-sm mb-2.5">Fulfilment details</h3>
        <div className="space-y-1.5 text-base text-ink-500">
          <p>{order.order_type === 'in-person' ? 'Pickup order' : 'Delivery order'}</p>
          {scheduleLabel && <p>{scheduleLabel}</p>}
          {zoneLabel && <p>{zoneLabel}</p>}
          {order.delivery_address && <p className="text-ink-700 font-medium">{order.delivery_address}</p>}
        </div>
      </div>

      {shouldShowTracking && (
        <div className="mb-3">
          <LiveTrackingCard tracking={tracking} />
          <EmbeddedLiveMap tracking={tracking} customerPoint={customerPoint} />
        </div>
      )}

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

      {isPaid && (
        <div className="card p-5 mb-3">
          <div className="flex items-center justify-between">
            {progress.steps.map(({ label, done, active }, index) => {

              return (
                <div key={label} className="flex-1 flex flex-col items-center relative">
                  {index > 0 && (
                    <div className={`absolute top-[14px] right-1/2 w-full h-[2px] -translate-y-1/2 rounded-full ${
                      done ? 'bg-brand-500' : 'bg-ink-100'
                    }`} />
                  )}
                  <div className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                    done ? 'bg-brand-500 text-white' : 'bg-surface-100 text-ink-400'
                  } ${active ? 'ring-4 ring-brand-200' : ''}`}>
                    {done && !active ? (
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
