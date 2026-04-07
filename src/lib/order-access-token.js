import { createHmac, timingSafeEqual } from 'node:crypto';

const ORDER_ACCESS_TOKEN_PREFIX = 'oat';
const TOKEN_SEPARATOR = '.';
const TOKEN_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function getTokenSecret() {
  return process.env.SESSION_TOKEN_SECRET || process.env.PAYSTACK_SECRET_KEY || '';
}

function buildSignature(orderId, customerPhone, issuedAt) {
  const tokenSecret = getTokenSecret();
  if (!tokenSecret) {
    throw new Error('Missing SESSION_TOKEN_SECRET or PAYSTACK_SECRET_KEY');
  }

  const payload = `order:${orderId}:${customerPhone}:${issuedAt}`;
  return createHmac('sha256', tokenSecret).update(payload).digest('hex');
}

export function generateOrderAccessToken(orderId, customerPhone) {
  const issuedAt = Date.now();
  const signature = buildSignature(orderId, customerPhone, issuedAt);
  return [ORDER_ACCESS_TOKEN_PREFIX, String(issuedAt), signature].join(TOKEN_SEPARATOR);
}

export function verifyOrderAccessToken(orderId, customerPhone, token) {
  if (!token || !orderId || !customerPhone || !getTokenSecret()) return false;

  const parts = String(token).split(TOKEN_SEPARATOR);
  if (parts.length !== 3 || parts[0] !== ORDER_ACCESS_TOKEN_PREFIX) {
    return false;
  }

  const issuedAt = Number(parts[1]);
  const providedSignature = parts[2];
  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > TOKEN_MAX_AGE_MS) {
    return false;
  }

  const expected = buildSignature(orderId, customerPhone, issuedAt);

  try {
    const providedBuffer = Buffer.from(providedSignature, 'utf8');
    const expectedBuffer = Buffer.from(expected, 'utf8');
    return providedBuffer.length === expectedBuffer.length && timingSafeEqual(providedBuffer, expectedBuffer);
  } catch {
    return false;
  }
}
