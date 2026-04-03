'use client';

import { useEffect, useState } from 'react';
import { useCart } from '../context/CartContext';
import { buildDeliveryQuoteFromDistance, calculateDistanceKm } from '../lib/delivery';
import { detectCurrentLocationAddress } from '../lib/current-location';
import { resolveAddressSuggestion, searchAddressSuggestions } from '../lib/geocoding';

const KITCHEN = {
  latitude: Number(process.env.NEXT_PUBLIC_RESTAURANT_LATITUDE) || 5.636,
  longitude: Number(process.env.NEXT_PUBLIC_RESTAURANT_LONGITUDE) || -0.1634,
};

function calcDeliveryFeeFromCoords(lat, lng) {
  const km = calculateDistanceKm(KITCHEN, { latitude: lat, longitude: lng });
  if (km === null) return null;
  return buildDeliveryQuoteFromDistance(km * 1.3);
}

export default function GooglePlacesModal({ isOpen, onClose }) {
  const { customerInfo, updateCustomerAddress } = useCart();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [searchError, setSearchError] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [isLocating, setIsLocating] = useState(false);
  const [preview, setPreview] = useState(null);
  const [hasTypedQuery, setHasTypedQuery] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setStatus('');
      setSearchError('');
      setSuggestions([]);
      setPreview(null);
      setHasTypedQuery(false);
      return;
    }

    setQuery(customerInfo?.address || '');
    setStatus('');
    setSearchError('');
    setSuggestions([]);
    setPreview(null);
    setHasTypedQuery(false);
  }, [customerInfo?.address, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const trimmedQuery = query.trim();

    if (!hasTypedQuery || trimmedQuery.length < 3) {
      setIsSearching(false);
      setSuggestions([]);
      setSearchError('');
      return undefined;
    }

    let cancelled = false;
    const timeoutId = window.setTimeout(async () => {
      try {
        setIsSearching(true);
        setSearchError('');
        const results = await searchAddressSuggestions(trimmedQuery);

        if (cancelled) return;

        setSuggestions(results);

        if (results.length === 0) {
          setSearchError('No matching addresses found. Try a nearby landmark or area name.');
        }
      } catch {
        if (!cancelled) {
          setSuggestions([]);
          setSearchError('Could not load address suggestions right now.');
        }
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [hasTypedQuery, isOpen, query]);

  async function selectSuggestion(suggestion) {
    if (!suggestion) return;

    setIsSearching(true);
    setStatus('Loading location details...');
    setSearchError('');

    try {
      const resolvedSuggestion = await resolveAddressSuggestion(suggestion);
      const address = resolvedSuggestion.fullAddress || resolvedSuggestion.label;
      const quote = calcDeliveryFeeFromCoords(resolvedSuggestion.latitude, resolvedSuggestion.longitude);

      setQuery(address);
      setPreview({
        address,
        lat: resolvedSuggestion.latitude,
        lng: resolvedSuggestion.longitude,
        fee: quote?.fee ?? null,
        label: quote?.label ?? '',
      });
      setSuggestions([]);
      setStatus('');
      setHasTypedQuery(false);
    } catch {
      setSearchError('Could not load that address right now.');
      setStatus('');
    } finally {
      setIsSearching(false);
    }
  }

  function confirmSelection() {
    if (!preview) return;

    updateCustomerAddress(preview.address, {
      latitude: preview.lat,
      longitude: preview.lng,
    }, { confirmed: true, source: 'address_search' });

    onClose();
  }

  async function useCurrentLocation() {
    setIsLocating(true);
    setStatus('Finding your location...');
    setSearchError('');
    setPreview(null);

    try {
      const location = await detectCurrentLocationAddress({
        targetAccuracy: 50,
        minimumAcceptedAccuracy: 200,
        timeoutMs: 15000,
        onProgress: ({ accuracy }) => {
          setStatus(accuracy <= 50 ? 'Finalizing your location...' : `Improving accuracy (${accuracy}m)...`);
        },
      });

      const address = location.fullAddress || location.label || 'Current location';
      const quote = calcDeliveryFeeFromCoords(location.latitude, location.longitude);

      setQuery(address);
      setSuggestions([]);
      setPreview({
        address,
        lat: location.latitude,
        lng: location.longitude,
        fee: quote?.fee ?? null,
        label: quote?.label ?? '',
      });
      setStatus('');
      setHasTypedQuery(false);
    } catch (error) {
      setStatus(error?.message || 'Could not get location. Please search manually.');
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
        className="w-full rounded-t-3xl bg-white px-5 py-6 pb-10 shadow-2xl md:max-w-[480px] md:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-ink-200 md:hidden" />

        <h2 className="text-lg font-bold text-ink-900">Set delivery location</h2>
        <p className="mt-1 text-sm text-ink-500">Search for your address and we&apos;ll estimate the delivery fee.</p>

        <div className="relative mt-4">
          <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2">
            <svg className="h-4 w-4 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
          </div>
          <input
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPreview(null);
              setStatus('');
              setSearchError('');
              setHasTypedQuery(true);
            }}
            placeholder="Search area, street or landmark..."
            className="w-full rounded-2xl border border-ink-200 bg-surface-50 py-3.5 pl-10 pr-4 text-sm text-ink-900 placeholder-ink-400 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          />
        </div>

        {status && <p className="mt-2 text-xs font-medium text-brand-600">{status}</p>}
        {!status && searchError && <p className="mt-2 text-xs font-medium text-brand-600">{searchError}</p>}

        {!preview && (isSearching || suggestions.length > 0) && (
          <div className="mt-3 overflow-hidden rounded-2xl border border-ink-100 bg-white">
            {isSearching && (
              <div className="px-4 py-3 text-sm text-ink-500">Searching addresses...</div>
            )}
            {!isSearching && suggestions.map((suggestion) => (
              <button
                key={suggestion.id}
                type="button"
                onClick={() => selectSuggestion(suggestion)}
                className="flex w-full flex-col gap-0.5 border-t border-ink-100 px-4 py-3 text-left first:border-t-0 hover:bg-surface-50"
              >
                <span className="text-sm font-semibold text-ink-900">{suggestion.label}</span>
                <span className="text-xs text-ink-500">{suggestion.fullAddress}</span>
              </button>
            ))}
          </div>
        )}

        {preview && (
          <div className="mt-3 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Selected location</p>
            <p className="mt-1 line-clamp-2 text-sm font-medium text-ink-900">{preview.address}</p>
            {preview.fee !== null && (
              <p className="mt-1 text-sm font-semibold text-brand-600">
                Delivery fee: GHS {preview.fee} &middot; {preview.label}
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
            {isLocating ? 'Locating...' : 'Use my current location'}
          </span>
          {!isLocating && (
            <svg className="h-4 w-4 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            </svg>
          )}
        </button>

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
