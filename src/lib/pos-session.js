import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const POS_SESSION_PREFIX = 'pos:';
const SESSION_SEPARATOR = '.';
const TOKEN_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const HASHED_PASSWORD_PREFIX = 'sha256:';
const LEGACY_DEFAULT_POS_USERS = [
  {
    username: 'admin',
    password: 'admin5746',
    role: 'admin',
    fullName: 'Administrator',
    permissions: ['pos', 'queue', 'kitchen', 'history', 'riders', 'analytics', 'approvals', 'expenses', 'inventory'],
  },
  {
    username: 'employee',
    password: 'emp123',
    role: 'employee',
    fullName: 'Employee',
    permissions: ['pos', 'queue', 'kitchen', 'history', 'myexpenses'],
  },
  {
    username: 'nana',
    password: 'ny3452',
    role: 'employee',
    fullName: 'Nana Yaw',
    permissions: ['pos', 'queue', 'kitchen', 'history', 'myexpenses', 'inventory'],
  },
  {
    username: 'kitchen',
    password: 'kit123',
    role: 'kitchen',
    fullName: 'Kitchen Staff',
    permissions: ['kitchen'],
  },
];

function getPosSessionSecret() {
  return process.env.POS_SESSION_SECRET || process.env.SESSION_TOKEN_SECRET || '';
}

function normalizeUsername(value = '') {
  return String(value || '').trim().toLowerCase();
}

function normalizePermissions(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return [...new Set(
    value
      .map((permission) => String(permission || '').trim())
      .filter(Boolean),
  )];
}

function normalizeUser(entry = {}) {
  const username = normalizeUsername(entry.username);
  const password = String(entry.password || '');

  if (!username || !password) {
    return null;
  }

  return {
    username,
    password,
    role: String(entry.role || 'employee').trim() || 'employee',
    fullName: String(entry.fullName || entry.full_name || username).trim() || username,
    permissions: normalizePermissions(entry.permissions),
  };
}

function getPosUsers() {
  const raw = process.env.POS_STAFF_USERS_JSON || '';

  if (!raw) {
    return LEGACY_DEFAULT_POS_USERS
      .map((entry) => normalizeUser(entry))
      .filter(Boolean);
  }

  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((entry) => normalizeUser(entry))
        .filter(Boolean);
    }
  } catch {
    return [];
  }

  return [];
}

export function hasConfiguredPosUsers() {
  return getPosUsers().length > 0;
}

function buildPayload(user, issuedAt) {
  return [
    `${POS_SESSION_PREFIX}${user.username}`,
    user.role,
    String(issuedAt),
  ].join(SESSION_SEPARATOR);
}

function signPayload(payload) {
  const secret = getPosSessionSecret();
  if (!secret) {
    throw new Error('Missing POS_SESSION_SECRET or SESSION_TOKEN_SECRET');
  }

  return createHmac('sha256', secret).update(payload).digest('hex');
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left || ''), 'utf8');
  const rightBuffer = Buffer.from(String(right || ''), 'utf8');

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

function sanitizeUser(user) {
  return {
    username: user.username,
    role: user.role,
    fullName: user.fullName,
    permissions: Array.isArray(user.permissions) ? user.permissions : [],
  };
}

function verifyStoredPassword(storedPassword, providedPassword) {
  const normalizedStoredPassword = String(storedPassword || '').trim();

  if (normalizedStoredPassword.startsWith(HASHED_PASSWORD_PREFIX)) {
    const storedHex = normalizedStoredPassword.slice(HASHED_PASSWORD_PREFIX.length).trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(storedHex)) {
      return false;
    }

    const expectedBuffer = Buffer.from(storedHex, 'hex');
    const actualHex = createHash('sha256').update(String(providedPassword || ''), 'utf8').digest('hex');
    const actualBuffer = Buffer.from(actualHex, 'hex');

    if (expectedBuffer.length !== actualBuffer.length) {
      return false;
    }

    return timingSafeEqual(expectedBuffer, actualBuffer);
  }

  return safeEqual(normalizedStoredPassword, providedPassword);
}

export function verifyPosCredentials(username, password) {
  const normalizedUsername = normalizeUsername(username);
  const users = getPosUsers();
  const user = users.find((entry) => String(entry.username || '').trim().toLowerCase() === normalizedUsername);

  if (!user || !verifyStoredPassword(user.password, password)) {
    return null;
  }

  return sanitizeUser(user);
}

export function buildPosSessionToken(user) {
  const issuedAt = Date.now();
  const payload = buildPayload(user, issuedAt);
  const signature = signPayload(payload);
  return `${payload}${SESSION_SEPARATOR}${signature}`;
}

export function getPosUserFromToken(token = '') {
  if (!token.startsWith(POS_SESSION_PREFIX) || !getPosSessionSecret()) {
    return null;
  }

  const parts = token.split(SESSION_SEPARATOR);
  if (parts.length !== 4) {
    return null;
  }

  const [prefixAndUsername, role, issuedAtValue, providedSignature] = parts;
  const issuedAt = Number(issuedAtValue);
  const payload = [prefixAndUsername, role, issuedAtValue].join(SESSION_SEPARATOR);
  const expectedSignature = signPayload(payload);

  try {
    const providedBuffer = Buffer.from(providedSignature, 'hex');
    const expectedBuffer = Buffer.from(expectedSignature, 'hex');
    if (providedBuffer.length !== expectedBuffer.length || !timingSafeEqual(providedBuffer, expectedBuffer)) {
      return null;
    }
  } catch {
    return null;
  }

  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > TOKEN_MAX_AGE_MS) {
    return null;
  }

  const username = prefixAndUsername.slice(POS_SESSION_PREFIX.length).trim().toLowerCase();
  const user = getPosUsers().find((entry) => String(entry.username || '').trim().toLowerCase() === username);

  if (!user || String(user.role || '') !== role) {
    return null;
  }

  return sanitizeUser(user);
}

export function getPosUserFromRequest(request) {
  const authorization = request.headers.get('authorization') || '';
  const [scheme, token] = authorization.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return null;
  }

  return getPosUserFromToken(token);
}
