export const CUSTOMER_SESSION_PREFIX = 'customer:';

// Client-safe: check if a token looks like a customer session token (no crypto needed)
export function isCustomerSessionToken(token = '') {
  return token.startsWith(CUSTOMER_SESSION_PREFIX);
}

// Client-safe: extract customer ID from token (without cryptographic verification)
// Full verification happens server-side in server-supabase.js
export function extractCustomerIdFromSessionToken(token = '') {
  if (!token.startsWith(CUSTOMER_SESSION_PREFIX)) {
    return '';
  }

  const SESSION_SEPARATOR = '.';
  const parts = token.split(SESSION_SEPARATOR);

  // New signed format: customer:{id}.{nonce}.{issuedAt}.{signature}
  if (parts.length === 4) {
    return parts[0].slice(CUSTOMER_SESSION_PREFIX.length).trim();
  }

  // Legacy format: customer:{id}
  const legacyId = token.slice(CUSTOMER_SESSION_PREFIX.length).trim();
  if (legacyId && !legacyId.includes(SESSION_SEPARATOR)) {
    return legacyId;
  }

  return '';
}
