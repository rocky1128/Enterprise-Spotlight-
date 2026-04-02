const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
const GHANA_PHONE_REGEX = /^0[235]\d{8}$/;

export function normalizeAuthIdentifier(value = '') {
  return value.trim().replace(/\s/g, '');
}

export function getAuthIdentifierType(value = '') {
  const normalized = normalizeAuthIdentifier(value);

  if (!normalized) return null;
  if (EMAIL_REGEX.test(normalized)) return 'email';
  if (GHANA_PHONE_REGEX.test(normalized)) return 'phone';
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
