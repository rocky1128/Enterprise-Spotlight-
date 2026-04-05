import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getAuthenticatedUser } from '../../../../lib/server-supabase';
import { normalizeOrder } from '../../../../lib/order-status';
import { verifyOrderAccessToken } from '../../../../lib/order-access-token';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

function normalizePhone(value = '') {
  return value.replace(/\s/g, '');
}

async function loadOrder(id) {
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    return null;
  }

  return data;
}

async function isAuthorizedForOrder(request, order) {
  const { accessToken, user } = await getAuthenticatedUser(request);

  if (user && accessToken) {
    const supabase = createServerSupabaseClient(accessToken);
    const { data: profile } = await supabase
      .from('customers')
      .select('phone')
      .eq('id', user.id)
      .single();

    if (profile?.phone && normalizePhone(profile.phone) === normalizePhone(order.customer_phone)) {
      return true;
    }
  }

  // Accept secure order access token (replaces phone-in-URL)
  const accessTokenParam = request.nextUrl.searchParams.get('token') || '';
  if (accessTokenParam && verifyOrderAccessToken(order.id, order.customer_phone, accessTokenParam)) {
    return true;
  }

  // Legacy: accept phone param during transition period (to be removed)
  const phone = request.nextUrl.searchParams.get('phone') || '';
  if (normalizePhone(phone) && normalizePhone(phone) === normalizePhone(order.customer_phone)) {
    return true;
  }

  return false;
}

async function loadLatestAssignment(orderId) {
  const supabase = createServerSupabaseClient();
  const { data } = await supabase
    .from('rider_assignments')
    .select('id, rider_id, status')
    .eq('order_id', orderId)
    .neq('status', 'declined')
    .order('assigned_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return data || null;
}

function isValidRating(value) {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

function sanitizeFeedbackReasons(value) {
  if (value === undefined || value === null) {
    return null;
  }

  if (!Array.isArray(value)) {
    throw new Error('Feedback reasons must be a list.');
  }

  return [...new Set(value
    .map((reason) => `${reason}`.trim())
    .filter(Boolean)
    .slice(0, 6))];
}

function sanitizeFeedbackNote(value) {
  if (value === undefined || value === null) {
    return null;
  }

  const note = `${value}`.trim();

  if (note.length > 500) {
    throw new Error('Feedback note must be 500 characters or less.');
  }

  return note;
}

export async function GET(request, { params }) {
  const order = normalizeOrder(await loadOrder(params.id));

  if (!order) {
    return NextResponse.json({ order: null }, { status: 404, headers: NO_STORE_HEADERS });
  }

  const authorized = await isAuthorizedForOrder(request, order);

  if (authorized) {
    return NextResponse.json({ order }, { headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
}

export async function PATCH(request, { params }) {
  const order = normalizeOrder(await loadOrder(params.id));

  if (!order) {
    return NextResponse.json({ order: null }, { status: 404, headers: NO_STORE_HEADERS });
  }

  const authorized = await isAuthorizedForOrder(request, order);

  if (!authorized) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const body = await request.json();
  const hasFoodRating = body.foodRating !== undefined && body.foodRating !== null && `${body.foodRating}` !== '';
  const hasRiderRating = body.riderRating !== undefined && body.riderRating !== null && `${body.riderRating}` !== '';
  const foodRating = hasFoodRating ? Number(body.foodRating) : null;
  const hasFoodFeedbackReasons = body.foodFeedbackReasons !== undefined;
  const hasFoodFeedbackNote = body.foodFeedbackNote !== undefined;
  const hasRiderFeedbackReasons = body.riderFeedbackReasons !== undefined;
  const hasRiderFeedbackNote = body.riderFeedbackNote !== undefined;
  const isPickupOrder = order.order_type === 'in-person';
  let foodFeedbackReasons = null;
  let foodFeedbackNote = null;
  let riderFeedbackReasons = null;
  let riderFeedbackNote = null;

  try {
    foodFeedbackReasons = sanitizeFeedbackReasons(body.foodFeedbackReasons);
    foodFeedbackNote = sanitizeFeedbackNote(body.foodFeedbackNote);
    riderFeedbackReasons = sanitizeFeedbackReasons(body.riderFeedbackReasons);
    riderFeedbackNote = sanitizeFeedbackNote(body.riderFeedbackNote);
  } catch (error) {
    return NextResponse.json(
      { message: error.message || 'Could not save your feedback right now.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (!['picked_up', 'delivered'].includes(order.status)) {
    return NextResponse.json(
      { message: 'You can rate this order after it has been completed.' },
      { status: 409, headers: NO_STORE_HEADERS },
    );
  }

  if (!hasFoodRating && !hasRiderRating) {
    return NextResponse.json(
      { message: 'Choose at least one rating to save.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if ((hasFoodFeedbackReasons || hasFoodFeedbackNote) && !hasFoodRating) {
    return NextResponse.json(
      { message: 'Choose a food rating before leaving food feedback.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if ((hasRiderFeedbackReasons || hasRiderFeedbackNote) && !hasRiderRating) {
    return NextResponse.json(
      { message: 'Choose a rider rating before leaving rider feedback.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (hasFoodRating && !isValidRating(foodRating)) {
    return NextResponse.json(
      { message: 'Food rating must be between 1 and 5 stars.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const assignment = isPickupOrder ? null : await loadLatestAssignment(params.id);
  const riderRating = assignment && hasRiderRating ? Number(body.riderRating) : null;

  if (hasRiderRating && !assignment) {
    return NextResponse.json(
      { message: 'Rider rating is only available for delivery orders.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (assignment && hasRiderRating && !isValidRating(riderRating)) {
    return NextResponse.json(
      { message: 'Rider rating must be between 1 and 5 stars.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const updates = {
    rated_at: new Date().toISOString(),
  };

  if (hasFoodRating) {
    updates.food_rating = foodRating;
    updates.food_feedback_reasons = foodRating <= 3 ? (foodFeedbackReasons || []) : [];
    updates.food_feedback_note = foodRating <= 3 ? (foodFeedbackNote || null) : null;
  }

  if (assignment && hasRiderRating) {
    updates.rider_rating = riderRating;
    updates.rider_feedback_reasons = riderRating <= 3 ? (riderFeedbackReasons || []) : [];
    updates.rider_feedback_note = riderRating <= 3 ? (riderFeedbackNote || null) : null;
  }

  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from('orders')
    .update(updates)
    .eq('id', params.id)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { message: 'Could not save your feedback right now.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json({ order: normalizeOrder(data) }, { headers: NO_STORE_HEADERS });
}
