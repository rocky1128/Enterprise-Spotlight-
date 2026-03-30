'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { getAtlasProxyBaseUrl, getAtlasTileset } from '../lib/atlas';
import { reverseGeocodeLocation } from '../lib/geocoding';

const MAPLIBRE_JS_URL = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js';
const MAPLIBRE_CSS_URL = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css';
const DEFAULT_CENTER = { latitude: 5.6037, longitude: -0.1870 };
const EMPTY_ROUTE_GEOJSON = {
  type: 'Feature',
  properties: {},
  geometry: { type: 'LineString', coordinates: [] },
};

let mapAssetsPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') { resolve(); return; }
      existing.addEventListener('load', resolve, { once: true });
      existing.addEventListener('error', () => reject(new Error('Could not load map tools.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => { script.dataset.loaded = 'true'; resolve(); };
    script.onerror = () => reject(new Error('Could not load map tools.'));
    document.body.appendChild(script);
  });
}

function loadMapAssets() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.maplibregl) return Promise.resolve({ maplibregl: window.maplibregl });

  if (!mapAssetsPromise) {
    mapAssetsPromise = new Promise((resolve, reject) => {
      if (!document.querySelector(`link[href="${MAPLIBRE_CSS_URL}"]`)) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = MAPLIBRE_CSS_URL;
        document.head.appendChild(link);
      }
      loadScript(MAPLIBRE_JS_URL)
        .then(() => resolve({ maplibregl: window.maplibregl }))
        .catch(reject);
    });
  }
  return mapAssetsPromise;
}

function toLatLng(location) {
  const lat = Number(location?.latitude);
  const lng = Number(location?.longitude);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  return { latitude: lat, longitude: lng };
}

function createMarkerElement(color, border) {
  const el = document.createElement('div');
  el.style.cssText = `width:18px;height:18px;border-radius:999px;background:${color};border:3px solid ${border};box-shadow:0 6px 18px rgba(11,16,32,0.18);cursor:pointer;`;
  return el;
}

/**
 * OpenStreetMap raster style — always works, no API key needed.
 */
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

/**
 * Atlas vector style — only used when Atlas server is confirmed reachable.
 * Built following the Atlas SDK reference:
 * https://github.com/Augani/atlas/blob/main/website/docs/sdk/javascript.md
 */
function buildAtlasStyle(atlasBaseUrl, tileset) {
  return {
    version: 8,
    glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
    sprite: 'https://protomaps.github.io/basemaps-assets/sprites/v4/light',
    sources: {
      atlas: {
        type: 'vector',
        url: `${atlasBaseUrl}/v1/tiles/${tileset}/tilejson.json`,
      },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#f8f4f0' } },
      { id: 'water', type: 'fill', source: 'atlas', 'source-layer': 'water', paint: { 'fill-color': '#a8d8ea' } },
      { id: 'buildings', type: 'fill', source: 'atlas', 'source-layer': 'buildings', paint: { 'fill-color': '#e8e0d8', 'fill-opacity': 0.8 } },
      { id: 'roads-minor', type: 'line', source: 'atlas', 'source-layer': 'roads', filter: ['!=', ['get', 'highway'], 'primary'], paint: { 'line-color': '#ffffff', 'line-width': 1.5 } },
      { id: 'roads-major', type: 'line', source: 'atlas', 'source-layer': 'roads', filter: ['==', ['get', 'highway'], 'primary'], paint: { 'line-color': '#ffffff', 'line-width': 3 } },
      { id: 'labels', type: 'symbol', source: 'atlas', 'source-layer': 'places', layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 } },
    ],
  };
}

/**
 * Check if Atlas is reachable (with a fast timeout).
 * If it is, return the Atlas style. Otherwise return OSM style.
 */
async function resolveMapStyle() {
  const atlasBaseUrl = getAtlasProxyBaseUrl();
  const tileset = getAtlasTileset();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const response = await fetch(`${atlasBaseUrl}/tiles/${tileset}/tilejson.json`, {
      signal: controller.signal,
      cache: 'no-store',
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      return buildAtlasStyle(atlasBaseUrl, tileset);
    }
  } catch {
    // Atlas unreachable — fall through
  }

  return buildOsmStyle();
}

