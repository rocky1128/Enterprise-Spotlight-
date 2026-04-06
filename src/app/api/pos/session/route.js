import { NextResponse } from 'next/server';
import { buildPosSessionToken, verifyPosCredentials } from '../../../../lib/pos-session';

export const dynamic = 'force-dynamic';

function corsHeaders(request) {
  const origin = request.headers.get('origin') || '*';

  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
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

export async function OPTIONS(request) {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(request),
  });
}

export async function POST(request) {
  try {
    const { username, password } = await request.json();
    const user = verifyPosCredentials(username, password);

    if (!user) {
      return json(request, { message: 'Invalid username or password' }, { status: 401 });
    }

    return json(request, {
      accessToken: buildPosSessionToken(user),
      user,
    });
  } catch (error) {
    return json(request, { message: error?.message || 'Could not sign in' }, { status: 500 });
  }
}
