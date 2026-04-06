export const RIDER_SESSION_STORAGE_KEY = 'komis_rider';

export function getStoredRiderSession() {
  try {
    const raw = window.localStorage.getItem(RIDER_SESSION_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (parsed?.rider && parsed?.accessToken) {
      return {
        rider: parsed.rider,
        accessToken: parsed.accessToken,
      };
    }

    if (parsed?.id) {
      return {
        rider: parsed,
        accessToken: '',
      };
    }

    return null;
  } catch {
    return null;
  }
}

export function persistRiderSession(rider, accessToken) {
  window.localStorage.setItem(
    RIDER_SESSION_STORAGE_KEY,
    JSON.stringify({ rider, accessToken }),
  );
}

export function clearRiderSession() {
  window.localStorage.removeItem(RIDER_SESSION_STORAGE_KEY);
}

export function buildRiderAuthHeaders(accessToken, includeJson = false) {
  const headers = {};

  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  return headers;
}
