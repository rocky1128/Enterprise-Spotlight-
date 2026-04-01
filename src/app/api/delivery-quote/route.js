import { NextResponse } from 'next/server';
import { getDeliveryQuote, getDeliveryQuoteFromRoute } from '../../../lib/delivery';
import { getRestaurantLocation } from '../../../lib/geocoding';
import { mapboxServerRequest, mapMapboxRouteResult } from '../../../lib/mapbox';

const OSRM_BASE_URL = (process.env.OSRM_BASE_URL || 'https://router.project-osrm.org').replace(/\/$/, '');

function normalizeLocation(location) {
  const latitude = Number(location?.latitude);
  const longitude = Number(location?.longitude);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  return { latitude, longitude };
}

async function fetchRouteMetrics(from, to) {
  const params = new URLSearchParams({
    overview: 'false',
    alternatives: 'false',
    steps: 'false',
    annotations: 'false',
  });

  const response = await fetch(
    `${OSRM_BASE_URL}/route/v1/driving/${from.longitude},${from.latitude};${to.longitude},${to.latitude}?${params.toString()}`,
    {
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
    },
  );

  if (!response.ok) {
    throw new Error('Could not calculate route');
  }

  const data = await response.json();
  const route = data?.routes?.[0];

  if (!route) {
    throw new Error('No route found');
  }

  return {
    distanceKm: route.distance / 1000,
    durationMinutes: route.duration / 60,
    geometry: null,
  };
}

export async function POST(request) {
  try {
    const body = await request.json();
    const customerLocation = normalizeLocation(body.customerLocation);
    const restaurantLocation = normalizeLocation(await getRestaurantLocation());
    const fallbackQuote = getDeliveryQuote({
      orderType: body.orderType,
      address: body.address,
      customerLocation,
      restaurantLocation,
    });

    if (body.orderType !== 'delivery' || !customerLocation || !restaurantLocation) {
      return NextResponse.json({ quote: fallbackQuote, route: null });
    }

    try {
      const mapboxRoute = await mapboxServerRequest(
        `/directions/v5/mapbox/driving/${restaurantLocation.longitude},${restaurantLocation.latitude};${customerLocation.longitude},${customerLocation.latitude}`,
        {
          params: {
            alternatives: 'false',
            geometries: 'geojson',
            overview: 'full',
            steps: 'false',
          },
        },
      );
      const primaryRoute = mapboxRoute.routes?.[0];

      if (!primaryRoute) {
        throw new Error('No route found');
      }

      const routeMetrics = mapMapboxRouteResult(primaryRoute);
      const quote = getDeliveryQuoteFromRoute({
        orderType: body.orderType,
        address: body.address,
        routeDistanceKm: routeMetrics.distanceKm,
        routeDurationMinutes: routeMetrics.durationMinutes,
      });

      return NextResponse.json({
        quote,
        route: routeMetrics.geometry ? {
          geometry: routeMetrics.geometry,
          distanceKm: routeMetrics.distanceKm,
          durationMinutes: routeMetrics.durationMinutes,
        } : null,
      });
    } catch {
      try {
        const routeMetrics = await fetchRouteMetrics(restaurantLocation, customerLocation);
        const quote = getDeliveryQuoteFromRoute({
          orderType: body.orderType,
          address: body.address,
          routeDistanceKm: routeMetrics.distanceKm,
          routeDurationMinutes: routeMetrics.durationMinutes,
        });

        return NextResponse.json({ quote, route: null });
      } catch {
        return NextResponse.json({ quote: fallbackQuote, route: null });
      }
    }
  } catch {
    return NextResponse.json({ message: 'Invalid delivery quote request' }, { status: 400 });
  }
}
