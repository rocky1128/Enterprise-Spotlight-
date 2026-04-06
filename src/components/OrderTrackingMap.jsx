'use client';

import { useEffect, useRef, useState } from 'react';
import { getMapboxAccessToken, getMapboxStyleUrl, mapboxClientRequest } from '../lib/mapbox';

const MAPBOX_GL_JS_URL = 'https://api.mapbox.com/mapbox-gl-js/v3.9.0/mapbox-gl.js';
const MAPBOX_GL_CSS_URL = 'https://api.mapbox.com/mapbox-gl-js/v3.9.0/mapbox-gl.css';

let mapAssetsPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', resolve, { once: true });
      existing.addEventListener('error', () => reject(new Error('Could not load map.')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => reject(new Error('Could not load map.'));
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

function toLatLng(location) {
  const lat = Number(location?.latitude);
  const lng = Number(location?.longitude);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  return { latitude: lat, longitude: lng };
}

function createRestaurantMarker() {
  const el = document.createElement('div');
  el.style.cssText = 'cursor:pointer;';
  el.innerHTML = `
    <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
      <div style="width:44px;height:44px;background:#B42318;border-radius:12px;border:2.5px solid #fff;box-shadow:0 3px 12px rgba(180,35,24,0.35);display:flex;align-items:center;justify-content:center;">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="white">
          <path d="M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z"/>
        </svg>
      </div>
      <div style="width:3px;height:6px;background:#B42318;border-radius:0 0 2px 2px;"></div>
      <div style="width:10px;height:4px;background:rgba(0,0,0,0.15);border-radius:50%;margin-top:1px;"></div>
    </div>
  `;
  return el;
}

function createDeliveryMarker() {
  const el = document.createElement('div');
  el.style.cssText = 'cursor:pointer;';
  el.innerHTML = `
    <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
      <div style="width:36px;height:44px;position:relative;">
        <svg width="36" height="44" viewBox="0 0 36 44" fill="none">
          <path d="M18 0C8.06 0 0 8.06 0 18c0 13.5 18 26 18 26s18-12.5 18-26C36 8.06 27.94 0 18 0z" fill="#B42318"/>
          <circle cx="18" cy="17" r="8" fill="white"/>
          <svg x="11" y="10" width="14" height="14" viewBox="0 0 24 24" fill="#B42318">
            <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
          </svg>
        </svg>
      </div>
      <div style="width:10px;height:4px;background:rgba(0,0,0,0.12);border-radius:50%;margin-top:-2px;"></div>
    </div>
  `;
  return el;
}

function createRiderMarker() {
  const el = document.createElement('div');
  el.style.cssText = 'cursor:pointer;';
  el.innerHTML = `
    <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
      <div style="width:44px;height:44px;background:#1d4ed8;border-radius:50%;border:3px solid #fff;box-shadow:0 3px 14px rgba(29,78,216,0.4);display:flex;align-items:center;justify-content:center;">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
          <path d="M19 7c0-1.1-.9-2-2-2h-3v2h3v2.65L13.52 14H10V9H6c-2.21 0-4 1.79-4 4v3h2c0 1.66 1.34 3 3 3s3-1.34 3-3h4.48L19 10.35V7zM7 17c-.55 0-1-.45-1-1h2c0 .55-.45 1-1 1z"/>
          <path d="M5 6h5v2H5z"/>
          <path d="M19 13c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3zm0 4c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1z"/>
        </svg>
      </div>
      <div style="width:12px;height:4px;background:rgba(0,0,0,0.15);border-radius:50%;margin-top:2px;"></div>
    </div>
  `;
  return el;
}

async function fetchRoute(origin, destination) {
  try {
    const data = await mapboxClientRequest(
      `/directions/v5/mapbox/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`,
      {
        params: {
          alternatives: 'false',
          geometries: 'geojson',
          overview: 'full',
          steps: 'false',
        },
      },
    );
    return data.routes?.[0]?.geometry || null;
  } catch {
    return null;
  }
}

export default function OrderTrackingMap({ restaurantLocation, customerLocation, riderLocation, className }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const riderMarkerRef = useRef(null);
  const isMountedRef = useRef(true);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');

  const restaurant = toLatLng(restaurantLocation);
  const customer = toLatLng(customerLocation);
  const rider = toLatLng(riderLocation);

  // Initialize map
  useEffect(() => {
    if (!restaurant && !customer) return undefined;
    isMountedRef.current = true;

    loadMapAssets()
      .then(async ({ mapboxgl }) => {
        if (!isMountedRef.current || !mapContainerRef.current || !mapboxgl || mapRef.current) return;

        const token = getMapboxAccessToken();
        if (token) {
          mapboxgl.accessToken = token;
        }

        const center = customer || restaurant;
        const map = new mapboxgl.Map({
          container: mapContainerRef.current,
          style: token ? getMapboxStyleUrl() : {
            version: 8,
            sources: {
              osm: {
                type: 'raster',
                tiles: ['https://a.tile.openstreetmap.org/{z}/{x}/{y}.png'],
                tileSize: 256,
                maxzoom: 19,
              },
            },
            layers: [{ id: 'osm-tiles', type: 'raster', source: 'osm', paint: {} }],
          },
          center: [center.longitude, center.latitude],
          zoom: 13,
          interactive: true,
          attributionControl: false,
        });

        map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-left');

        map.on('load', async () => {
          if (!isMountedRef.current) return;

          // Add restaurant marker
          if (restaurant) {
            new mapboxgl.Marker({ element: createRestaurantMarker() })
              .setLngLat([restaurant.longitude, restaurant.latitude])
              .addTo(map);
          }

          // Add customer marker
          if (customer) {
            new mapboxgl.Marker({ element: createDeliveryMarker() })
              .setLngLat([customer.longitude, customer.latitude])
              .addTo(map);
          }

          // Add route line source
          map.addSource('tracking-route', {
            type: 'geojson',
            data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } },
          });

          map.addLayer({
            id: 'tracking-route-line',
            type: 'line',
            source: 'tracking-route',
            paint: {
              'line-color': '#D92D20',
              'line-width': 4,
              'line-opacity': 0.8,
            },
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
          });

          // Fetch and display route
          if (restaurant && customer) {
            const routeGeometry = await fetchRoute(restaurant, customer);
            if (routeGeometry && isMountedRef.current) {
              const source = map.getSource('tracking-route');
              if (source) {
                source.setData({ type: 'Feature', properties: {}, geometry: routeGeometry });
              }
            }

            // Fit bounds to show both markers
            const bounds = new mapboxgl.LngLatBounds(
              [restaurant.longitude, restaurant.latitude],
              [restaurant.longitude, restaurant.latitude],
            );
            bounds.extend([customer.longitude, customer.latitude]);

            if (rider) {
              bounds.extend([rider.longitude, rider.latitude]);
            }

            map.fitBounds(bounds, { padding: 50, duration: 800, maxZoom: 14 });
          }

          // Add rider marker if available
          if (rider) {
            riderMarkerRef.current = new mapboxgl.Marker({ element: createRiderMarker() })
              .setLngLat([rider.longitude, rider.latitude])
              .addTo(map);
          }

          setMapReady(true);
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
  }, []);

  // Update rider marker position when it changes — smooth animation
  useEffect(() => {
    if (!mapRef.current || !mapReady) return undefined;

    // Rider location disappeared — remove marker
    if (!rider) {
      if (riderMarkerRef.current) {
        riderMarkerRef.current.remove();
        riderMarkerRef.current = null;
      }
      return undefined;
    }

    const newLngLat = [rider.longitude, rider.latitude];
    let animationFrameId = null;

    if (riderMarkerRef.current) {
      // Smoothly animate the marker to the new position
      const currentLngLat = riderMarkerRef.current.getLngLat();
      const startLng = currentLngLat.lng;
      const startLat = currentLngLat.lat;
      const endLng = rider.longitude;
      const endLat = rider.latitude;

      // Only animate if position actually changed
      if (Math.abs(startLng - endLng) > 0.000001 || Math.abs(startLat - endLat) > 0.000001) {
        const duration = 1000;
        const startTime = performance.now();

        const animate = (currentTime) => {
          if (!isMountedRef.current || !riderMarkerRef.current) return;
          const elapsed = currentTime - startTime;
          const progress = Math.min(elapsed / duration, 1);
          // Ease-out cubic
          const eased = 1 - Math.pow(1 - progress, 3);

          const lng = startLng + (endLng - startLng) * eased;
          const lat = startLat + (endLat - startLat) * eased;
          riderMarkerRef.current.setLngLat([lng, lat]);

          if (progress < 1) {
            animationFrameId = requestAnimationFrame(animate);
          }
        };

        animationFrameId = requestAnimationFrame(animate);
      }
    } else if (window.mapboxgl) {
      // First time rider appears — create marker
      riderMarkerRef.current = new window.mapboxgl.Marker({ element: createRiderMarker() })
        .setLngLat(newLngLat)
        .addTo(mapRef.current);

      // Pan map to include rider
      const map = mapRef.current;
      const bounds = map.getBounds();
      if (!bounds.contains(newLngLat)) {
        const mapBounds = new window.mapboxgl.LngLatBounds(bounds.getSouthWest(), bounds.getNorthEast());
        mapBounds.extend(newLngLat);
        map.fitBounds(mapBounds, { padding: 50, duration: 800 });
      }
    }

    return () => {
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
      }
    };
  }, [rider?.latitude, rider?.longitude, mapReady]);

  return (
    <div className={`relative overflow-hidden rounded-2xl ${className || ''}`}>
      <div ref={mapContainerRef} className="w-full h-full bg-surface-200" style={{ minHeight: '280px' }} />

      {!mapReady && !mapError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface-200">
          <div className="w-6 h-6 spinner" />
          <p className="mt-2 text-xs text-ink-500">Loading map...</p>
        </div>
      )}

      {mapError && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface-200">
          <p className="text-sm text-ink-500 px-4 text-center">{mapError}</p>
        </div>
      )}
    </div>
  );
}
