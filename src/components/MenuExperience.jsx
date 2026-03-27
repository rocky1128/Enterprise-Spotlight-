'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import MenuCard from './MenuCard';
import CategoryFilter from './CategoryFilter';
import SearchBar from './SearchBar';
import LocationMapPicker from './LocationMapPicker';
import { getAllItems, formatPrice } from '../lib/menu-data';
import { useCart } from '../context/CartContext';
import { detectCurrentLocationAddress } from '../lib/current-location';

function useStoreStatus() {
  const [status, setStatus] = useState({ isOpen: true, message: '' });

  useEffect(() => {
    const check = () => {
      const now = new Date();
      const day = now.getDay();
      const hour = now.getHours();
      const minute = now.getMinutes();
      const time = hour + minute / 60;

      if (day === 0) {
        setStatus({ isOpen: false, message: 'Back Monday at 9:00 AM' });
      } else if (time < 9) {
        setStatus({ isOpen: false, message: 'Back today at 9:00 AM' });
      } else if (time >= 17) {
        if (day === 6) {
          setStatus({ isOpen: false, message: 'Back Monday at 9:00 AM' });
        } else {
          setStatus({ isOpen: false, message: 'Back tomorrow at 9:00 AM' });
        }
      } else {
        const closingIn = 17 - time;
        if (closingIn <= 1) {
          setStatus({ isOpen: true, message: `Closing soon (${Math.round(closingIn * 60)} min)` });
        } else {
          setStatus({ isOpen: true, message: 'Order and pay online' });
        }
      }
    };

    check();
    const interval = setInterval(check, 60000);
    return () => clearInterval(interval);
  }, []);

  return status;
}

