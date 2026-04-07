import { NextResponse } from 'next/server';
import { buildPosSessionToken, hasConfiguredPosUsers, verifyPosCredentials } from '../../../../lib/pos-session';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { buildPosCorsHeaders, isPosCorsOriginAllowed } from '../../../../lib/pos-cors';

export const dynamic = 'force-dynamic';

function corsHeaders(request) {
  return buildPosCorsHeaders(request, 'POST,OPTIONS');
}

function json(request, body, init = {}) {
  return NextResponse.json(body, {
    ...init,
    headers: {
      ...corsHeaders(request),
      ...(init.headers || {}),
    },
  });
}

function getClientIp(request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

function requireAllowedOrigin(request) {
  if (!isPosCorsOriginAllowed(request)) {
    return json(request, { message: 'Forbidden origin' }, { status: 403 });
  }

  return null;
}

export async function OPTIONS(request) {
  const originError = requireAllowedOrigin(request);
  if (originError) {
    return originError;
  }

  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(request),
  });
}

export async function POST(request) {
  const originError = requireAllowedOrigin(request);
  if (originError) {
    return originError;
  }

  try {
    const body = await request.json();
    const { username, password } = body || {};
    const normalizedUsername = String(username || '').trim().toLowerCase();
    const ip = getClientIp(request);

    const ipRateLimit = checkRateLimit(`pos-login-ip:${ip}`, { maxAttempts: 20, windowMs: 60 * 1000 });
    const userRateLimit = checkRateLimit(`pos-login-user:${normalizedUsername || 'unknown'}`, { maxAttempts: 10, windowMs: 60 * 1000 });

    if (!ipRateLimit.allowed || !userRateLimit.allowed) {
      const retryAfterMs = Math.max(
        ipRateLimit.retryAfterMs || 0,
        userRateLimit.retryAfterMs || 0,
      );
      return json(
        request,
        { message: 'Too many sign-in attempts. Please wait and try again.' },
        { status: 429, headers: { 'Retry-After': String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    if (!hasConfiguredPosUsers()) {
      return json(
        request,
        { message: 'POS login is unavailable right now.' },
        { status: 503 },
      );
    }

    if (!normalizedUsername || !String(password || '')) {
      return json(request, { message: 'Username and password are required.' }, { status: 400 });
    }

    const user = verifyPosCredentials(username, password);

    if (!user) {
      return json(request, { message: 'Invalid username or password' }, { status: 401 });
    }

    return json(request, {
      accessToken: buildPosSessionToken(user),
      user,
    });
  } catch {
    return json(request, { message: 'Could not sign in' }, { status: 500 });
  }
}
