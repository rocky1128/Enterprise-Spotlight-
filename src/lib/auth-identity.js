import { normalizeGhanaPhone } from './ghana-phone';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

export function normalizeAuthIdentifier(value = '') {
  const normalized = value.trim().replace(/\s/g, '');

  if (!normalized) {
    return '';
  }

  if (EMAIL_REGEX.test(normalized)) {
    return normalized;
  }

  return normalizeGhanaPhone(normalized) || normalized;
}

export function getAuthIdentifierType(value = '') {
  const normalized = normalizeAuthIdentifier(value);

  if (!normalized) return null;
  if (EMAIL_REGEX.test(normalized)) return 'email';
  if (normalizeGhanaPhone(normalized)) return 'phone';
  return null;
}

export function getAuthIdentifierError(value = '') {
  const normalized = normalizeAuthIdentifier(value);

  if (!normalized) {
    return 'Enter your email address or Ghana phone number.';
  }

  if (!getAuthIdentifierType(normalized)) {
    return 'Use a valid email address or Ghana phone number such as 0241234567.';
  }

  return '';
}
