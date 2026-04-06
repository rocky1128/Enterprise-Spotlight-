import { NextResponse } from 'next/server';
import { createServiceSupabaseClient } from '../../../../lib/server-supabase';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { buildRiderSessionToken } from '../../../../lib/rider-session';
import { hashPassword, verifyPassword } from '../../../../lib/password';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const rl = checkRateLimit(`rider-auth:${ip}`, { maxAttempts: 3, windowMs: 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { message: 'Too many login attempts. Please wait and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }

  const { phone, pin } = await request.json();

  if (!phone?.trim() || !pin?.trim()) {
    return NextResponse.json({ message: 'Phone and PIN are required' }, { status: 400 });
  }

  if (!/^\d{4}$/.test(pin)) {
    return NextResponse.json({ message: 'PIN must be exactly 4 digits' }, { status: 400 });
  }

  const supabase = createServiceSupabaseClient();

  const { data: existing } = await supabase
    .from('riders')
    .select('id, name, phone, pin, is_active')
    .eq('phone', phone.trim())
    .single();

  if (existing) {
    if (!existing.is_active) {
      return NextResponse.json({ message: 'This account has been deactivated. Contact your manager.' }, { status: 403 });
    }

    const usesHashedPin = String(existing.pin || '').includes('$');
    const pinMatches = usesHashedPin
      ? verifyPassword(pin, existing.pin)
      : existing.pin === pin;

    if (!pinMatches) {
      return NextResponse.json({ message: 'Incorrect PIN' }, { status: 401 });
    }

    if (!usesHashedPin) {
      await supabase
        .from('riders')
        .update({ pin: hashPassword(pin) })
        .eq('id', existing.id);
    }

    return NextResponse.json({
      rider: { id: existing.id, name: existing.name, phone: existing.phone },
      accessToken: buildRiderSessionToken(existing.id),
    });
  }

  return NextResponse.json(
    { message: 'No rider account was found for that phone number. Contact your manager.' },
    { status: 404 },
  );
}
