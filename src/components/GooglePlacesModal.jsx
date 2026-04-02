'use client';

import { useEffect, useRef, useState } from 'react';
import { useCart } from '../context/CartContext';
import { buildDeliveryQuoteFromDistance, calculateDistanceKm } from '../lib/delivery';

const KITCHEN = {
  latitude: Number(process.env.NEXT_PUBLIC_RESTAURANT_LATITUDE) || 5.636,
  longitude: Number(process.env.NEXT_PUBLIC_RESTAURANT_LONGITUDE) || -0.1634,
};

function calcDeliveryFeeFromCoords(lat, lng) {
  const km = calculateDistanceKm(KITCHEN, { latitude: lat, longitude: lng });
  if (km === null) return null;
  // Apply 1.3x road-distance factor
  return buildDeliveryQuoteFromDistance(km * 1.3);
}

export default function GooglePlacesModal({ isOpen, onClose }) {
  const { customerInfo, updateCustomerAddress } = useCart();
  const inputRef = useRef(null);
  const autocompleteRef = useRef(null);
  const scriptLoadedRef = useRef(false);
  const [status, setStatus] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [preview, setPreview] = useState(null); // { address, fee, label }

  useEffect(() => {
    if (!isOpen) {
      setStatus('');
      setPreview(null);
      return;
    }

    if (scriptLoadedRef.current && window.google) {
      initAutocomplete();
      return;
    }

    const existingScript = document.querySelector('[data-komis-places]');
    if (existingScript) {
      existingScript.addEventListener('load', initAutocomplete);
      return;
    }

    const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
    if (!key) {
      setStatus('Google Maps key not configured.');
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${key}&libraries=places`;
    script.async = true;
    script.dataset.komisPlaces = '1';
    script.onload = () => {
      scriptLoadedRef.current = true;
      initAutocomplete();
    };
    script.onerror = () => setStatus('Could not load Google Maps. Check your API key.');
    document.head.appendChild(script);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  function initAutocomplete() {
    if (!inputRef.current || !window.google?.maps?.places) return;

    autocompleteRef.current = new window.google.maps.places.Autocomplete(inputRef.current, {
      componentRestrictions: { country: 'gh' },
      types: ['geocode', 'establishment'],
      bounds: new window.google.maps.LatLngBounds(
        new window.google.maps.LatLng(5.45, -0.35),
        new window.google.maps.LatLng(5.75, -0.05),
      ),
      strictBounds: false,
    });

    autocompleteRef.current.addListener('place_changed', () => {
      const place = autocompleteRef.current.getPlace();

      if (!place.geometry?.location) {
        setStatus('Location not found. Try a more specific search.');
        return;
      }

      const lat = place.geometry.location.lat();
      const lng = place.geometry.location.lng();
      const address = place.formatted_address || place.name;
      const quote = calcDeliveryFeeFromCoords(lat, lng);

      setPreview({
        address,
        lat,
        lng,
        fee: quote?.fee ?? null,
        label: quote?.label ?? '',
      });
      setStatus('');
    });
  }

  function confirmSelection() {
    if (!preview) return;
    updateCustomerAddress(preview.address, {
      latitude: preview.lat,
      longitude: preview.lng,
    }, { confirmed: true, source: 'google_places' });
    onClose();
  }

  async function useCurrentLocation() {
    setIsLocating(true);
    setStatus('Getting your location...');
    setPreview(null);

    try {
      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
        }),
      );

      const { latitude: lat, longitude: lng } = pos.coords;
      const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
      let address = 'Current location';

      if (key) {
        try {
          const res = await fetch(
            `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${key}`,
          );
          const data = await res.json();
          address = data.results?.[0]?.formatted_address || address;
        } catch {
          // fallback to generic label
        }
      }

      const quote = calcDeliveryFeeFromCoords(lat, lng);
      setPreview({ address, lat, lng, fee: quote?.fee ?? null, label: quote?.label ?? '' });
      setStatus('');
    } catch {
      setStatus('Could not get location. Please search manually.');
    } finally {
      setIsLocating(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end bg-black/50 md:items-center md:justify-center"
      onClick={onClose}
    >
      <div
        className="w-full bg-white md:max-w-[480px] md:rounded-3xl rounded-t-3xl px-5 py-6 pb-10 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Handle */}
        <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-ink-200 md:hidden" />

        <h2 className="text-lg font-bold text-ink-900">Set delivery location</h2>
        <p className="mt-1 text-sm text-ink-500">We&apos;ll calculate your delivery fee from Komis</p>

        {/* Search input */}
        <div className="relative mt-4">
          <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2">
            <svg className="h-4 w-4 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
          </div>
          <input
            ref={inputRef}
            type="text"
            placeholder="Search area, street or landmark…"
            defaultValue={customerInfo?.address || ''}
            className="w-full rounded-2xl border border-ink-200 bg-surface-50 py-3.5 pl-10 pr-4 text-sm text-ink-900 placeholder-ink-400 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          />
        </div>

        {status && <p className="mt-2 text-xs font-medium text-brand-600">{status}</p>}

        {/* Delivery fee preview */}
        {preview && (
          <div className="mt-3 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Selected location</p>
            <p className="mt-1 text-sm font-medium text-ink-900 line-clamp-2">{preview.address}</p>
            {preview.fee !== null && (
              <p className="mt-1 text-sm font-semibold text-brand-600">
                Delivery fee: GH₵ {preview.fee} &middot; {preview.label}
              </p>
            )}
            <button
              type="button"
              onClick={confirmSelection}
              className="mt-3 w-full rounded-xl bg-brand-500 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-600"
            >
              Confirm this location
            </button>
          </div>
        )}

        {/* Current location button */}
        <button
          type="button"
          onClick={useCurrentLocation}
          disabled={isLocating}
          className="mt-3 flex w-full items-center justify-between rounded-2xl border border-ink-200 px-4 py-3 text-sm font-semibold text-ink-800 transition-colors hover:bg-surface-50 disabled:opacity-60"
        >
          <span className="flex items-center gap-2">
            <svg className="h-4 w-4 text-brand-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <circle cx="12" cy="12" r="3" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
            {isLocating ? 'Locating…' : 'Use my current location'}
          </span>
          {!isLocating && (
            <svg className="h-4 w-4 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            </svg>
          )}
        </button>

        {/* Current saved location */}
        {customerInfo?.address && !preview && (
          <div className="mt-3 rounded-2xl border border-ink-100 bg-surface-50 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Current location</p>
            <p className="mt-1 text-sm text-ink-700">{customerInfo.address}</p>
          </div>
        )}
      </div>
    </div>
  );
}
