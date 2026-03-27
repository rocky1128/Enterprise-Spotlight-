import {
  atlasClientRequest,
  mapAtlasGeocodeResult,
  mapAtlasReverseResult,
} from './atlas';

const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const GHANA_COUNTRY_CODE = 'gh';
const RESTAURANT_NAME = process.env.NEXT_PUBLIC_RESTAURANT_NAME || 'Komis Kenkey';
const RESTAURANT_ADDRESS_QUERY = process.env.NEXT_PUBLIC_RESTAURANT_ADDRESS || '1st Oleander Street, Onion Ave, Accra, Ghana';
const RESTAURANT_LATITUDE = process.env.NEXT_PUBLIC_RESTAURANT_LATITUDE;
const RESTAURANT_LONGITUDE = process.env.NEXT_PUBLIC_RESTAURANT_LONGITUDE;
let restaurantLocationPromise = null;

function normalizeText(value = '') {
  return value.trim().toLowerCase();
}

function asNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildSearchQuery(query) {
  const trimmedQuery = query.trim();
  const normalizedQuery = normalizeText(trimmedQuery);
  const parts = [trimmedQuery];

  if (!normalizedQuery.includes('accra')) {
    parts.push('Accra');
  }

  if (!normalizedQuery.includes('ghana')) {
    parts.push('Ghana');
  }

  return parts.join(', ');
}

function buildAddressLabel(result) {
  const address = result.address || {};
  const primary = [
    address.house_number && address.road ? `${address.house_number} ${address.road}` : '',
    !address.house_number ? address.road : '',
    address.suburb,
    address.neighbourhood,
    address.city_district,
    address.city || address.town || address.village,
  ].filter(Boolean);

  return primary.join(', ') || result.display_name;
}

function mapNominatimResult(result) {
  return {
    id: `${result.place_id}`,
    label: buildAddressLabel(result),
    fullAddress: result.display_name,
    latitude: Number(result.lat),
    longitude: Number(result.lon),
    confidence: Number(result.importance ?? 0),
    category: result.type || '',
  };
}

async function searchNominatimSuggestions(query) {
  const params = new URLSearchParams({
    q: buildSearchQuery(query),
    format: 'jsonv2',
    addressdetails: '1',
    limit: '5',
    dedupe: '1',
    countrycodes: GHANA_COUNTRY_CODE,
    'accept-language': 'en',
  });

  const response = await fetch(`${NOMINATIM_BASE_URL}/search?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error('Address lookup failed');
  }

  const results = await response.json();

  return results
    .map(mapNominatimResult)
    .filter((result) => Number.isFinite(result.latitude) && Number.isFinite(result.longitude));
}

async function reverseNominatimLocation(latitude, longitude) {
  const params = new URLSearchParams({
    lat: `${latitude}`,
    lon: `${longitude}`,
    format: 'jsonv2',
    addressdetails: '1',
    zoom: '18',
    'accept-language': 'en',
  });

  const response = await fetch(`${NOMINATIM_BASE_URL}/reverse?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error('Could not read your current location');
  }

  const result = await response.json();

  if (!result || result.error) {
    throw new Error('Could not read your current location');
  }

  return {
    label: buildAddressLabel(result),
    fullAddress: result.display_name,
    latitude: Number(result.lat ?? latitude),
    longitude: Number(result.lon ?? longitude),
  };
}

function getConfiguredRestaurantLocation() {
  const latitude = asNumber(RESTAURANT_LATITUDE);
  const longitude = asNumber(RESTAURANT_LONGITUDE);

  if (latitude === null || longitude === null) {
    return null;
  }

  return {
    id: 'restaurant-config',
    label: RESTAURANT_NAME,
    fullAddress: RESTAURANT_ADDRESS_QUERY,
    latitude,
    longitude,
    confidence: 1,
    category: 'restaurant',
  };
}

async function searchAtlasSuggestions(query) {
  const data = await atlasClientRequest('geocode', {
    params: {
      q: buildSearchQuery(query),
      limit: 5,
      country: 'Ghana',
    },
  });

  return (data.results || [])
    .map(mapAtlasGeocodeResult)
    .filter((result) => Number.isFinite(result.latitude) && Number.isFinite(result.longitude));
}

async function reverseAtlasLocation(latitude, longitude) {
  const data = await atlasClientRequest('reverse', {
    params: {
      lat: latitude,
      lon: longitude,
      limit: 1,
    },
  });
  const match = data.results?.[0];

  if (!match) {
    throw new Error('Could not read your current location');
  }

  return mapAtlasReverseResult(match);
}

export async function searchAddressSuggestions(query) {
  const trimmedQuery = query.trim();

  if (trimmedQuery.length < 3) {
    return [];
  }

  try {
    return await searchAtlasSuggestions(trimmedQuery);
  } catch {
    return searchNominatimSuggestions(trimmedQuery);
  }
}

export async function reverseGeocodeLocation(latitude, longitude) {
  try {
    return await reverseAtlasLocation(latitude, longitude);
  } catch {
    return reverseNominatimLocation(latitude, longitude);
  }
}

export async function getRestaurantLocation() {
  const configuredRestaurantLocation = getConfiguredRestaurantLocation();

  if (configuredRestaurantLocation) {
    return configuredRestaurantLocation;
  }

  if (!restaurantLocationPromise) {
    restaurantLocationPromise = searchAddressSuggestions(RESTAURANT_ADDRESS_QUERY)
      .then((results) => results[0] || null)
      .catch(() => null);
  }

  return restaurantLocationPromise;
}
