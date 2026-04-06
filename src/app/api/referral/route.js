import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getAuthenticatedUser } from '../../../lib/server-supabase';

export const dynamic = 'force-dynamic';

export const REFERRAL_DISCOUNT = 10; // GHS 10 off for new customers using a referral code
export const REFERRER_BONUS_POINTS = 50; // bonus loyalty points for the referrer

function generateCode(userId) {
  // Deterministic but short: first 6 chars of userId + 4 random chars
  const base = userId.replace(/-/g, '').slice(0, 6).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${base}${rand}`;
}

// GET: get or create the referral code for the authenticated user
export async function GET(request) {
  const { user, accessToken } = await getAuthenticatedUser(request);

  if (!user || !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createServerSupabaseClient(accessToken);

  // Check if user already has a referral code in customers table
  const { data: customer } = await supabase
    .from('customers')
    .select('referral_code')
    .eq('id', user.id)
    .single();

  if (customer?.referral_code) {
    return NextResponse.json({ code: customer.referral_code, discount: REFERRAL_DISCOUNT });
  }

  // Generate and save a new code
  const newCode = generateCode(user.id);
  await supabase
    .from('customers')
    .update({ referral_code: newCode })
    .eq('id', user.id);

  return NextResponse.json({ code: newCode, discount: REFERRAL_DISCOUNT });
}

// POST: validate a referral code at checkout
export async function POST(request) {
  let code;
  let action;

  try {
    const body = await request.json();
    code = body.code;
    action = body.action;
  } catch {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }

  if (!code) {
    return NextResponse.json({ message: 'Referral code is required' }, { status: 400 });
  }

  const supabase = createServerSupabaseClient();

  // Find the referrer
  const { data: referrer } = await supabase
    .from('customers')
    .select('id, full_name, referral_code')
    .eq('referral_code', code.toUpperCase().trim())
    .single();

  if (!referrer) {
    return NextResponse.json({ valid: false, message: 'Invalid referral code' });
  }

  if (action === 'validate') {
    return NextResponse.json({ valid: true, discount: REFERRAL_DISCOUNT, referrerName: referrer.full_name });
  }

  if (action === 'apply') {
    // Award bonus loyalty points to the referrer
    const { data: existing } = await supabase
      .from('loyalty_points')
      .select('points_balance, lifetime_points')
      .eq('customer_id', referrer.id)
      .single();

    const currentBalance = existing?.points_balance ?? 0;
    const currentLifetime = existing?.lifetime_points ?? 0;

    const { error: upsertError } = await supabase
      .from('loyalty_points')
      .upsert({
        customer_id: referrer.id,
        points_balance: currentBalance + REFERRER_BONUS_POINTS,
        lifetime_points: currentLifetime + REFERRER_BONUS_POINTS,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'customer_id' });

    if (upsertError) {
      return NextResponse.json({ message: 'Could not award referral bonus' }, { status: 500 });
    }

    return NextResponse.json({ success: true, discount: REFERRAL_DISCOUNT });
  }

  return NextResponse.json({ message: 'Invalid action' }, { status: 400 });
}
