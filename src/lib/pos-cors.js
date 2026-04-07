const DEV_ALLOWED_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];
const POS_STRICT_CORS = String(process.env.POS_STRICT_CORS || '').trim().toLowerCase() === 'true';

function normalizeOrigin(value = '') {
  const candidate = String(value || '').trim();
  if (!candidate) return '';

  try {
    return new URL(candidate).origin;
  } catch {
    return '';
  }
}

function getConfiguredAllowedOrigins() {
  return String(process.env.POS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => normalizeOrigin(origin))
    .filter(Boolean);
}

function getRequestOrigin(request) {
  return normalizeOrigin(request.headers.get('origin') || '');
}

function getSameSiteOrigin(request) {
  return normalizeOrigin(request.nextUrl?.origin || '');
}

function getAllowedOrigins(request) {
  const configuredOrigins = getConfiguredAllowedOrigins();
  const sameSiteOrigin = getSameSiteOrigin(request);
  const devOrigins = process.env.NODE_ENV === 'production' ? [] : DEV_ALLOWED_ORIGINS;

  return new Set([
    ...configuredOrigins,
    ...devOrigins.map((origin) => normalizeOrigin(origin)),
    sameSiteOrigin,
  ].filter(Boolean));
}

export function resolvePosCorsOrigin(request) {
  const requestOrigin = getRequestOrigin(request);
  if (!requestOrigin) return '';

  const configuredOrigins = getConfiguredAllowedOrigins();
  if (!POS_STRICT_CORS && configuredOrigins.length === 0) {
    // Backward-compatible mode: if no explicit allowlist is set, allow caller origin.
    return requestOrigin;
  }

  const allowedOrigins = getAllowedOrigins(request);
  return allowedOrigins.has(requestOrigin) ? requestOrigin : '';
}

export function isPosCorsOriginAllowed(request) {
  const requestOrigin = getRequestOrigin(request);
  if (!requestOrigin) return true;

  return Boolean(resolvePosCorsOrigin(request));
}

export function buildPosCorsHeaders(request, allowMethods = 'GET,POST,OPTIONS') {
  const allowedOrigin = resolvePosCorsOrigin(request);
  const headers = {
    'Access-Control-Allow-Methods': allowMethods,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Cache-Control': 'no-store',
  };

  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers.Vary = 'Origin';
  }

  return headers;
}
