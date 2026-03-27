const DEFAULT_ATLAS_URL = 'https://api.atlas-maps.dev';
const DEFAULT_ATLAS_PROXY_PATH = '/api/atlas';
const DEFAULT_ATLAS_TILESET = 'ghana';

export function getAtlasServerBaseUrl() {
  return (process.env.ATLAS_URL || DEFAULT_ATLAS_URL).replace(/\/$/, '');
}

export function getAtlasProxyBaseUrl() {
  return (process.env.NEXT_PUBLIC_ATLAS_PROXY_PATH || DEFAULT_ATLAS_PROXY_PATH).replace(/\/$/, '');
}

export function getAtlasTileset() {
  return process.env.NEXT_PUBLIC_ATLAS_TILESET || DEFAULT_ATLAS_TILESET;
}

export function getAtlasApiKey() {
  return process.env.ATLAS_API_KEY || '';
}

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

export async function atlasServerRequest(path, { method = 'GET', params, body, headers = {} } = {}) {
  const requestUrl = `${getAtlasServerBaseUrl()}${appendParams(`/v1/${path.replace(/^\//, '')}`, params)}`;
  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  };
  const apiKey = getAtlasApiKey();

  if (apiKey) {
    requestHeaders['X-API-Key'] = apiKey;
  }

  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  const response = await fetch(requestUrl, {
    method,
    headers: requestHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Atlas request failed with status ${response.status}`);
  }

  return response.json();
}

export async function atlasClientRequest(path, { method = 'GET', params, body } = {}) {
  const requestUrl = `${getAtlasProxyBaseUrl()}${appendParams(`/${path.replace(/^\//, '')}`, params)}`;
  const response = await fetch(requestUrl, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Atlas request failed with status ${response.status}`);
  }

  return response.json();
}

export function buildAtlasAddressLabel(result = {}) {
  return result.address || result.name || 'Selected location';
}

export function mapAtlasGeocodeResult(result = {}) {
  return {
    id: `${result.name || 'atlas'}-${result.lat}-${result.lon}`,
    label: buildAtlasAddressLabel(result),
    fullAddress: result.address || result.name || '',
    latitude: Number(result.lat),
    longitude: Number(result.lon),
    confidence: Number(result.confidence ?? 0),
    category: result.category || '',
  };
}

export function mapAtlasReverseResult(result = {}) {
  return {
    label: result.address || result.name || 'Selected location',
    fullAddress: result.address || result.name || 'Selected location',
    latitude: Number(result.lat),
    longitude: Number(result.lon),
    category: result.category || '',
    distanceMeters: Number(result.distance_m ?? 0),
  };
}

export function mapAtlasRouteResult(result = {}) {
  return {
    distanceKm: Number(result.distance_m ?? 0) / 1000,
    durationMinutes: Number(result.duration_s ?? 0) / 60,
    geometry: result.geometry || null,
    instructions: Array.isArray(result.instructions) ? result.instructions : [],
  };
}
