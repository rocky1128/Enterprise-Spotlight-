import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const PASSWORD_PREFIX = 'scrypt';
const SALT_BYTES = 16;
const KEY_BYTES = 64;
const MIN_PASSWORD_LENGTH = 8;

export function validatePassword(password = '') {
  const normalized = String(password);

  if (!normalized.trim()) {
    return 'Password is required.';
  }

  if (normalized.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }

  if (!/[A-Z]/.test(normalized)) {
    return 'Password must include at least one uppercase letter.';
  }

  if (!/[a-z]/.test(normalized)) {
    return 'Password must include at least one lowercase letter.';
  }

  if (!/\d/.test(normalized)) {
    return 'Password must include at least one number.';
  }

  return '';
}

export function hashPassword(password) {
  const salt = randomBytes(SALT_BYTES);
  const derivedKey = scryptSync(password, salt, KEY_BYTES);

  return [
    PASSWORD_PREFIX,
    salt.toString('base64'),
    derivedKey.toString('base64'),
  ].join('$');
}

export function verifyPassword(password, passwordHash = '') {
  const [prefix, saltValue, keyValue] = String(passwordHash).split('$');

  if (prefix !== PASSWORD_PREFIX || !saltValue || !keyValue) {
    return false;
  }

  try {
    const salt = Buffer.from(saltValue, 'base64');
    const expectedKey = Buffer.from(keyValue, 'base64');
    const actualKey = scryptSync(password, salt, expectedKey.length);
    return timingSafeEqual(actualKey, expectedKey);
  } catch {
    return false;
  }
}
