'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import LocationMapPicker from './LocationMapPicker';
import { detectCurrentLocationAddress } from '../lib/current-location';
import { useRoutePrefetch } from '../hooks/useRoutePrefetch';

function LocationActionSheet({ onClose, onUseCurrentLocation, onOpenMap, isLocating, locationStatus, locationError }) {
  return (
    <div className="fixed inset-0 z-[65] flex items-end bg-black/40 p-4 md:hidden">
      <div className="w-full rounded-[28px] bg-white p-4 shadow-float animate-slide-up">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-400">Delivery location</p>
            <p className="mt-1 text-base font-bold text-ink-900">Update your address</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-100 text-ink-700"
            aria-label="Close location options"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="mt-4 space-y-2">
          <button
            type="button"
            onClick={onUseCurrentLocation}
            disabled={isLocating}
            className="flex w-full items-center justify-between rounded-2xl bg-brand-500 px-4 py-3 text-left text-sm font-semibold text-white disabled:opacity-60"
          >
            <span>{isLocating ? 'Locating...' : 'Use my current location'}</span>
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9 9 0 100-18 9 9 0 000 18zm0-13.5v4.5l3 1.5" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onOpenMap}
            className="flex w-full items-center justify-between rounded-2xl border border-ink-200 px-4 py-3 text-left text-sm font-semibold text-ink-800"
          >
            <span>Pin on map</span>
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-4.35-6-10a6 6 0 1112 0c0 5.65-6 10-6 10z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 11.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" />
            </svg>
          </button>
        </div>

        {locationError && <p className="mt-3 text-xs text-brand-600">{locationError}</p>}
        {!locationError && locationStatus && <p className="mt-3 text-xs text-ink-500">{locationStatus}</p>}
      </div>
    </div>
  );
}

