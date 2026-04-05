import {
  mapboxClientRequest,
  mapMapboxGeocodeResult,
  mapMapboxReverseResult,
} from './mapbox';
import { hasGoogleMapsApiKey, loadGoogleMaps } from './google-maps';

const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const GHANA_COUNTRY_CODE = 'gh';
const DEFAULT_ACCRA_LATITUDE = 5.6037;
const DEFAULT_ACCRA_LONGITUDE = -0.1870;
const RESTAURANT_NAME = process.env.NEXT_PUBLIC_RESTAURANT_NAME || 'Komis Kenkey';
const RESTAURANT_ADDRESS_QUERY = process.env.NEXT_PUBLIC_RESTAURANT_ADDRESS || '1st Oleander Street, Onion Ave, Accra, Ghana';
const RESTAURANT_LATITUDE = process.env.NEXT_PUBLIC_RESTAURANT_LATITUDE;
const RESTAURANT_LONGITUDE = process.env.NEXT_PUBLIC_RESTAURANT_LONGITUDE;
let restaurantLocationPromise = null;

function isBrowserEnvironment() {
  return typeof window !== 'undefined';
}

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

function buildFormattedAddressLabel(formattedAddress = '') {
  const parts = `${formattedAddress}`
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  return parts.slice(0, 3).join(', ') || formattedAddress;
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

function getLatLngValue(location) {
  if (!location) {
    return null;
  }

  const latitude = typeof location.lat === 'function' ? location.lat() : Number(location.lat);
  const longitude = typeof location.lng === 'function' ? location.lng() : Number(location.lng);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  return {
    latitude,
    longitude,
  };
}

function mapGoogleSuggestion(suggestion, index) {
  const prediction = suggestion?.placePrediction;
  const fullText = prediction?.text?.text || prediction?.text?.toString?.() || '';
  const label = prediction?.mainText?.text || fullText;
  const secondaryText = prediction?.secondaryText?.text || '';

  return {
    id: prediction?.placeId || `google-${index}-${fullText || label}`,
    placeId: prediction?.placeId || '',
    label: label || fullText,
    fullAddress: secondaryText ? `${label}, ${secondaryText}` : (fullText || label),
    confidence: 1,
    category: prediction?.types?.[0] || 'address',
    provider: 'google',
    googlePrediction: prediction,
  };
}

function mapGoogleGeocodeResult(result, fallback = {}) {
  const coordinates = getLatLngValue(result?.geometry?.location);

  if (!coordinates) {
    throw new Error('Could not read that address');
  }

  const fullAddress = result?.formatted_address || fallback.fullAddress || fallback.label || '';

  return {
    id: fallback.placeId || fallback.id || result?.place_id || fullAddress,
    placeId: fallback.placeId || result?.place_id || '',
    label: fallback.label || buildFormattedAddressLabel(fullAddress),
    fullAddress,
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
    confidence: 1,
    category: fallback.category || result?.types?.[0] || 'address',
    provider: 'google',
  };
}

function mapGooglePlaceResult(place, fallback = {}) {
  const coordinates = getLatLngValue(place?.location);

  if (!coordinates) {
    throw new Error('Could not read that address');
  }

  const fullAddress = place?.formattedAddress || fallback.fullAddress || fallback.label || '';
  const displayName = typeof place?.displayName === 'string'
    ? place.displayName
    : place?.displayName?.text || '';

  return {
    id: fallback.placeId || fallback.id || fullAddress,
    placeId: fallback.placeId || '',
    label: fallback.label || displayName || buildFormattedAddressLabel(fullAddress),
    fullAddress,
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
    confidence: 1,
    category: fallback.category || 'address',
    provider: 'google',
  };
}

async function searchGoogleSuggestions(query) {
  const googleMaps = await loadGoogleMaps();
  const { AutocompleteSuggestion } = await googleMaps.importLibrary('places');
  const { suggestions = [] } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input: query.trim(),
    includedRegionCodes: [GHANA_COUNTRY_CODE],
    language: 'en',
    region: GHANA_COUNTRY_CODE,
  });

  return suggestions.slice(0, 5).map(mapGoogleSuggestion);
}

