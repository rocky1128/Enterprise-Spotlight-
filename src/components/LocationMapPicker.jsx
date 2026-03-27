'use client';

import { useEffect, useRef, useState } from 'react';
import { reverseGeocodeLocation } from '../lib/geocoding';

const LEAFLET_JS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const LEAFLET_CSS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const DEFAULT_CENTER = { latitude: 5.6037, longitude: -0.1870 };

let leafletAssetsPromise = null;

function loadLeafletAssets() {
  if (typeof window === 'undefined') {
    return Promise.resolve(null);
  }

  if (window.L) {
    return Promise.resolve(window.L);
  }

  if (!leafletAssetsPromise) {
    leafletAssetsPromise = new Promise((resolve, reject) => {
      const existingCss = document.querySelector(`link[href="${LEAFLET_CSS_URL}"]`);
      if (!existingCss) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = LEAFLET_CSS_URL;
        document.head.appendChild(link);
      }

      const existingScript = document.querySelector(`script[src="${LEAFLET_JS_URL}"]`);
      if (existingScript) {
        existingScript.addEventListener('load', () => resolve(window.L), { once: true });
        existingScript.addEventListener('error', () => reject(new Error('Could not load map tools.')), { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = LEAFLET_JS_URL;
      script.async = true;
      script.onload = () => resolve(window.L);
      script.onerror = () => reject(new Error('Could not load map tools.'));
      document.body.appendChild(script);
    });
  }

  return leafletAssetsPromise;
}

function toLatLng(location) {
  const latitude = Number(location?.latitude);
  const longitude = Number(location?.longitude);

  if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return null;
  }

  return { latitude, longitude };
}

export default function LocationMapPicker({ initialLocation, restaurantLocation, onClose, onConfirm }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const userMarkerRef = useRef(null);
  const storeMarkerRef = useRef(null);
  const [selectedPoint, setSelectedPoint] = useState(() => toLatLng(initialLocation));
  const [selectedAddress, setSelectedAddress] = useState(initialLocation?.fullAddress || initialLocation?.label || '');
  const [isResolving, setIsResolving] = useState(false);
  const [mapError, setMapError] = useState('');
  const centerPoint = toLatLng(initialLocation) || toLatLng(restaurantLocation) || DEFAULT_CENTER;

  useEffect(() => {
    let isMounted = true;

    loadLeafletAssets()
      .then((L) => {
        if (!isMounted || !mapContainerRef.current || !L || mapRef.current) {
          return;
        }

        const map = L.map(mapContainerRef.current, {
          zoomControl: true,
          attributionControl: true,
        }).setView([centerPoint.latitude, centerPoint.longitude], 14);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap contributors',
        }).addTo(map);

        if (restaurantLocation) {
          const storePoint = toLatLng(restaurantLocation);

          if (storePoint) {
            storeMarkerRef.current = L.circleMarker([storePoint.latitude, storePoint.longitude], {
              radius: 8,
              color: '#1A1A2E',
              weight: 2,
              fillColor: '#34C759',
              fillOpacity: 1,
            }).addTo(map).bindPopup('Komis Kenkey');
          }
        }

        if (selectedPoint) {
          userMarkerRef.current = L.circleMarker([selectedPoint.latitude, selectedPoint.longitude], {
            radius: 8,
            color: '#ffffff',
            weight: 3,
            fillColor: '#FF3B30',
            fillOpacity: 1,
          }).addTo(map);
        }

        map.on('click', async (event) => {
          const nextPoint = {
            latitude: event.latlng.lat,
            longitude: event.latlng.lng,
          };

          setSelectedPoint(nextPoint);
          setMapError('');
          setIsResolving(true);

          if (userMarkerRef.current) {
            userMarkerRef.current.setLatLng([nextPoint.latitude, nextPoint.longitude]);
          } else {
            userMarkerRef.current = L.circleMarker([nextPoint.latitude, nextPoint.longitude], {
              radius: 8,
              color: '#ffffff',
              weight: 3,
              fillColor: '#FF3B30',
              fillOpacity: 1,
            }).addTo(map);
          }

          try {
            const location = await reverseGeocodeLocation(nextPoint.latitude, nextPoint.longitude);
            if (isMounted) {
              setSelectedAddress(location.fullAddress || location.label);
            }
          } catch (error) {
            if (isMounted) {
              setMapError(error.message || 'We could not read that point on the map.');
            }
          } finally {
            if (isMounted) {
              setIsResolving(false);
            }
          }
        });

        mapRef.current = map;
      })
      .catch((error) => {
        if (isMounted) {
          setMapError(error.message || 'Could not load the map.');
        }
      });

    return () => {
      isMounted = false;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [centerPoint.latitude, centerPoint.longitude, restaurantLocation]);

  return (
    <div className="fixed inset-0 z-[70] bg-[#0B1020]/70 backdrop-blur-sm flex items-end md:items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white rounded-[28px] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EEF0F2] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#34C759] uppercase tracking-[0.18em]">Choose on map</p>
            <h3 className="text-lg font-bold text-[#1A1A2E] mt-1">Tap to drop your delivery pin</h3>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-full bg-[#F5F5F5] text-[#1A1A2E] text-sm font-semibold leading-none">
            X
          </button>
        </div>

        <div ref={mapContainerRef} className="h-[320px] w-full bg-[#F5F5F5]" />

        <div className="px-5 py-4 space-y-3">
          <div className="rounded-2xl bg-[#F7FAF8] border border-[#E7ECEA] p-4">
            <p className="text-xs font-semibold text-[#8E8E93] uppercase tracking-wide">Selected address</p>
            <p className="text-sm text-[#1A1A2E] mt-1">
              {selectedAddress || 'Tap anywhere on the map to choose a delivery point.'}
            </p>
            {selectedPoint && (
              <p className="text-[11px] text-[#8E8E93] mt-2">
                {selectedPoint.latitude.toFixed(5)}, {selectedPoint.longitude.toFixed(5)}
              </p>
            )}
          </div>

          {mapError && (
            <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-[#FF3B30]">
              {mapError}
            </div>
          )}

          <div className="flex flex-wrap gap-3 justify-end">
            <button onClick={onClose} className="btn-outline !px-5 !py-3">
              Cancel
            </button>
            <button
              onClick={() => onConfirm({
                fullAddress: selectedAddress,
                label: selectedAddress,
                latitude: selectedPoint?.latitude,
                longitude: selectedPoint?.longitude,
              })}
              disabled={!selectedPoint || !selectedAddress || isResolving}
              className="btn-green !px-5 !py-3"
            >
              {isResolving ? 'Reading address...' : 'Use this location'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
