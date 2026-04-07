import { NextResponse } from 'next/server';
import { createServiceSupabaseClient, getAuthenticatedUser } from '../../../lib/server-supabase';
import { checkRateLimit } from '../../../lib/rate-limit';
import { normalizeGhanaPhone } from '../../../lib/ghana-phone';

export const dynamic = 'force-dynamic';

export const REFERRAL_DISCOUNT = 10; // GHS 10 off for new customers using a referral code
export const REFERRER_BONUS_POINTS = 50; // bonus loyalty points for the referrer
const PAID_ORDER_STATUSES = new Set(['paid', 'preparing', 'ready', 'dispatched', 'on_the_way', 'delivered', 'picked_up']);
const REFERRAL_CODE_REGEX = /^[A-Z0-9]{6,16}$/;

function generateCode(userId) {
  // Deterministic but short: first 6 chars of userId + 4 random chars
  const base = userId.replace(/-/g, '').slice(0, 6).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${base}${rand}`;
}

function getClientIp(request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

function normalizeCode(value = '') {
  return String(value || '').trim().toUpperCase();
}

function normalizePhone(value = '') {
  return normalizeGhanaPhone(value) || String(value || '').replace(/\s/g, '');
}

function isNoRowsError(error) {
  return error?.code === 'PGRST116';
}

function isUniqueViolation(error) {
  return error?.code === '23505';
}

async function getCustomerById(supabase, customerId) {
  const { data, error } = await supabase
    .from('customers')
    .select('id, phone, referral_code')
    .eq('id', customerId)
    .maybeSingle();

  if (error && !isNoRowsError(error)) {
    throw error;
  }

  return data || null;
}

async function getOrderById(supabase, orderId) {
  const { data, error } = await supabase
    .from('orders')
    .select('id, status, customer_phone')
    .eq('id', orderId)
    .maybeSingle();

  if (error && !isNoRowsError(error)) {
    throw error;
  }

  return data || null;
}

async function awardReferralBonus(supabase, referrerId) {
  const { data: existing, error: existingError } = await supabase
    .from('loyalty_points')
    .select('points_balance, lifetime_points')
    .eq('customer_id', referrerId)
    .maybeSingle();

  if (existingError && !isNoRowsError(existingError)) {
    throw existingError;
  }

  const currentBalance = existing?.points_balance ?? 0;
  const currentLifetime = existing?.lifetime_points ?? 0;

  const { error: upsertError } = await supabase
    .from('loyalty_points')
    .upsert({
      customer_id: referrerId,
      points_balance: currentBalance + REFERRER_BONUS_POINTS,
      lifetime_points: currentLifetime + REFERRER_BONUS_POINTS,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'customer_id' });

  if (upsertError) {
    throw upsertError;
  }
}

// GET: get or create the referral code for the authenticated user
export async function GET(request) {
  const { user } = await getAuthenticatedUser(request);

  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createServiceSupabaseClient();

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
  const ip = getClientIp(request);
  const rateLimit = checkRateLimit(`referral:${ip}`, { maxAttempts: 30, windowMs: 60 * 1000 });
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { message: 'Too many referral attempts. Please wait and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(rateLimit.retryAfterMs / 1000)) } },
    );
  }

  let code;
  let action;
  let orderId;

  try {
    const body = await request.json();
    code = normalizeCode(body.code);
    action = String(body.action || '').trim().toLowerCase();
    orderId = String(body.orderId || '').trim();
  } catch {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }

  if (!code || !REFERRAL_CODE_REGEX.test(code)) {
    return NextResponse.json({ message: 'Referral code is required' }, { status: 400 });
  }

  const supabase = createServiceSupabaseClient();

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
    const { user, accessToken } = await getAuthenticatedUser(request);
    if (!user || !accessToken) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    if (!orderId) {
      return NextResponse.json({ message: 'Order ID is required to apply a referral code.' }, { status: 400 });
    }

    if (referrer.id === user.id) {
      return NextResponse.json({ message: 'You cannot use your own referral code.' }, { status: 400 });
    }

    try {
      const [customer, order] = await Promise.all([
        getCustomerById(supabase, user.id),
        getOrderById(supabase, orderId),
      ]);

      if (!customer) {
        return NextResponse.json({ message: 'Could not verify your account.' }, { status: 403 });
      }

      if (!order) {
        return NextResponse.json({ message: 'Order not found.' }, { status: 404 });
      }

      if (!PAID_ORDER_STATUSES.has(String(order.status || '').toLowerCase())) {
        return NextResponse.json({ message: 'Referral bonus can only be applied after payment is confirmed.' }, { status: 409 });
      }

      const customerPhone = normalizePhone(customer.phone || '');
      const orderPhone = normalizePhone(order.customer_phone || '');

      if (!customerPhone || !orderPhone || customerPhone !== orderPhone) {
        return NextResponse.json({ message: 'You are not allowed to apply a referral code to this order.' }, { status: 403 });
      }

      let redemptionId = null;
      const { data: redemption, error: redemptionError } = await supabase
        .from('referral_redemptions')
        .insert({
          order_id: order.id,
          referred_customer_id: user.id,
          referrer_customer_id: referrer.id,
          referral_code: code,
          bonus_points: REFERRER_BONUS_POINTS,
          created_at: new Date().toISOString(),
        })
        .select('id')
        .single();

      if (isUniqueViolation(redemptionError)) {
        return NextResponse.json({
          success: true,
          discount: REFERRAL_DISCOUNT,
          alreadyApplied: true,
        });
      }

      if (redemptionError) {
        return NextResponse.json({ message: 'Could not apply referral code right now.' }, { status: 500 });
      }

      redemptionId = redemption?.id || null;

      try {
        await awardReferralBonus(supabase, referrer.id);
      } catch {
        if (redemptionId) {
          await supabase
            .from('referral_redemptions')
            .delete()
            .eq('id', redemptionId);
        }
        return NextResponse.json({ message: 'Could not award referral bonus' }, { status: 500 });
      }

      return NextResponse.json({ success: true, discount: REFERRAL_DISCOUNT });
    } catch {
      return NextResponse.json({ message: 'Could not apply referral code right now.' }, { status: 500 });
    }
  }

  return NextResponse.json({ message: 'Invalid action' }, { status: 400 });
}
