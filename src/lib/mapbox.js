const MAPBOX_API_BASE_URL = 'https://api.mapbox.com';
const DEFAULT_MAPBOX_STYLE_URL = 'mapbox://styles/mapbox/streets-v12';

function appendParams(path, params = {}) {
  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') {
      return;
    }

    searchParams.set(key, `${value}`);
  });

  const query = searchParams.toString();
  return query ? `${path}?${query}` : path;
}

function buildMapboxUrl(path, params = {}, token) {
  return `${MAPBOX_API_BASE_URL}${appendParams(path, {
    ...params,
    access_token: token,
  })}`;
}

function buildFeatureLabel(feature = {}) {
  const placeName = feature.place_name || '';
  const primary = feature.text || feature.properties?.name || '';

  if (!placeName) {
    return primary || 'Selected location';
  }

  if (!primary || placeName.startsWith(primary)) {
    return placeName;
  }

  return `${primary}, ${placeName}`;
}

async function mapboxRequest(path, token, { method = 'GET', params, body, headers = {} } = {}) {
  if (!token) {
    throw new Error('Mapbox access token is not configured');
  }

  const response = await fetch(buildMapboxUrl(path, params, token), {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Mapbox request failed with status ${response.status}`);
  }

  return response.json();
}

export function getMapboxAccessToken() {
  return process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || '';
}

export function getMapboxServerToken() {
  return process.env.MAPBOX_ACCESS_TOKEN || getMapboxAccessToken();
}

export function getMapboxStyleUrl() {
  return process.env.NEXT_PUBLIC_MAPBOX_STYLE_URL || DEFAULT_MAPBOX_STYLE_URL;
}

export function hasMapboxToken() {
  return Boolean(getMapboxServerToken());
}

export async function mapboxClientRequest(path, options = {}) {
  return mapboxRequest(path, getMapboxAccessToken() || getMapboxServerToken(), options);
}

export async function mapboxServerRequest(path, options = {}) {
  return mapboxRequest(path, getMapboxServerToken(), options);
}

export function mapMapboxGeocodeResult(feature = {}) {
  const [longitude, latitude] = feature.center || [];

  return {
    id: feature.id || `${feature.text || 'mapbox'}-${latitude}-${longitude}`,
    label: buildFeatureLabel(feature),
    fullAddress: feature.place_name || buildFeatureLabel(feature),
    latitude: Number(latitude),
    longitude: Number(longitude),
    confidence: Number(feature.relevance ?? 0),
    category: Array.isArray(feature.place_type) ? feature.place_type[0] || '' : '',
  };
}

export function mapMapboxReverseResult(feature = {}) {
  const [longitude, latitude] = feature.center || [];
  const label = buildFeatureLabel(feature);

  return {
    label,
    fullAddress: feature.place_name || label,
    latitude: Number(latitude),
    longitude: Number(longitude),
    category: Array.isArray(feature.place_type) ? feature.place_type[0] || '' : '',
    distanceMeters: Number(feature.properties?.distance ?? 0),
  };
}

export function mapMapboxRouteResult(route = {}) {
  return {
    distanceKm: Number(route.distance ?? 0) / 1000,
    durationMinutes: Number(route.duration ?? 0) / 60,
    geometry: route.geometry || null,
    instructions: Array.isArray(route.legs)
      ? route.legs.flatMap((leg) => (Array.isArray(leg.steps) ? leg.steps : []))
      : [],
  };
}
