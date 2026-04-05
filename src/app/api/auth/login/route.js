import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '../../../../lib/server-supabase';
import { buildCustomerSessionToken } from '../../../../lib/customer-session-server';
import { sanitizeCustomerProfile } from '../../../../lib/customer-profile';
import { getAuthIdentifierType, normalizeAuthIdentifier } from '../../../../lib/auth-identity';
import { validatePassword, verifyPassword } from '../../../../lib/password';
import { checkRateLimit } from '../../../../lib/rate-limit';

export async function POST(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const rl = checkRateLimit(`login:${ip}`, { maxAttempts: 5, windowMs: 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { message: 'Too many login attempts. Please wait a minute and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }

  const { identifier, password } = await request.json();
  const normalizedIdentifier = normalizeAuthIdentifier(identifier);
  const identifierType = getAuthIdentifierType(normalizedIdentifier);

  if (!identifierType) {
    return NextResponse.json({ message: 'Use a valid email address or Ghana phone number.' }, { status: 400 });
  }

  const passwordError = validatePassword(password);
  if (passwordError) {
    return NextResponse.json({ message: passwordError }, { status: 400 });
  }

  const supabase = createServerSupabaseClient();
  const identifierColumn = identifierType === 'email' ? 'email' : 'phone';

  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq(identifierColumn, normalizedIdentifier)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ message: 'Could not log you in right now.' }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ message: 'No account was found for that email or phone number.' }, { status: 404 });
  }

  if (!data.password_hash) {
    return NextResponse.json(
      {
        code: 'password_setup_required',
        message: 'This account needs a password reset before you can log in.',
      },
      { status: 403 },
    );
  }

  if (!verifyPassword(password, data.password_hash)) {
    return NextResponse.json({ message: 'Incorrect password.' }, { status: 401 });
  }

  return NextResponse.json({
    accessToken: buildCustomerSessionToken(data.id),
    user: {
      id: data.id,
      email: data.email || null,
      phone: data.phone || null,
    },
    profile: sanitizeCustomerProfile(data),
  });
}