async function resolveGoogleSuggestion(suggestion) {
  const googleMaps = await loadGoogleMaps();
  const prediction = suggestion?.googlePrediction;

  if (prediction?.toPlace) {
    const place = prediction.toPlace();

    await place.fetchFields({
      fields: ['displayName', 'formattedAddress', 'location'],
    });

    return mapGooglePlaceResult(place, suggestion);
  }

  if (!suggestion?.placeId) {
    throw new Error('Could not read that address');
  }

  const geocoder = new googleMaps.Geocoder();
  const response = await geocoder.geocode({ placeId: suggestion.placeId });
  const match = response?.results?.[0];

  if (!match) {
    throw new Error('Could not read that address');
  }

  return mapGoogleGeocodeResult(match, suggestion);
}

async function reverseGoogleLocation(latitude, longitude) {
  const googleMaps = await loadGoogleMaps();
  const geocoder = new googleMaps.Geocoder();
  const response = await geocoder.geocode({
    location: {
      lat: Number(latitude),
      lng: Number(longitude),
    },
  });
  const match = response?.results?.[0];

  if (!match) {
    throw new Error('Could not read your current location');
  }

  return mapGoogleGeocodeResult(match, {
    id: `${latitude},${longitude}`,
    label: buildFormattedAddressLabel(match.formatted_address),
  });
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

async function searchMapboxSuggestions(query) {
  const data = await mapboxClientRequest(`/geocoding/v5/mapbox.places/${encodeURIComponent(buildSearchQuery(query))}.json`, {
    params: {
      autocomplete: 'true',
      types: 'address,place,neighborhood,locality',
      limit: 5,
      country: GHANA_COUNTRY_CODE,
      language: 'en',
      proximity: `${DEFAULT_ACCRA_LONGITUDE},${DEFAULT_ACCRA_LATITUDE}`,
    },
  });

  return (data.features || [])
    .map(mapMapboxGeocodeResult)
    .filter((result) => Number.isFinite(result.latitude) && Number.isFinite(result.longitude));
}

async function reverseMapboxLocation(latitude, longitude) {
  const data = await mapboxClientRequest(`/geocoding/v5/mapbox.places/${longitude},${latitude}.json`, {
    params: {
      types: 'address,neighborhood,locality,place',
      limit: 1,
      language: 'en',
      country: GHANA_COUNTRY_CODE,
      proximity: `${longitude},${latitude}`,
    },
  });
  const match = data.features?.[0];

  if (!match) {
    throw new Error('Could not read your current location');
  }

  return mapMapboxReverseResult(match);
}

async function searchAddressSuggestionsWithFallback(query) {
  try {
    const mapboxResults = await searchMapboxSuggestions(query);

    if (mapboxResults.length > 0) {
      return mapboxResults;
    }
  } catch {
    // Fall back below when Mapbox is unavailable or returns nothing useful.
  }

  return searchNominatimSuggestions(query);
}

export async function searchAddressSuggestions(query) {
  const trimmedQuery = query.trim();

  if (trimmedQuery.length < 3) {
    return [];
  }

  if (isBrowserEnvironment() && hasGoogleMapsApiKey()) {
    try {
      const googleResults = await searchGoogleSuggestions(trimmedQuery);

      if (googleResults.length > 0) {
        return googleResults;
      }
    } catch {
      // Fall back below when Google is unavailable or quota-limited.
    }
  }

  return searchAddressSuggestionsWithFallback(trimmedQuery);
}

export async function resolveAddressSuggestion(suggestion) {
  if (!suggestion) {
    throw new Error('Could not read that address');
  }

  const latitude = Number(suggestion.latitude);
  const longitude = Number(suggestion.longitude);

  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    return {
      ...suggestion,
      latitude,
      longitude,
    };
  }

  if (suggestion.provider === 'google' && suggestion.placeId && isBrowserEnvironment() && hasGoogleMapsApiKey()) {
    return resolveGoogleSuggestion(suggestion);
  }

  throw new Error('Could not read that address');
}

export async function reverseGeocodeLocation(latitude, longitude) {
  if (isBrowserEnvironment() && hasGoogleMapsApiKey()) {
    try {
      return await reverseGoogleLocation(latitude, longitude);
    } catch {
      // Fall back below when Google is unavailable or quota-limited.
    }
  }

  try {
    return await reverseMapboxLocation(latitude, longitude);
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
    restaurantLocationPromise = searchAddressSuggestionsWithFallback(RESTAURANT_ADDRESS_QUERY)
      .then((results) => results[0] || null)
      .catch(() => null);
  }

  return restaurantLocationPromise;
}
