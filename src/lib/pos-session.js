import { createHmac, timingSafeEqual } from 'node:crypto';

const POS_SESSION_PREFIX = 'pos:';
const SESSION_SEPARATOR = '.';
const TOKEN_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const DEFAULT_POS_USERS = [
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
  return process.env.POS_SESSION_SECRET || process.env.SESSION_TOKEN_SECRET || process.env.PAYSTACK_SECRET_KEY || '';
}

function getPosUsers() {
  const raw = process.env.POS_STAFF_USERS_JSON || '';

  if (!raw) {
    return DEFAULT_POS_USERS;
  }

  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fall back to the built-in list for compatibility.
  }

  return DEFAULT_POS_USERS;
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
    throw new Error('Missing POS_SESSION_SECRET, SESSION_TOKEN_SECRET, or PAYSTACK_SECRET_KEY');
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

export function verifyPosCredentials(username, password) {
  const normalizedUsername = String(username || '').trim().toLowerCase();
  const users = getPosUsers();
  const user = users.find((entry) => String(entry.username || '').trim().toLowerCase() === normalizedUsername);

  if (!user || !safeEqual(user.password, password)) {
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
