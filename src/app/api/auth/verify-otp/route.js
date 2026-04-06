import { NextResponse } from 'next/server';
import { createServiceSupabaseClient } from '../../../../lib/server-supabase';
import { buildCustomerSessionToken } from '../../../../lib/customer-session-server';
import { sanitizeCustomerProfile } from '../../../../lib/customer-profile';
import { verifyOtp } from '../../../../lib/otp';
import { checkRateLimit } from '../../../../lib/rate-limit';

export const dynamic = 'force-dynamic';

const MAX_OTP_ATTEMPTS = 5;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
const OTP_REGEX = /^\d{6}$/;

export async function POST(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const rl = checkRateLimit(`otp-verify:${ip}`, { maxAttempts: 10, windowMs: 60 * 1000 });

  if (!rl.allowed) {
    return NextResponse.json(
      { message: 'Too many attempts. Please wait a minute and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }

  let email;
  let code;

  try {
    const body = await request.json();
    email = String(body.email || '').trim().toLowerCase();
    code = String(body.code || '').trim();
  } catch {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }

  if (!EMAIL_REGEX.test(email)) {
    return NextResponse.json({ message: 'Invalid email address.' }, { status: 400 });
  }

  if (!OTP_REGEX.test(code)) {
    return NextResponse.json({ message: 'Enter a valid 6-digit code.' }, { status: 400 });
  }

  const supabase = createServiceSupabaseClient();

  // Look up the pending OTP (only non-expired)
  const { data: pending, error: pendingError } = await supabase
    .from('pending_otps')
    .select('*')
    .eq('email', email)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();

  if (pendingError || !pending) {
    return NextResponse.json(
      { message: 'No pending verification found, or the code has expired. Please sign up again.' },
      { status: 400 },
    );
  }

  // Check attempt limit
  if (pending.attempts >= MAX_OTP_ATTEMPTS) {
    await supabase.from('pending_otps').delete().eq('id', pending.id);
    return NextResponse.json(
      { message: 'Too many failed attempts. Please sign up again to get a new code.' },
      { status: 400 },
    );
  }

  // Verify the code
  if (!verifyOtp(code, pending.otp_hash)) {
    const remaining = MAX_OTP_ATTEMPTS - pending.attempts - 1;
    await supabase
      .from('pending_otps')
      .update({ attempts: pending.attempts + 1 })
      .eq('id', pending.id);

    return NextResponse.json(
      { message: remaining > 0 ? `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.` : 'Incorrect code. Please sign up again to get a new code.' },
      { status: 400 },
    );
  }

  // OTP is correct — create the customer account
  const customerId = crypto.randomUUID();

  const { data: customer, error: insertError } = await supabase
    .from('customers')
    .insert({
      id: customerId,
      full_name: pending.full_name,
      email: pending.email,
      phone: pending.phone || null,
      password_hash: pending.password_hash,
      created_at: new Date().toISOString(),
    })
    .select('*')
    .single();

  if (insertError) {
    // Could be a race condition where someone else created the account
    if (insertError.code === '23505') {
      await supabase.from('pending_otps').delete().eq('id', pending.id);
      return NextResponse.json(
        { message: 'An account with this email already exists. Please log in instead.' },
        { status: 409 },
      );
    }

    return NextResponse.json({ message: 'Could not create your account right now.' }, { status: 500 });
  }

  // Clean up the pending OTP
  await supabase.from('pending_otps').delete().eq('id', pending.id);

  // Also clean up any other expired OTPs while we are here
  await supabase.from('pending_otps').delete().lt('expires_at', new Date().toISOString());

  return NextResponse.json({
    accessToken: buildCustomerSessionToken(customer.id),
    user: {
      id: customer.id,
      email: customer.email || null,
      phone: customer.phone || null,
    },
    profile: sanitizeCustomerProfile(customer),
  });
}
