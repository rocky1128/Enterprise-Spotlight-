import { NextResponse } from 'next/server';
import { createServiceSupabaseClient } from '../../../../lib/server-supabase';
import { generateOtp, hashOtp } from '../../../../lib/otp';
import { sendOtpEmail } from '../../../../lib/email';
import { checkRateLimit } from '../../../../lib/rate-limit';

export const dynamic = 'force-dynamic';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

export async function POST(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';

  let email;

  try {
    const body = await request.json();
    email = String(body.email || '').trim().toLowerCase();
  } catch {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }

  if (!EMAIL_REGEX.test(email)) {
    return NextResponse.json({ message: 'Invalid email address.' }, { status: 400 });
  }

  // Rate limit per email: max 2 resends per minute
  const emailRl = checkRateLimit(`otp-resend:${email}`, { maxAttempts: 2, windowMs: 60 * 1000 });
  if (!emailRl.allowed) {
    return NextResponse.json(
      { message: 'Please wait before requesting another code.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(emailRl.retryAfterMs / 1000)) } },
    );
  }

  // Rate limit per IP: max 10 resends per hour
  const ipRl = checkRateLimit(`otp-resend-ip:${ip}`, { maxAttempts: 10, windowMs: 60 * 60 * 1000 });
  if (!ipRl.allowed) {
    return NextResponse.json(
      { message: 'Too many requests. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(ipRl.retryAfterMs / 1000)) } },
    );
  }

  const supabase = createServiceSupabaseClient();

  // Check that there is actually a pending OTP for this email
  const { data: pending } = await supabase
    .from('pending_otps')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (!pending) {
    return NextResponse.json(
      { message: 'No pending verification found. Please sign up again.' },
      { status: 400 },
    );
  }

  // Generate new OTP and update the row
  const otp = generateOtp();

  await supabase
    .from('pending_otps')
    .update({
      otp_hash: hashOtp(otp),
      attempts: 0,
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    })
    .eq('id', pending.id);

  try {
    await sendOtpEmail(email, otp);
  } catch {
    return NextResponse.json({ message: 'Could not send verification email. Please try again.' }, { status: 500 });
  }

  return NextResponse.json({ sent: true });
}