function CartSummaryPanel({ inline = false }) {
  const {
    items,
    subtotal,
    total,
    totalItems,
    deliveryFee,
    orderType,
    deliveryZone,
    clearCart,
  } = useCart();

  return (
    <div className={`rounded-[26px] border border-ink-200/70 bg-white shadow-card ${inline ? '' : 'sticky top-[88px]'}`}>
      <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-400">My Cart</p>
          <h2 className="mt-1 text-lg font-bold text-ink-900">
            {totalItems > 0 ? `${totalItems} item${totalItems !== 1 ? 's' : ''}` : 'Empty cart'}
          </h2>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={clearCart}
            className="text-xs font-semibold text-brand-600 transition-colors hover:text-brand-700"
          >
            Clear all
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-100">
            <svg className="h-6 w-6 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.7} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z" />
            </svg>
          </div>
          <p className="mt-4 text-sm font-semibold text-ink-900">Add more items</p>
          <p className="mt-1 text-sm text-ink-500">Your running total will appear here while you shop.</p>
        </div>
      ) : (
        <>
          <div className="max-h-[320px] space-y-3 overflow-y-auto px-5 py-4">
            {items.map((item) => (
              <div key={item.name} className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink-900">{item.name}</p>
                  <p className="mt-0.5 text-xs text-ink-500">
                    {item.quantity} x {formatPrice(item.price)}
                  </p>
                </div>
                <p className="whitespace-nowrap text-sm font-semibold text-ink-900">
                  {formatPrice(item.quantity * item.price)}
                </p>
              </div>
            ))}
          </div>

          <div className="border-t border-ink-100 px-5 py-4">
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between text-ink-500">
                <span>SubTotal</span>
                <span className="font-medium text-ink-900">{formatPrice(subtotal)}</span>
              </div>
              {orderType === 'delivery' && (
                <div className="flex items-center justify-between text-ink-500">
                  <span>{deliveryZone.source === 'pending' ? 'Delivery' : `Delivery (${deliveryZone.name})`}</span>
                  <span className="font-medium text-ink-900">
                    {deliveryZone.source === 'pending' ? 'Pending' : formatPrice(deliveryFee)}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-4">
              <span className="text-base font-bold text-ink-900">Total</span>
              <span className="text-lg font-bold text-ink-900">{formatPrice(total)}</span>
            </div>

            <div className="mt-4 space-y-2.5">
              <Link href="/cart" className="btn-green block w-full text-center">
                View cart
              </Link>
              <Link href="/" className="btn-outline block w-full text-center">
                Add more items
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function MenuExperience({ mode = 'menu' }) {
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [locationStatus, setLocationStatus] = useState('');
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const menuSectionRef = useRef(null);
  const {
    totalItems,
    total,
    customerInfo,
    updateCustomerAddress,
    detectedLocation,
    setDetectedLocation,
    restaurantLocation,
    setOrderType,
  } = useCart();

  const allItems = useMemo(() => getAllItems(), []);
  const storeStatus = useStoreStatus();
  const isSearchMode = mode === 'search';

  useEffect(() => {
    if (isSearchMode) {
      menuSectionRef.current?.scrollIntoView({ block: 'start' });
    }
  }, [isSearchMode]);

  const filtered = useMemo(() => {
    let result = allItems;

    if (category !== 'all') {
      result = result.filter((item) => item.category === category);
    }

    if (search.trim()) {
      const query = search.toLowerCase();
      result = result.filter((item) => (
        item.name.toLowerCase().includes(query)
        || (item.description && item.description.toLowerCase().includes(query))
      ));
    }

    return result;
  }, [allItems, category, search]);

  const activeDeliveryAddress = customerInfo.address || detectedLocation?.fullAddress || '';
  const activeDeliveryLabel = (
    detectedLocation?.fullAddress
    && activeDeliveryAddress
    && detectedLocation.fullAddress === activeDeliveryAddress
  )
    ? detectedLocation.label
    : activeDeliveryAddress;

  const handleUseCurrentLocation = async () => {
    setIsLocating(true);
    setLocationError('');
    setLocationStatus('Finding your location...');

    try {
      const location = await detectCurrentLocationAddress({
        targetAccuracy: 20,
        minimumAcceptedAccuracy: 50,
        timeoutMs: 25000,
        onProgress: ({ accuracy }) => {
          setLocationStatus(accuracy <= 20 ? 'Finalizing your location...' : 'Improving accuracy...');
        },
      });

      setDetectedLocation(location);
      updateCustomerAddress(location.fullAddress || location.label, {
        latitude: location.latitude,
        longitude: location.longitude,
      });
      setLocationStatus('Location found');
    } catch (error) {
      setLocationError(error.message || 'We could not detect your location.');
      setLocationStatus('');
    } finally {
      setIsLocating(false);
    }
  };

  return (
    <div className="pb-6">
      {!storeStatus.isOpen && (
        <div className="bg-ink-900 px-4 py-2 text-center text-xs font-medium text-white/70">
          Store closed. {storeStatus.message}
        </div>
      )}

      <div className="border-b border-ink-100 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-5">
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div>
              <div className="rounded-[28px] bg-ink-900 px-5 py-5 text-white sm:px-6">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-300">
                  <span className={`inline-flex h-2.5 w-2.5 rounded-full ${storeStatus.isOpen ? 'bg-brand-400' : 'bg-amber-400'}`} />
                  <span>{storeStatus.isOpen ? 'Open now' : 'Closed now'}</span>
                  <span className="text-white/20">/</span>
                  <span className="text-white/50">{storeStatus.message}</span>
                </div>

                <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {isSearchMode ? 'Search the menu fast.' : 'Order in a few taps.'}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/65">
                  {isSearchMode
                    ? 'Find packages, extras, and promos quickly without losing your place.'
                    : 'Browse, add to cart, and move into checkout without the extra steps.'}
                </p>

                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderType('delivery');
                      menuSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="btn-green !px-5 !py-3"
                  >
                    Start order
                  </button>
                  <Link href="/search" className="btn-outline !border-white/10 !bg-white/10 !text-white hover:!bg-white/15">
                    Search menu
                  </Link>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">Delivery</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeDeliveryAddress ? activeDeliveryLabel : 'Set your address for faster checkout'}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">Cart</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {totalItems > 0 ? `${totalItems} item${totalItems !== 1 ? 's' : ''} ready` : 'No items yet'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-3 rounded-[24px] border border-ink-200/70 bg-white px-4 py-4 shadow-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-400">Delivery location</p>
                    {activeDeliveryAddress ? (
                      <>
                        <p className="mt-1 truncate text-base font-semibold text-ink-900">{activeDeliveryLabel}</p>
                        <p className="mt-1 text-xs text-ink-500">Using your current delivery address</p>
                      </>
                    ) : (
                      <p className="mt-1 text-sm text-ink-500">Set your address once so delivery pricing stays accurate.</p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      disabled={isLocating}
                      className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:opacity-60"
                    >
                      {isLocating ? 'Locating...' : activeDeliveryAddress ? 'Update location' : 'Use my location'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsMapPickerOpen(true)}
                      className="rounded-xl border border-ink-200 px-4 py-2 text-sm font-semibold text-ink-700 transition-colors hover:bg-surface-50"
                    >
                      Pin on map
                    </button>
                  </div>
                </div>

                {locationError && (
                  <p className="mt-3 text-xs text-brand-600">{locationError}</p>
                )}
                {!locationError && locationStatus && (
                  <p className="mt-3 text-xs text-ink-500">{locationStatus}</p>
                )}
              </div>
            </div>

            <div className="hidden xl:block">
              <CartSummaryPanel />
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 pb-24 pt-4 sm:px-6">
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div>
            <div ref={menuSectionRef} className="sticky top-[60px] z-40 space-y-3 rounded-[24px] border border-ink-200/70 bg-surface-DEFAULT/95 px-3 py-3 shadow-card backdrop-blur-md">
              <SearchBar
                value={search}
                onChange={setSearch}
                autoFocus={isSearchMode}
                placeholder="Search menu items"
              />
              <CategoryFilter active={category} onChange={setCategory} />
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 px-1">
              <p className="text-sm font-medium text-ink-500">
                {filtered.length} result{filtered.length !== 1 ? 's' : ''}
                {search ? ` for "${search}"` : ''}
              </p>
              <Link href="/cart" className="text-sm font-semibold text-brand-600 transition-colors hover:text-brand-700">
                {totalItems > 0 ? `Cart ${formatPrice(total)}` : 'Open cart'}
              </Link>
            </div>

            {filtered.length > 0 ? (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((item) => (
                  <MenuCard key={item.name} item={item} />
                ))}
              </div>
            ) : (
              <div className="mt-6 rounded-[24px] border border-dashed border-ink-200 bg-white px-6 py-16 text-center shadow-card">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-100">
                  <svg className="h-6 w-6 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                  </svg>
                </div>
                <h2 className="mt-4 text-lg font-bold text-ink-900">No items matched that search</h2>
                <p className="mt-1 text-sm text-ink-500">Try another keyword or switch categories.</p>
              </div>
            )}

            <div className="mt-6 xl:hidden">
              <CartSummaryPanel inline />
            </div>
          </div>

          <div className="hidden xl:block" />
        </div>
      </div>

      {totalItems > 0 && (
        <div className="fixed bottom-20 left-4 right-4 z-50 xl:hidden">
          <Link
            href="/cart"
            className="flex items-center justify-between rounded-2xl bg-brand-500 px-5 py-3.5 text-white shadow-float transition-colors hover:bg-brand-600"
          >
            <span className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 text-sm font-bold">
                {totalItems}
              </span>
              <span className="font-semibold">View cart</span>
            </span>
            <span className="text-base font-bold">{formatPrice(total)}</span>
          </Link>
        </div>
      )}

      {isMapPickerOpen && (
        <LocationMapPicker
          initialLocation={{
            fullAddress: customerInfo.address,
            latitude: customerInfo.latitude,
            longitude: customerInfo.longitude,
          }}
          restaurantLocation={restaurantLocation}
          onClose={() => setIsMapPickerOpen(false)}
          onConfirm={(location) => {
            setDetectedLocation(location);
            updateCustomerAddress(location.fullAddress || location.label, {
              latitude: location.latitude,
              longitude: location.longitude,
            });
            setLocationError('');
            setIsMapPickerOpen(false);
          }}
        />
      )}
    </div>
  );
}
