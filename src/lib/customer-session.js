export const CUSTOMER_SESSION_PREFIX = 'customer:';

export function buildCustomerSessionToken(customerId = '') {
  return `${CUSTOMER_SESSION_PREFIX}${customerId}`;
}

export function extractCustomerIdFromSessionToken(token = '') {
  if (!token.startsWith(CUSTOMER_SESSION_PREFIX)) {
    return '';
  }

  return token.slice(CUSTOMER_SESSION_PREFIX.length).trim();
}
