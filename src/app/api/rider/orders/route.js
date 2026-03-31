import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '../../../../lib/server-supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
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
    query = query.not('id', 'in', `(${claimedIds.join(',')})`);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ message: 'Failed to load orders' }, { status: 500 });
  }

  return NextResponse.json({ orders: data || [] });
}
