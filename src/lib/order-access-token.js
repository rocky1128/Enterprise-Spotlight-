import { createHmac } from 'node:crypto';

const TOKEN_SECRET = process.env.SESSION_TOKEN_SECRET || process.env.PAYSTACK_SECRET_KEY || 'komis-order-access-fallback';

export function generateOrderAccessToken(orderId, customerPhone) {
  const payload = `order:${orderId}:${customerPhone}`;
  return createHmac('sha256', TOKEN_SECRET).update(payload).digest('hex').slice(0, 32);
}

export function verifyOrderAccessToken(orderId, customerPhone, token) {
  if (!token || !orderId || !customerPhone) return false;
  const expected = generateOrderAccessToken(orderId, customerPhone);
  return token === expected;
}
