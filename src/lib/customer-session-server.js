import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { CUSTOMER_SESSION_PREFIX } from './customer-session';

const SESSION_SEPARATOR = '.';
const TOKEN_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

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

export function buildCustomerSessionToken(customerId = '') {
  const nonce = randomBytes(16).toString('hex');
  const issuedAt = Date.now();
  const payload = `${CUSTOMER_SESSION_PREFIX}${customerId}${SESSION_SEPARATOR}${nonce}${SESSION_SEPARATOR}${issuedAt}`;
  const signature = generateSignature(payload);
  return `${payload}${SESSION_SEPARATOR}${signature}`;
}

export function verifyAndExtractCustomerId(token = '') {
  const SESSION_SEPARATOR = '.';

  if (!token.startsWith(CUSTOMER_SESSION_PREFIX)) {
    return '';
  }

  if (!getTokenSecret()) {
    return '';
  }

  const parts = token.split(SESSION_SEPARATOR);

  // New signed format: customer:{id}.{nonce}.{issuedAt}.{signature}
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

  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > TOKEN_MAX_AGE_MS) {
    return '';
  }

  return prefixAndId.slice(CUSTOMER_SESSION_PREFIX.length).trim();
}
