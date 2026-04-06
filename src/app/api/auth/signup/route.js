import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '../../../../lib/server-supabase';
import { buildCustomerSessionToken } from '../../../../lib/customer-session-server';
import { sanitizeCustomerProfile } from '../../../../lib/customer-profile';
import { getAuthIdentifierType, normalizeAuthIdentifier } from '../../../../lib/auth-identity';
import { hashPassword, validatePassword } from '../../../../lib/password';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { generateOtp, hashOtp } from '../../../../lib/otp';
import { sendOtpEmail } from '../../../../lib/email';

function buildCustomerPayload({ fullName, identifier, password }) {
  const normalizedIdentifier = normalizeAuthIdentifier(identifier);
  const identifierType = getAuthIdentifierType(normalizedIdentifier);

  return {
    identifierType,
    normalizedIdentifier,
    customer: {
      id: crypto.randomUUID(),
      full_name: fullName.trim(),
      email: identifierType === 'email' ? normalizedIdentifier : null,
      phone: identifierType === 'phone' ? normalizedIdentifier : null,
      password_hash: hashPassword(password),
      created_at: new Date().toISOString(),
    },
  };
}

export async function POST(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const rl = checkRateLimit(`signup:${ip}`, { maxAttempts: 5, windowMs: 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { message: 'Too many signup attempts. Please wait a minute and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }

  const { fullName, identifier, password } = await request.json();

  if (!fullName?.trim()) {
    return NextResponse.json({ message: 'Full name is required.' }, { status: 400 });
  }

  const passwordError = validatePassword(password);
  if (passwordError) {
    return NextResponse.json({ message: passwordError }, { status: 400 });
  }

  try {
    const normalizedIdentifier = normalizeAuthIdentifier(identifier);
    const identifierType = getAuthIdentifierType(normalizedIdentifier);

    if (!identifierType) {
      return NextResponse.json({ message: 'Use a valid email address or Ghana phone number.' }, { status: 400 });
    }

    const supabase = createServerSupabaseClient();
    const identifierColumn = identifierType === 'email' ? 'email' : 'phone';

    const { data: existingCustomer, error: existingError } = await supabase
      .from('customers')
      .select('id')
      .eq(identifierColumn, normalizedIdentifier)
      .maybeSingle();

    if (existingError) {
      return NextResponse.json({ message: 'Could not create your account right now.' }, { status: 500 });
    }

    if (existingCustomer) {
      return NextResponse.json({ message: 'An account with that email or phone number already exists.' }, { status: 409 });
    }

    // --- EMAIL: send OTP instead of creating account immediately ---
    if (identifierType === 'email') {
      const otpEmailRl = checkRateLimit(`otp-send:${normalizedIdentifier}`, { maxAttempts: 3, windowMs: 60 * 1000 });
      if (!otpEmailRl.allowed) {
        return NextResponse.json(
          { message: 'Verification code already sent. Please check your email or wait a moment.' },
          { status: 429 },
        );
      }

      const otpIpRl = checkRateLimit(`otp-send-ip:${ip}`, { maxAttempts: 10, windowMs: 60 * 60 * 1000 });
      if (!otpIpRl.allowed) {
        return NextResponse.json(
          { message: 'Too many requests. Please try again later.' },
          { status: 429 },
        );
      }

      const otp = generateOtp();
      const passwordHash = hashPassword(password);

      // Upsert: replaces any existing pending OTP for this email
      const { error: upsertError } = await supabase
        .from('pending_otps')
        .upsert({
          email: normalizedIdentifier,
          otp_hash: hashOtp(otp),
          full_name: fullName.trim(),
          password_hash: passwordHash,
          attempts: 0,
          created_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        }, { onConflict: 'email' });

      if (upsertError) {
        return NextResponse.json({ message: 'Could not start verification. Please try again.' }, { status: 500 });
      }

      try {
        await sendOtpEmail(normalizedIdentifier, otp);
      } catch {
        return NextResponse.json({ message: 'Could not send verification email. Please try again.' }, { status: 500 });
      }

      return NextResponse.json({
        pendingVerification: true,
        identifierType: 'email',
      });
    }

    // --- PHONE: create account immediately (no OTP) ---
    const { customer } = buildCustomerPayload({ fullName, identifier, password });

    const { data, error } = await supabase
      .from('customers')
      .insert(customer)
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json({ message: 'Could not create your account right now.' }, { status: 500 });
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
  } catch {
    return NextResponse.json({ message: 'Could not create your account right now.' }, { status: 500 });
  }
}
