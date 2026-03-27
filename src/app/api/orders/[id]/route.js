import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getAuthenticatedUser } from '../../../../lib/server-supabase';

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

export async function GET(request, { params }) {
  const order = await loadOrder(params.id);

  if (!order) {
    return NextResponse.json({ order: null }, { status: 404 });
  }

  const { accessToken, user } = await getAuthenticatedUser(request);

  if (user && accessToken) {
    const supabase = createServerSupabaseClient(accessToken);
    const { data: profile } = await supabase
      .from('customers')
      .select('phone')
      .eq('id', user.id)
      .single();

    if (profile?.phone && normalizePhone(profile.phone) === normalizePhone(order.customer_phone)) {
      return NextResponse.json({ order });
    }
  }

  const phone = request.nextUrl.searchParams.get('phone') || '';

  if (normalizePhone(phone) && normalizePhone(phone) === normalizePhone(order.customer_phone)) {
    return NextResponse.json({ order });
  }

  return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
}