export default function Header() {
  const {
    totalItems,
    customerInfo,
    updateCustomerAddress,
    detectedLocation,
    setDetectedLocation,
    restaurantLocation,
  } = useCart();
  const { isAuthenticated, profile } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const pathname = usePathname();
  const [isLocationMenuOpen, setIsLocationMenuOpen] = useState(false);
  const [isLocationSheetOpen, setIsLocationSheetOpen] = useState(false);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationStatus, setLocationStatus] = useState('');
  const [locationError, setLocationError] = useState('');
  const locationMenuRef = useRef(null);
  const isAuthPage = pathname.startsWith('/auth');

  useRoutePrefetch(isAuthenticated
    ? ['/', '/menu', '/track', '/cart', '/profile', '/checkout']
    : ['/', '/menu', '/track', '/cart', '/auth/login']);

  const navLinks = [
    { href: '/', label: 'Home' },
    { href: '/menu', label: 'Menu' },
    { href: '/track', label: 'Track Order' },
  ];

  const activeDeliveryAddress = customerInfo.address || detectedLocation?.fullAddress || '';
  const activeDeliveryLabel = useMemo(() => {
    if (
      detectedLocation?.fullAddress
      && activeDeliveryAddress
      && detectedLocation.fullAddress === activeDeliveryAddress
    ) {
      return detectedLocation.label;
    }

    return activeDeliveryAddress;
  }, [activeDeliveryAddress, detectedLocation]);

  const locationLabel = activeDeliveryLabel || 'Set location';

  useEffect(() => {
    if (!isLocationMenuOpen) return undefined;

    const handleClickAway = (event) => {
      if (!locationMenuRef.current?.contains(event.target)) {
        setIsLocationMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickAway);
    return () => document.removeEventListener('mousedown', handleClickAway);
  }, [isLocationMenuOpen]);

  const handleUseCurrentLocation = async () => {
    setIsLocating(true);
    setLocationError('');
    setLocationStatus('Finding your location...');

    try {
      const location = await detectCurrentLocationAddress({
        targetAccuracy: 50,
        minimumAcceptedAccuracy: 200,
        timeoutMs: 15000,
        onProgress: ({ accuracy }) => {
          setLocationStatus(accuracy <= 50 ? 'Finalizing your location...' : `Improving accuracy (${accuracy}m)...`);
        },
      });

      setDetectedLocation(location);
      updateCustomerAddress(location.fullAddress || location.label, {
        latitude: location.latitude,
        longitude: location.longitude,
      });
      setLocationStatus('Location updated');
      setIsLocationMenuOpen(false);
      setIsLocationSheetOpen(false);
    } catch (error) {
      setLocationError(error.message || 'We could not detect your location.');
      setLocationStatus('');
    } finally {
      setIsLocating(false);
    }
  };

  const handleOpenMapPicker = () => {
    setIsLocationMenuOpen(false);
    setIsLocationSheetOpen(false);
    setIsMapPickerOpen(true);
  };

  if (isAuthPage) return null;

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-ink-200/70 bg-white/95 backdrop-blur-md shadow-header">
        <div className="mx-auto flex h-[var(--site-header-height)] max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
          <Link href="/" className="group flex min-w-0 items-center gap-2 sm:gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl shrink-0 ring-1 ring-black/[0.04]">
              <Image
                src="/images/komis.png"
                alt="Komis Kenkey logo"
                width={36}
                height={36}
                className="h-full w-full object-contain"
                priority
              />
            </div>
            <span className="max-w-[118px] truncate text-sm font-bold tracking-tight text-ink-900 transition-colors group-hover:text-brand-600 sm:max-w-none sm:text-md">
              Komis Kenkey
            </span>
          </Link>

          <nav className="hidden flex-1 items-center justify-center gap-1 md:flex">
            {navLinks.map((link) => {
              const isActive = link.href === '/'
                ? pathname === '/'
                : link.href === '/menu'
                  ? pathname.startsWith('/menu') || pathname.startsWith('/search')
                  : pathname.startsWith(link.href);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`rounded-xl px-4 py-2 text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-ink-900 text-white shadow-btn'
                      : 'text-ink-500 hover:bg-white/60 hover:text-ink-900'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <div ref={locationMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setLocationError('');
                  setLocationStatus('');

                  if (window.innerWidth < 768) {
                    setIsLocationSheetOpen(true);
                    return;
                  }

                  setIsLocationMenuOpen((current) => !current);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-ink-200 bg-[#f6f4f1] px-2.5 text-[13px] font-medium text-ink-700 transition-colors hover:bg-[#efebe6] sm:px-3"
                aria-label="Update delivery location"
              >
                <svg className="h-4 w-4 shrink-0 text-[#D93025]" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-4.35-6-10a6 6 0 1112 0c0 5.65-6 10-6 10z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 11.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" />
                </svg>
                <span className="hidden max-w-[150px] truncate md:block">{locationLabel}</span>
                <svg className="hidden h-4 w-4 text-ink-400 md:block" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 9l-7.5 7.5L4.5 9" />
                </svg>
              </button>

              {isLocationMenuOpen && (
                <div
                  className="fixed right-4 z-[9999] w-[280px] rounded-2xl border border-ink-200 bg-white p-4 shadow-float sm:absolute sm:right-0 sm:w-[260px]"
                  style={{ top: locationMenuRef.current ? locationMenuRef.current.getBoundingClientRect().bottom + 8 + 'px' : '68px' }}
                >
                  <p className="px-1 text-xs font-semibold uppercase tracking-[0.18em] text-ink-400">Delivery location</p>
                  <p className="mt-2 truncate px-1 text-sm font-semibold text-ink-900">{locationLabel}</p>
                  <div className="mt-3 space-y-2">
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      disabled={isLocating}
                      className="flex w-full items-center justify-between rounded-xl bg-brand-500 px-3 py-3 text-left text-sm font-semibold text-white disabled:opacity-60 transition-colors hover:bg-brand-600"
                    >
                      <span>{isLocating ? 'Locating...' : 'Use my current location'}</span>
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9 9 0 100-18 9 9 0 000 18zm0-13.5v4.5l3 1.5" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenMapPicker}
                      className="flex w-full items-center justify-between rounded-xl border border-ink-200 px-3 py-3 text-left text-sm font-semibold text-ink-800 transition-colors hover:bg-surface-50"
                    >
                      <span>Pin on map</span>
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-4.35-6-10a6 6 0 1112 0c0 5.65-6 10-6 10z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 11.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsLocationMenuOpen(false);
                        window.location.href = '/checkout';
                      }}
                      className="flex w-full items-center justify-between rounded-xl border border-ink-200 px-3 py-3 text-left text-sm font-semibold text-ink-800 transition-colors hover:bg-surface-50"
                    >
                      <span>Search address</span>
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                      </svg>
                    </button>
                  </div>
                  {locationError && <p className="mt-3 px-1 text-xs text-brand-600">{locationError}</p>}
                  {!locationError && locationStatus && <p className="mt-3 px-1 text-xs text-ink-500">{locationStatus}</p>}
                </div>
              )}
            </div>

            {/* Dark mode toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-ink-200 bg-white text-ink-700 transition-colors hover:bg-surface-100 active:scale-95"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
                </svg>
              ) : (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
                </svg>
              )}
            </button>

            <Link
              href="/cart"
              className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-white shadow-btn-green transition-all duration-150 hover:bg-brand-600 active:scale-95"
              aria-label="Cart"
            >
              <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
              </svg>
              {totalItems > 0 && (
                <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ink-900 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                  {totalItems}
                </span>
              )}
            </Link>

            {isAuthenticated ? (
              <Link
                href="/profile"
                className="flex items-center gap-2 rounded-xl bg-white py-1.5 pl-1.5 pr-3 shadow-btn ring-1 ring-black/[0.04] transition-colors hover:bg-surface-50"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 to-brand-600 shrink-0">
                  <span className="text-xs font-bold text-white">
                    {(profile?.full_name || 'U')[0].toUpperCase()}
                  </span>
                </div>
                <span className="hidden max-w-[80px] truncate text-xs font-semibold text-ink-900 sm:block">
                  {profile?.full_name?.split(' ')[0] || 'Account'}
                </span>
              </Link>
            ) : (
              <Link
                href="/auth/login"
                className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-ink-900 shadow-btn ring-1 ring-black/[0.04] transition-colors hover:bg-surface-50 sm:px-4 sm:text-sm"
              >
                Log in
              </Link>
            )}
          </div>
        </div>
      </header>

      {isLocationSheetOpen && (
        <LocationActionSheet
          onClose={() => setIsLocationSheetOpen(false)}
          onUseCurrentLocation={handleUseCurrentLocation}
          onOpenMap={handleOpenMapPicker}
          isLocating={isLocating}
          locationStatus={locationStatus}
          locationError={locationError}
        />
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
            setLocationStatus('Location updated');
            setIsMapPickerOpen(false);
          }}
        />
      )}
    </>
  );
}
