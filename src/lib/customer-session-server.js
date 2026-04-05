import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { CUSTOMER_SESSION_PREFIX, extractCustomerIdFromSessionToken } from './customer-session';

const SESSION_SEPARATOR = '.';
const TOKEN_SECRET = process.env.SESSION_TOKEN_SECRET || process.env.PAYSTACK_SECRET_KEY || 'komis-session-fallback-key';
const TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function generateSignature(payload) {
  return createHmac('sha256', TOKEN_SECRET).update(payload).digest('hex');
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

  const parts = token.split(SESSION_SEPARATOR);

  // New signed format: customer:{id}.{nonce}.{issuedAt}.{signature}
  if (parts.length === 4) {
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

    return prefixAndId.slice(CUSTOMER_SESSION_PREFIX.length).trim();
  }

  // Legacy format fallback: customer:{id} (no signature)
  return extractCustomerIdFromSessionToken(token);
}
