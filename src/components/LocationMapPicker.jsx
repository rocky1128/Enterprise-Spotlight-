'use client';

import { useEffect, useRef, useState } from 'react';
import { getAtlasProxyBaseUrl, getAtlasTileset } from '../lib/atlas';
import { reverseGeocodeLocation } from '../lib/geocoding';

const MAPLIBRE_JS_URL = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js';
const MAPLIBRE_CSS_URL = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css';
const PROTOMAPS_JS_URL = 'https://unpkg.com/@protomaps/basemaps/dist/basemaps.js';
const DEFAULT_CENTER = { latitude: 5.6037, longitude: -0.1870 };
const EMPTY_ROUTE_GEOJSON = {
  type: 'Feature',
  properties: {},
  geometry: {
    type: 'LineString',
    coordinates: [],
  },
};

let atlasMapAssetsPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existingScript = document.querySelector(`script[src="${src}"]`);

    if (existingScript) {
      if (existingScript.dataset.loaded === 'true') {
        resolve();
        return;
      }

      existingScript.addEventListener('load', resolve, { once: true });
      existingScript.addEventListener('error', () => reject(new Error('Could not load map tools.')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => reject(new Error('Could not load map tools.'));
    document.body.appendChild(script);
  });
}

function loadAtlasMapAssets() {
  if (typeof window === 'undefined') {
    return Promise.resolve(null);
  }

  if (window.maplibregl && window.protomapsBasemaps) {
    return Promise.resolve({
      maplibregl: window.maplibregl,
      basemaps: window.protomapsBasemaps,
    });
  }

  if (!atlasMapAssetsPromise) {
    atlasMapAssetsPromise = new Promise((resolve, reject) => {
      const existingCss = document.querySelector(`link[href="${MAPLIBRE_CSS_URL}"]`);

      if (!existingCss) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = MAPLIBRE_CSS_URL;
        document.head.appendChild(link);
      }

      Promise.all([
        loadScript(MAPLIBRE_JS_URL),
        loadScript(PROTOMAPS_JS_URL),
      ])
        .then(() => resolve({
          maplibregl: window.maplibregl,
          basemaps: window.protomapsBasemaps,
        }))
        .catch(reject);
    });
  }

  return atlasMapAssetsPromise;
}

function toLatLng(location) {
  const latitude = Number(location?.latitude);
  const longitude = Number(location?.longitude);

  if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return null;
  }

  return { latitude, longitude };
}

function createMarkerElement(color, borderColor) {
  const marker = document.createElement('div');
  marker.style.width = '18px';
  marker.style.height = '18px';
  marker.style.borderRadius = '999px';
  marker.style.background = color;
  marker.style.border = `3px solid ${borderColor}`;
  marker.style.boxShadow = '0 6px 18px rgba(11, 16, 32, 0.18)';
  return marker;
}

function buildAtlasStyle(basemaps) {
  const atlasBaseUrl = getAtlasProxyBaseUrl();
  const tileset = getAtlasTileset();
  const tileJsonUrl = `${atlasBaseUrl}/tiles/${tileset}/tilejson.json`;

  return {
    version: 8,
    glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
    sprite: 'https://protomaps.github.io/basemaps-assets/sprites/v4/light',
    sources: {
      atlas: {
        type: 'vector',
        url: tileJsonUrl,
      },
    },
    layers: basemaps.layersWithConfig({
      theme: 'light',
      dataSource: 'atlas',
    }),
  };
}

function buildFallbackStyle(basemaps) {
  return {
    version: 8,
    glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
    sprite: 'https://protomaps.github.io/basemaps-assets/sprites/v4/light',
    sources: {
      atlas: {
        type: 'vector',
        tiles: ['https://api.protomaps.com/tiles/v4/{z}/{x}/{y}.mvt?key=1003456ee2f06b36'],
        maxzoom: 15,
      },
    },
    layers: basemaps.layersWithConfig({
      theme: 'light',
      dataSource: 'atlas',
    }),
  };
}

