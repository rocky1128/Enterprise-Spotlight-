import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getAuthenticatedUser } from '../../../../../lib/server-supabase';
import { normalizeOrder } from '../../../../../lib/order-status';
import { verifyOrderAccessToken } from '../../../../../lib/order-access-token';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

function normalizePhone(value = '') {
  return value.replace(/\s/g, '');
}

function isLocationFresh(lastLocationAt, maxAgeMs = 2 * 60 * 1000) {
  if (!lastLocationAt) return false;
  return Date.now() - new Date(lastLocationAt).getTime() <= maxAgeMs;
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
  return normalizePhone(phone) && normalizePhone(phone) === normalizePhone(order.customer_phone);
}

export async function GET(request, { params }) {
  const order = normalizeOrder(await loadOrder(params.id));

  if (!order) {
    return NextResponse.json({ order: null }, { status: 404, headers: NO_STORE_HEADERS });
  }

  const authorized = await isAuthorizedForOrder(request, order);

  if (!authorized) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const supabase = createServerSupabaseClient();
  const { data: assignment } = await supabase
    .from('rider_assignments')
    .select('*')
    .eq('order_id', params.id)
    .neq('status', 'declined')
    .order('assigned_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  let rider = null;
  let riderPresence = null;
  if (assignment?.rider_id) {
    const [{ data: riderData }, { data: presenceData }] = await Promise.all([
      supabase
        .from('riders')
        .select('id, name, phone, profile_picture_url')
        .eq('id', assignment.rider_id)
        .maybeSingle(),
      supabase
        .from('rider_presence')
        .select('rider_id, current_order_id, last_location_at, last_latitude, last_longitude, last_accuracy, last_heading, last_speed, location_sharing_enabled')
        .eq('rider_id', assignment.rider_id)
        .maybeSingle(),
    ]);

    rider = riderData || null;
    riderPresence = presenceData || null;
  }

  const hasFreshLocation = riderPresence
    && riderPresence.location_sharing_enabled !== false
    && riderPresence.last_latitude != null
    && riderPresence.last_longitude != null
    && isLocationFresh(riderPresence.last_location_at);

  return NextResponse.json({
    order,
    assignment: assignment || null,
    rider: rider
      ? {
          id: rider.id,
          name: rider.name,
          phone: rider.phone,
          avatarUrl: rider.profile_picture_url || null,
        }
      : null,
    liveLocation: hasFreshLocation
      ? {
          latitude: riderPresence.last_latitude,
          longitude: riderPresence.last_longitude,
          accuracy: riderPresence.last_accuracy,
          heading: riderPresence.last_heading,
          speed: riderPresence.last_speed,
          updatedAt: riderPresence.last_location_at,
        }
      : null,
  }, { headers: NO_STORE_HEADERS });
}
