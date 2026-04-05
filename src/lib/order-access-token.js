import { createHmac, timingSafeEqual } from 'node:crypto';

function getTokenSecret() {
  return process.env.SESSION_TOKEN_SECRET || process.env.PAYSTACK_SECRET_KEY || '';
}

export function generateOrderAccessToken(orderId, customerPhone) {
  const tokenSecret = getTokenSecret();
  if (!tokenSecret) {
    throw new Error('Missing SESSION_TOKEN_SECRET or PAYSTACK_SECRET_KEY');
  }

  const payload = `order:${orderId}:${customerPhone}`;
  return createHmac('sha256', tokenSecret).update(payload).digest('hex').slice(0, 32);
}

export function verifyOrderAccessToken(orderId, customerPhone, token) {
  if (!token || !orderId || !customerPhone || !getTokenSecret()) return false;
  const expected = generateOrderAccessToken(orderId, customerPhone);

  try {
    const providedBuffer = Buffer.from(String(token), 'utf8');
    const expectedBuffer = Buffer.from(expected, 'utf8');
    return providedBuffer.length === expectedBuffer.length && timingSafeEqual(providedBuffer, expectedBuffer);
  } catch {
    return false;
  }
}