async function fetchAtlasRoutePreview(origin, destination) {
  const response = await fetch(`${getAtlasProxyBaseUrl()}/route`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      origin: {
        lat: origin.latitude,
        lon: origin.longitude,
      },
      destination: {
        lat: destination.latitude,
        lon: destination.longitude,
      },
      profile: 'car',
    }),
  });

  if (!response.ok) {
    throw new Error('Could not draw the delivery route.');
  }

  return response.json();
}

function updateRouteSource(map, geometry) {
  const source = map.getSource('delivery-route');

  if (!source) {
    return;
  }

  source.setData(geometry
    ? {
      type: 'Feature',
      properties: {},
      geometry,
    }
    : EMPTY_ROUTE_GEOJSON);
}

export default function LocationMapPicker({ initialLocation, restaurantLocation, onClose, onConfirm }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const userMarkerRef = useRef(null);
  const storeMarkerRef = useRef(null);
  const [selectedPoint, setSelectedPoint] = useState(() => toLatLng(initialLocation));
  const [selectedAddress, setSelectedAddress] = useState(initialLocation?.fullAddress || initialLocation?.label || '');
  const [routeMeta, setRouteMeta] = useState(null);
  const [isResolving, setIsResolving] = useState(false);
  const [isLocatingOnMap, setIsLocatingOnMap] = useState(false);
  const [mapError, setMapError] = useState('');
  const centerPoint = toLatLng(initialLocation) || toLatLng(restaurantLocation) || DEFAULT_CENTER;

  const handleLocateOnMap = () => {
    if (!navigator.geolocation || !mapRef.current) return;
    setIsLocatingOnMap(true);
    setMapError('');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setIsLocatingOnMap(false);

        if (mapRef.current) {
          mapRef.current.flyTo({
            center: [point.longitude, point.latitude],
            zoom: 16,
            duration: 1200,
          });

          // Simulate a click at this point to trigger pin drop + reverse geocode
          const fakeEvent = { lngLat: { lat: point.latitude, lng: point.longitude } };
          mapRef.current.fire('click', fakeEvent);
        }
      },
      (error) => {
        setIsLocatingOnMap(false);
        if (error.code === 1) {
          setMapError('Location access denied. Please allow location permissions and try again.');
        } else {
          setMapError('Could not detect your current location. Try pinning manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  useEffect(() => {
    let isMounted = true;

    loadAtlasMapAssets()
      .then(({ maplibregl, basemaps }) => {
        if (!isMounted || !mapContainerRef.current || !maplibregl || !basemaps || mapRef.current) {
          return;
        }

        let mapStyle;
        try {
          mapStyle = buildAtlasStyle(basemaps);
        } catch {
          mapStyle = buildFallbackStyle(basemaps);
        }

        const map = new maplibregl.Map({
          container: mapContainerRef.current,
          style: mapStyle,
          center: [centerPoint.longitude, centerPoint.latitude],
          zoom: 14,
        });

        map.on('error', (e) => {
          // If tile loading fails, try fallback style
          if (e.error && e.error.status === 0 || (e.error && e.error.message && e.error.message.includes('Failed to fetch'))) {
            try {
              map.setStyle(buildFallbackStyle(basemaps));
            } catch {
              // Ignore if fallback also fails
            }
          }
        });

        map.addControl(new maplibregl.NavigationControl(), 'top-right');

        map.on('load', () => {
          map.addSource('delivery-route', {
            type: 'geojson',
            data: EMPTY_ROUTE_GEOJSON,
          });

          map.addLayer({
            id: 'delivery-route-line',
            type: 'line',
            source: 'delivery-route',
            paint: {
              'line-color': '#34C759',
              'line-width': 5,
              'line-opacity': 0.9,
            },
          });

          const storePoint = toLatLng(restaurantLocation);

          if (storePoint) {
            storeMarkerRef.current = new maplibregl.Marker({
              element: createMarkerElement('#34C759', '#1A1A2E'),
            })
              .setLngLat([storePoint.longitude, storePoint.latitude])
              .setPopup(new maplibregl.Popup({ offset: 12 }).setText('Komis Kenkey'))
              .addTo(map);
          }

          if (selectedPoint) {
            userMarkerRef.current = new maplibregl.Marker({
              element: createMarkerElement('#FF3B30', '#ffffff'),
            })
              .setLngLat([selectedPoint.longitude, selectedPoint.latitude])
              .addTo(map);
          }
        });

        map.on('click', async (event) => {
          const nextPoint = {
            latitude: event.lngLat.lat,
            longitude: event.lngLat.lng,
          };
          const storePoint = toLatLng(restaurantLocation);

          setSelectedPoint(nextPoint);
          setSelectedAddress('Reading address from this pin...');
          setRouteMeta(null);
          setMapError('');
          setIsResolving(true);

          if (userMarkerRef.current) {
            userMarkerRef.current.setLngLat([nextPoint.longitude, nextPoint.latitude]);
          } else {
            userMarkerRef.current = new maplibregl.Marker({
              element: createMarkerElement('#FF3B30', '#ffffff'),
            })
              .setLngLat([nextPoint.longitude, nextPoint.latitude])
              .addTo(map);
          }

          const [addressResult, routeResult] = await Promise.allSettled([
            reverseGeocodeLocation(nextPoint.latitude, nextPoint.longitude),
            storePoint ? fetchAtlasRoutePreview(storePoint, nextPoint) : Promise.resolve(null),
          ]);

          if (!isMounted) {
            return;
          }

          if (addressResult.status === 'fulfilled') {
            setSelectedAddress(addressResult.value.fullAddress || addressResult.value.label);
          } else {
            setMapError(addressResult.reason?.message || 'We could not read that point on the map.');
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

            if (storePoint) {
              bounds.extend([storePoint.longitude, storePoint.latitude]);
            }

            map.fitBounds(bounds, {
              padding: 60,
              duration: 800,
              maxZoom: 15,
            });
          } else {
            updateRouteSource(map, null);
          }

          setIsResolving(false);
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
    <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex items-end md:items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-float overflow-hidden animate-scale-in">
        <div className="px-5 py-4 border-b border-ink-100 flex items-start justify-between gap-4">
          <div>
            <p className="section-label">Atlas map</p>
            <h3 className="text-lg font-bold text-ink-900 mt-1 tracking-tight">Tap to drop your delivery pin</h3>
            <p className="text-xs text-ink-500 mt-1">We use the pin and route to calculate an accurate delivery fee.</p>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-xl bg-surface-100 text-ink-900 flex items-center justify-center hover:bg-surface-200 transition-colors ring-1 ring-ink-200/40">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="relative">
          <div ref={mapContainerRef} className="h-[360px] w-full bg-surface-100" />
          <button
            type="button"
            onClick={handleLocateOnMap}
            disabled={isLocatingOnMap}
            className="absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 shadow-card border border-ink-200/60 transition-colors hover:bg-surface-50 disabled:opacity-60"
          >
            {isLocatingOnMap ? (
              <>
                <div className="w-4 h-4 spinner border-2 border-ink-300 border-t-ink-700" />
                Locating...
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M12 2v3m0 14v3M2 12h3m14 0h3" />
                </svg>
                My location
              </>
            )}
          </button>
        </div>

        <div className="px-5 py-4 space-y-3">
          <div className="rounded-xl bg-brand-50/50 border border-brand-200/40 p-4">
            <p className="text-2xs font-semibold text-ink-500 uppercase tracking-wider">Selected address</p>
            <p className="text-sm text-ink-900 mt-1">
              {selectedAddress || 'Tap anywhere on the map to choose a delivery point.'}
            </p>
            {routeMeta && (
              <p className="text-2xs text-brand-600 mt-2 font-medium">
                Route preview: {routeMeta.distanceKm.toFixed(1)} km, about {Math.max(1, Math.round(routeMeta.durationMinutes))} min
              </p>
            )}
            {selectedPoint && (
              <p className="text-2xs text-ink-400 mt-2 tabular-nums">
                {selectedPoint.latitude.toFixed(5)}, {selectedPoint.longitude.toFixed(5)}
              </p>
            )}
          </div>

          {mapError && (
            <div className="alert-error">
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
