import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '../../../../lib/server-supabase';
import { normalizeAuthIdentifier } from '../../../../lib/auth-identity';
import { hashPassword, validatePassword } from '../../../../lib/password';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { generateOtp, hashOtp } from '../../../../lib/otp';
import { sendOtpEmail } from '../../../../lib/email';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
const GHANA_PHONE_REGEX = /^(?:\+233|0)(2[034567]|5[0456])\d{7}$/;

/** Normalize a Ghana phone number to +233 format */
function normalizePhone(raw) {
  const digits = raw.replace(/[\s\-()]/g, '');
  if (digits.startsWith('0')) return `+233${digits.slice(1)}`;
  if (digits.startsWith('233')) return `+${digits}`;
  return digits; // already +233...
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

  const { fullName, email, phone, password } = await request.json();

  if (!fullName?.trim()) {
    return NextResponse.json({ message: 'Full name is required.' }, { status: 400 });
  }

  const normalizedEmail = normalizeAuthIdentifier(email);
  if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
    return NextResponse.json({ message: 'Enter a valid email address.' }, { status: 400 });
  }

  const trimmedPhone = (phone || '').replace(/[\s\-()]/g, '');
  if (!trimmedPhone || !GHANA_PHONE_REGEX.test(trimmedPhone)) {
    return NextResponse.json({ message: 'Enter a valid Ghana phone number (e.g. 0241234567).' }, { status: 400 });
  }
  const normalizedPhone = normalizePhone(trimmedPhone);

  const passwordError = validatePassword(password);
  if (passwordError) {
    return NextResponse.json({ message: passwordError }, { status: 400 });
  }

  try {
    const supabase = createServerSupabaseClient();

    // Check if email or phone already exists
    const { data: existingByEmail, error: emailCheckErr } = await supabase
      .from('customers')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (emailCheckErr) {
      return NextResponse.json({ message: 'Could not create your account right now.' }, { status: 500 });
    }
    if (existingByEmail) {
      return NextResponse.json({ message: 'An account with that email already exists.' }, { status: 409 });
    }

    const { data: existingByPhone, error: phoneCheckErr } = await supabase
      .from('customers')
      .select('id')
      .eq('phone', normalizedPhone)
      .maybeSingle();

    if (phoneCheckErr) {
      return NextResponse.json({ message: 'Could not create your account right now.' }, { status: 500 });
    }
    if (existingByPhone) {
      return NextResponse.json({ message: 'An account with that phone number already exists.' }, { status: 409 });
    }

    // Rate-limit OTP sends per email
    const otpEmailRl = checkRateLimit(`otp-send:${normalizedEmail}`, { maxAttempts: 3, windowMs: 60 * 1000 });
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
        email: normalizedEmail,
        phone: normalizedPhone,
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
      await sendOtpEmail(normalizedEmail, otp);
    } catch {
      return NextResponse.json({ message: 'Could not send verification email. Please try again.' }, { status: 500 });
    }

    return NextResponse.json({
      pendingVerification: true,
      identifierType: 'email',
    });
  } catch {
    return NextResponse.json({ message: 'Could not create your account right now.' }, { status: 500 });
  }
}
