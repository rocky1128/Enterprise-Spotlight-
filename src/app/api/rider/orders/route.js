import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '../../../../lib/server-supabase';
import { getRiderIdFromRequest } from '../../../../lib/rider-session';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const riderId = getRiderIdFromRequest(request);
  if (!riderId) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createServerSupabaseClient();

  // Get order IDs already claimed (not yet delivered)
  const { data: assignments } = await supabase
    .from('rider_assignments')
    .select('order_id')
    .neq('status', 'delivered');

  const claimedIds = (assignments || []).map((a) => a.order_id);

  // Fetch ready delivery orders
  let query = supabase
    .from('orders')
    .select('id, timestamp, status, order_type, customer_name, customer_phone, delivery_address, items, total, notes')
    .eq('status', 'ready')
    .in('order_type', ['delivery', 'Delivery'])
    .order('timestamp', { ascending: true });

  if (claimedIds.length > 0) {
    const sanitizedIds = claimedIds.map((id) => String(id).replace(/[^a-zA-Z0-9_-]/g, ''));
    query = query.not('id', 'in', `(${sanitizedIds.join(',')})`);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ message: 'Failed to load orders' }, { status: 500 });
  }

  return NextResponse.json({ orders: data || [] });
}