async function fetchRoutePreview(origin, destination) {
  try {
    const response = await fetch(`${getAtlasProxyBaseUrl()}/route`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: { lat: origin.latitude, lon: origin.longitude },
        destination: { lat: destination.latitude, lon: destination.longitude },
        profile: 'car',
      }),
    });
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
}

function updateRouteSource(map, geometry) {
  const source = map.getSource('delivery-route');
  if (!source) return;
  source.setData(geometry
    ? { type: 'Feature', properties: {}, geometry }
    : EMPTY_ROUTE_GEOJSON);
}

export default function LocationMapPicker({ initialLocation, restaurantLocation, onClose, onConfirm }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const maplibreRef = useRef(null);
  const userMarkerRef = useRef(null);
  const storeMarkerRef = useRef(null);
  const isMountedRef = useRef(true);
  const [selectedPoint, setSelectedPoint] = useState(() => toLatLng(initialLocation));
  const [selectedAddress, setSelectedAddress] = useState(initialLocation?.fullAddress || initialLocation?.label || '');
  const [routeMeta, setRouteMeta] = useState(null);
  const [isResolving, setIsResolving] = useState(false);
  const [isLocatingOnMap, setIsLocatingOnMap] = useState(false);
  const [mapError, setMapError] = useState('');
  const [mapReady, setMapReady] = useState(false);
  const centerPoint = toLatLng(initialLocation) || toLatLng(restaurantLocation) || DEFAULT_CENTER;

  /**
   * Drop a pin, reverse-geocode, and optionally show the route.
   */
  const handlePinDrop = useCallback(async (nextPoint) => {
    const map = mapRef.current;
    const maplibregl = maplibreRef.current;
    if (!map || !maplibregl || !isMountedRef.current) return;

    const storePoint = toLatLng(restaurantLocation);

    setSelectedPoint(nextPoint);
    setSelectedAddress('Reading address...');
    setRouteMeta(null);
    setMapError('');
    setIsResolving(true);

    // Place or move the pin
    if (userMarkerRef.current) {
      userMarkerRef.current.setLngLat([nextPoint.longitude, nextPoint.latitude]);
    } else {
      userMarkerRef.current = new maplibregl.Marker({ element: createMarkerElement('#FF3B30', '#ffffff') })
        .setLngLat([nextPoint.longitude, nextPoint.latitude])
        .addTo(map);
    }

    // Reverse geocode + optional route fetch in parallel
    const [addressResult, routeResult] = await Promise.allSettled([
      reverseGeocodeLocation(nextPoint.latitude, nextPoint.longitude),
      storePoint ? fetchRoutePreview(storePoint, nextPoint) : Promise.resolve(null),
    ]);

    if (!isMountedRef.current) return;

    if (addressResult.status === 'fulfilled' && addressResult.value) {
      setSelectedAddress(addressResult.value.fullAddress || addressResult.value.label);
    } else {
      setSelectedAddress(`${nextPoint.latitude.toFixed(5)}, ${nextPoint.longitude.toFixed(5)}`);
    }

    if (routeResult.status === 'fulfilled' && routeResult.value?.geometry) {
      updateRouteSource(map, routeResult.value.geometry);
      setRouteMeta({
        distanceKm: Number(routeResult.value.distance_m ?? 0) / 1000,
        durationMinutes: Number(routeResult.value.duration_s ?? 0) / 60,
      });

      const bounds = new maplibregl.LngLatBounds(
        [nextPoint.longitude, nextPoint.latitude],
        [nextPoint.longitude, nextPoint.latitude],
      );
      if (storePoint) bounds.extend([storePoint.longitude, storePoint.latitude]);
      map.fitBounds(bounds, { padding: 60, duration: 800, maxZoom: 15 });
    } else {
      updateRouteSource(map, null);
    }

    setIsResolving(false);
  }, [restaurantLocation]);

  /**
   * "My location" — detect GPS, fly to it, drop a pin.
   */
  const handleLocateOnMap = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMapError('Geolocation is not supported by your browser.');
      return;
    }

    setIsLocatingOnMap(true);
    setMapError('');

    // Use watchPosition instead of getCurrentPosition for better accuracy
    let bestPosition = null;
    let settled = false;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        // Keep the most accurate reading
        if (!bestPosition || position.coords.accuracy < bestPosition.coords.accuracy) {
          bestPosition = position;
        }

        // Accept if accuracy is decent (under 100m) or if it's the best we've got after a few readings
        if (position.coords.accuracy <= 100 || bestPosition) {
          if (settled) return;
          settled = true;
          navigator.geolocation.clearWatch(watchId);

          const point = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          };

          if (!isMountedRef.current) return;
          setIsLocatingOnMap(false);

          if (mapRef.current) {
            mapRef.current.flyTo({
              center: [point.longitude, point.latitude],
              zoom: 16,
              duration: 1200,
            });
          }

          handlePinDrop(point);
        }
      },
      (error) => {
        if (settled) return;
        settled = true;
        navigator.geolocation.clearWatch(watchId);

        // If we got at least one reading before the error, use it
        if (bestPosition) {
          const point = {
            latitude: bestPosition.coords.latitude,
            longitude: bestPosition.coords.longitude,
          };

          if (!isMountedRef.current) return;
          setIsLocatingOnMap(false);

          if (mapRef.current) {
            mapRef.current.flyTo({ center: [point.longitude, point.latitude], zoom: 16, duration: 1200 });
          }

          handlePinDrop(point);
          return;
        }

        if (!isMountedRef.current) return;
        setIsLocatingOnMap(false);

        if (error.code === 1) {
          setMapError('Location access denied. Please allow location permissions in your browser settings and try again.');
        } else if (error.code === 3) {
          setMapError('Location request timed out. Please try again or tap the map to place your pin.');
        } else {
          setMapError('Could not detect your location. Please tap the map to place your pin.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 60000,
      },
    );

    // Safety timeout — use whatever we have after 10 seconds
    setTimeout(() => {
      if (settled) return;
      settled = true;
      navigator.geolocation.clearWatch(watchId);

      if (bestPosition) {
        const point = {
          latitude: bestPosition.coords.latitude,
          longitude: bestPosition.coords.longitude,
        };

        if (!isMountedRef.current) return;
        setIsLocatingOnMap(false);

        if (mapRef.current) {
          mapRef.current.flyTo({ center: [point.longitude, point.latitude], zoom: 16, duration: 1200 });
        }

        handlePinDrop(point);
      } else {
        if (!isMountedRef.current) return;
        setIsLocatingOnMap(false);
        setMapError('Could not detect your location in time. Please tap the map to place your pin.');
      }
    }, 10000);
  }, [handlePinDrop]);

  /**
   * Initialize the map.
   */
  useEffect(() => {
    isMountedRef.current = true;

    loadMapAssets()
      .then(async ({ maplibregl }) => {
        if (!isMountedRef.current || !mapContainerRef.current || !maplibregl || mapRef.current) return;
        maplibreRef.current = maplibregl;

        // Resolve tiles: try Atlas first (3s timeout), fallback to OSM
        const style = await resolveMapStyle();
        if (!isMountedRef.current || !mapContainerRef.current) return;

        const map = new maplibregl.Map({
          container: mapContainerRef.current,
          style,
          center: [centerPoint.longitude, centerPoint.latitude],
          zoom: 14,
        });

        map.addControl(new maplibregl.NavigationControl(), 'top-right');

        map.on('load', () => {
          if (!isMountedRef.current) return;

          // Route overlay layer
          map.addSource('delivery-route', { type: 'geojson', data: EMPTY_ROUTE_GEOJSON });
          map.addLayer({
            id: 'delivery-route-line',
            type: 'line',
            source: 'delivery-route',
            paint: { 'line-color': '#34C759', 'line-width': 5, 'line-opacity': 0.9 },
          });

          // Restaurant marker (green)
          const storePoint = toLatLng(restaurantLocation);
          if (storePoint) {
            storeMarkerRef.current = new maplibregl.Marker({ element: createMarkerElement('#34C759', '#1A1A2E') })
              .setLngLat([storePoint.longitude, storePoint.latitude])
              .setPopup(new maplibregl.Popup({ offset: 12 }).setText('Komis Kenkey'))
              .addTo(map);
          }

          // If there's already a selected point, show its marker
          if (selectedPoint) {
            userMarkerRef.current = new maplibregl.Marker({ element: createMarkerElement('#FF3B30', '#ffffff') })
              .setLngLat([selectedPoint.longitude, selectedPoint.latitude])
              .addTo(map);
          }

          setMapReady(true);
        });

        // Click to drop pin
        map.on('click', (event) => {
          handlePinDrop({
            latitude: event.lngLat.lat,
            longitude: event.lngLat.lng,
          });
        });

        mapRef.current = map;
      })
      .catch((error) => {
        if (isMountedRef.current) {
          setMapError(error.message || 'Could not load the map.');
        }
      });

    return () => {
      isMountedRef.current = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [centerPoint.latitude, centerPoint.longitude, restaurantLocation, handlePinDrop]);

  return (
    <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex items-end md:items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-float overflow-hidden animate-scale-in">
        {/* Header */}
        <div className="px-5 py-4 border-b border-ink-100 flex items-start justify-between gap-4">
          <div>
            <p className="section-label">Delivery map</p>
            <h3 className="text-lg font-bold text-ink-900 mt-1 tracking-tight">Tap to drop your delivery pin</h3>
            <p className="text-xs text-ink-500 mt-1">We use the pin to calculate an accurate delivery fee.</p>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-xl bg-surface-100 text-ink-900 flex items-center justify-center hover:bg-surface-200 transition-colors ring-1 ring-ink-200/40">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Map container */}
        <div className="relative">
          <div ref={mapContainerRef} className="h-[360px] w-full bg-surface-100" />

          {/* Loading state */}
          {!mapReady && !mapError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface-100">
              <div className="w-8 h-8 spinner" />
              <p className="mt-3 text-sm text-ink-500 font-medium">Loading map...</p>
            </div>
          )}

          {/* My Location button */}
          <button
            type="button"
            onClick={handleLocateOnMap}
            disabled={isLocatingOnMap || !mapReady}
            className="absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 shadow-card border border-ink-200/60 transition-colors hover:bg-surface-50 disabled:opacity-60"
          >
            {isLocatingOnMap ? (
              <>
                <div className="w-4 h-4 border-2 border-ink-300 border-t-ink-700 rounded-full animate-spin" />
                Detecting location...
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <circle cx="12" cy="12" r="3" />
                  <line x1="12" y1="2" x2="12" y2="6" />
                  <line x1="12" y1="18" x2="12" y2="22" />
                  <line x1="2" y1="12" x2="6" y2="12" />
                  <line x1="18" y1="12" x2="22" y2="12" />
                </svg>
                Use my location
              </>
            )}
          </button>
        </div>

        {/* Address info + actions */}
        <div className="px-5 py-4 space-y-3">
          <div className="rounded-xl bg-brand-50/50 border border-brand-200/40 p-4">
            <p className="text-2xs font-semibold text-ink-500 uppercase tracking-wider">Selected address</p>
            <p className="text-sm text-ink-900 mt-1">
              {selectedAddress || 'Tap anywhere on the map to choose a delivery point.'}
            </p>
            {routeMeta && (
              <p className="text-2xs text-brand-600 mt-2 font-medium">
                Route: {routeMeta.distanceKm.toFixed(1)} km, about {Math.max(1, Math.round(routeMeta.durationMinutes))} min
              </p>
            )}
            {selectedPoint && (
              <p className="text-2xs text-ink-400 mt-2 tabular-nums">
                {selectedPoint.latitude.toFixed(5)}, {selectedPoint.longitude.toFixed(5)}
              </p>
            )}
          </div>

          {mapError && <div className="alert-error">{mapError}</div>}

          <div className="flex flex-wrap gap-3 justify-end">
            <button onClick={onClose} className="btn-outline !px-5 !py-3">Cancel</button>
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
