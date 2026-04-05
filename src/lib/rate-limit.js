const attempts = new Map();
const CLEANUP_INTERVAL_MS = 60 * 1000;

let lastCleanup = Date.now();

function cleanup(windowMs) {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;
  for (const [key, entry] of attempts) {
    if (now - entry.firstAttempt > windowMs) {
      attempts.delete(key);
    }
  }
}

export function checkRateLimit(key, { maxAttempts = 5, windowMs = 60 * 1000 } = {}) {
  cleanup(windowMs);
  const now = Date.now();
  const entry = attempts.get(key);

  if (!entry || now - entry.firstAttempt > windowMs) {
    attempts.set(key, { count: 1, firstAttempt: now });
    return { allowed: true, remaining: maxAttempts - 1 };
  }

  entry.count += 1;

  if (entry.count > maxAttempts) {
    const retryAfterMs = windowMs - (now - entry.firstAttempt);
    return { allowed: false, remaining: 0, retryAfterMs };
  }

  return { allowed: true, remaining: maxAttempts - entry.count };
}
