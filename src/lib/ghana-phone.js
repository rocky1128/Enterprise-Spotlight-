export const GHANA_PHONE_REGEX = /^(?:0[235]\d{8}|(?:\+233|233)[235]\d{8})$/;

export function sanitizeGhanaPhone(value = '') {
  return String(value || '').trim().replace(/[\s\-()]/g, '');
}

export function normalizeGhanaPhone(value = '') {
  const sanitized = sanitizeGhanaPhone(value);

  if (!sanitized) {
    return '';
  }

  if (/^0[235]\d{8}$/.test(sanitized)) {
    return `+233${sanitized.slice(1)}`;
  }

  if (/^233[235]\d{8}$/.test(sanitized)) {
    return `+${sanitized}`;
  }

  if (/^\+233[235]\d{8}$/.test(sanitized)) {
    return sanitized;
  }

  return '';
}

export function isValidGhanaPhone(value = '') {
  return Boolean(normalizeGhanaPhone(value));
}

export function formatGhanaPhoneForDisplay(value = '') {
  const normalized = normalizeGhanaPhone(value);

  if (!normalized) {
    return sanitizeGhanaPhone(value);
  }

  return `0${normalized.slice(4)}`;
}
