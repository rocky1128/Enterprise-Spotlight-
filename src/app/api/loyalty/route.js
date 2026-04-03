import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getAuthenticatedUser } from '../../../lib/server-supabase';

export const dynamic = 'force-dynamic';

// Points rate: 1 point per order placed
export const POINTS_PER_ORDER = 1;
// Redemption rate: 100 points = GHS 10 discount
export const POINTS_REDEMPTION_RATE = 10; // GHS per 100 points
export const POINTS_REDEMPTION_UNIT = 100; // points needed per unit

function createBalancePayload(data = {}, extra = {}) {
  return {
    balance: data?.points_balance ?? 0,
    lifetime: data?.lifetime_points ?? 0,
    redemptionRate: POINTS_REDEMPTION_RATE,
    redemptionUnit: POINTS_REDEMPTION_UNIT,
    ...extra,
  };
}

function isNoRowsError(error) {
  return error?.code === 'PGRST116';
}

function isUnavailableLoyaltyTable(error) {
  const code = String(error?.code || '').toUpperCase();
  const message = String(error?.message || '').toLowerCase();

  return code === '42P01'
    || code === 'PGRST205'
    || (message.includes('loyalty_points') && (
      message.includes('does not exist')
      || message.includes('schema cache')
      || message.includes('could not find the table')
    ));
}

// GET: fetch loyalty points balance for the authenticated user
export async function GET(request) {
  const { user, accessToken } = await getAuthenticatedUser(request);

  if (!user || !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createServerSupabaseClient(accessToken);
  const { data, error } = await supabase
    .from('loyalty_points')
    .select('points_balance, lifetime_points')
    .eq('customer_id', user.id)
    .single();

  if (error && !isNoRowsError(error) && !isUnavailableLoyaltyTable(error)) {
    return NextResponse.json({ message: 'Failed to fetch loyalty points' }, { status: 500 });
  }

  return NextResponse.json(createBalancePayload(data, {
    disabled: Boolean(error && isUnavailableLoyaltyTable(error)),
  }));
}

// POST: award points after a confirmed order
export async function POST(request) {
  const { user, accessToken } = await getAuthenticatedUser(request);

  if (!user || !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const { action, orderTotal, pointsToRedeem } = await request.json();
  const supabase = createServerSupabaseClient(accessToken);

  if (action === 'award') {
    const pointsEarned = POINTS_PER_ORDER;

    const { data: existing, error: existingError } = await supabase
      .from('loyalty_points')
      .select('points_balance, lifetime_points')
      .eq('customer_id', user.id)
      .single();

    if (existingError && !isNoRowsError(existingError)) {
      if (isUnavailableLoyaltyTable(existingError)) {
        return NextResponse.json(createBalancePayload({}, {
          success: true,
          disabled: true,
          pointsEarned: 0,
          newBalance: 0,
        }));
      }

      return NextResponse.json({ message: 'Failed to award points' }, { status: 500 });
    }

    const currentBalance = existing?.points_balance ?? 0;
    const currentLifetime = existing?.lifetime_points ?? 0;

    const { error } = await supabase
      .from('loyalty_points')
      .upsert({
        customer_id: user.id,
        points_balance: currentBalance + pointsEarned,
        lifetime_points: currentLifetime + pointsEarned,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'customer_id' });

    if (error) {
      if (isUnavailableLoyaltyTable(error)) {
        return NextResponse.json(createBalancePayload({}, {
          success: true,
          disabled: true,
          pointsEarned: 0,
          newBalance: currentBalance,
        }));
      }

      return NextResponse.json({ message: 'Failed to award points' }, { status: 500 });
    }

    return NextResponse.json({ success: true, pointsEarned, newBalance: currentBalance + pointsEarned });
  }

  if (action === 'redeem') {
    if (!pointsToRedeem || pointsToRedeem < POINTS_REDEMPTION_UNIT) {
      return NextResponse.json({ message: `Minimum redemption is ${POINTS_REDEMPTION_UNIT} points` }, { status: 400 });
    }

    // Must be a multiple of the unit
    const units = Math.floor(pointsToRedeem / POINTS_REDEMPTION_UNIT);
    const validPoints = units * POINTS_REDEMPTION_UNIT;
    const discount = units * POINTS_REDEMPTION_RATE;

    const { data: existing, error: existingError } = await supabase
      .from('loyalty_points')
      .select('points_balance')
      .eq('customer_id', user.id)
      .single();

    if (existingError && !isNoRowsError(existingError)) {
      if (isUnavailableLoyaltyTable(existingError)) {
        return NextResponse.json(createBalancePayload({}, {
          success: false,
          disabled: true,
          message: 'Loyalty rewards are not available right now.',
          pointsRedeemed: 0,
          discount: 0,
          newBalance: 0,
        }));
      }

      return NextResponse.json({ message: 'Failed to redeem points' }, { status: 500 });
    }

    const currentBalance = existing?.points_balance ?? 0;

    if (currentBalance < validPoints) {
      return NextResponse.json({ message: 'Insufficient points' }, { status: 400 });
    }

    const { error } = await supabase
      .from('loyalty_points')
      .update({
        points_balance: currentBalance - validPoints,
        updated_at: new Date().toISOString(),
      })
      .eq('customer_id', user.id);

    if (error) {
      if (isUnavailableLoyaltyTable(error)) {
        return NextResponse.json(createBalancePayload({}, {
          success: false,
          disabled: true,
          message: 'Loyalty rewards are not available right now.',
          pointsRedeemed: 0,
          discount: 0,
          newBalance: currentBalance,
        }));
      }

      return NextResponse.json({ message: 'Failed to redeem points' }, { status: 500 });
    }

    return NextResponse.json({ success: true, pointsRedeemed: validPoints, discount, newBalance: currentBalance - validPoints });
  }

  return NextResponse.json({ message: 'Invalid action' }, { status: 400 });
}
