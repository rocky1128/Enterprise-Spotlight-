import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const RIDER_SESSION_PREFIX = 'rider:';
const SESSION_SEPARATOR = '.';
const TOKEN_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

function getTokenSecret() {
  return process.env.SESSION_TOKEN_SECRET || process.env.PAYSTACK_SECRET_KEY || '';
}

function generateSignature(payload) {
  const tokenSecret = getTokenSecret();
  if (!tokenSecret) {
    throw new Error('Missing SESSION_TOKEN_SECRET or PAYSTACK_SECRET_KEY');
  }

  return createHmac('sha256', tokenSecret).update(payload).digest('hex');
}

export function buildRiderSessionToken(riderId) {
  const nonce = randomBytes(16).toString('hex');
  const issuedAt = Date.now();
  const payload = `${RIDER_SESSION_PREFIX}${riderId}${SESSION_SEPARATOR}${nonce}${SESSION_SEPARATOR}${issuedAt}`;
  const signature = generateSignature(payload);
  return `${payload}${SESSION_SEPARATOR}${signature}`;
}

export function extractRiderIdFromToken(token = '') {
  if (!token.startsWith(RIDER_SESSION_PREFIX)) {
    return '';
  }

  if (!getTokenSecret()) {
    return '';
  }

  const parts = token.split(SESSION_SEPARATOR);
  if (parts.length !== 4) {
    return '';
  }

  const [prefixAndId, nonce, issuedAtStr, providedSignature] = parts;
  const issuedAt = Number(issuedAtStr);
  const payload = `${prefixAndId}${SESSION_SEPARATOR}${nonce}${SESSION_SEPARATOR}${issuedAtStr}`;
  const expectedSignature = generateSignature(payload);

  try {
    const sigA = Buffer.from(providedSignature, 'hex');
    const sigB = Buffer.from(expectedSignature, 'hex');
    if (sigA.length !== sigB.length || !timingSafeEqual(sigA, sigB)) {
      return '';
    }
  } catch {
    return '';
  }

  if (Number.isFinite(issuedAt) && Date.now() - issuedAt > TOKEN_MAX_AGE_MS) {
    return '';
  }

  return prefixAndId.slice(RIDER_SESSION_PREFIX.length).trim();
}

export function getRiderIdFromRequest(request) {
  const authorization = request.headers.get('authorization') || '';
  const [scheme, token] = authorization.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return '';
  }
  return extractRiderIdFromToken(token);
}
