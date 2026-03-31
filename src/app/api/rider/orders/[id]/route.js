import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '../../../../../lib/server-supabase';

export const dynamic = 'force-dynamic';

// GET — fetch a single order + its assignment
export async function GET(request, { params }) {
  const { id } = params;
  const supabase = createServerSupabaseClient();

  const [orderResult, assignmentResult] = await Promise.all([
    supabase
      .from('orders')
      .select('id, timestamp, status, order_type, customer_name, customer_phone, delivery_address, items, total, notes')
      .eq('id', id)
      .single(),
    supabase
      .from('rider_assignments')
      .select('*')
      .eq('order_id', id)
      .maybeSingle(),
  ]);

  if (orderResult.error || !orderResult.data) {
    return NextResponse.json({ message: 'Order not found' }, { status: 404 });
  }

  return NextResponse.json({
    order: orderResult.data,
    assignment: assignmentResult.data || null,
  });
}

// PATCH — claim, mark picked up, or mark delivered
export async function PATCH(request, { params }) {
  const { id } = params;
  const { riderId, action } = await request.json();

  if (!riderId || !action) {
    return NextResponse.json({ message: 'riderId and action are required' }, { status: 400 });
  }

  const supabase = createServerSupabaseClient();
  const now = new Date().toISOString();

  if (action === 'claim') {
    // Check not already assigned
    const { data: existing } = await supabase
      .from('rider_assignments')
      .select('id')
      .eq('order_id', id)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ message: 'Order already claimed by another rider' }, { status: 409 });
    }

    const { error } = await supabase
      .from('rider_assignments')
      .insert({ order_id: id, rider_id: riderId, status: 'accepted' });

    if (error) {
      return NextResponse.json({ message: 'Could not claim order' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  }

  if (action === 'pickup') {
    // Verify this rider owns the assignment
    const { data: assignment } = await supabase
      .from('rider_assignments')
      .select('id, rider_id')
      .eq('order_id', id)
      .eq('rider_id', riderId)
      .single();

    if (!assignment) {
      return NextResponse.json({ message: 'Assignment not found' }, { status: 404 });
    }

    const [assignErr, orderErr] = await Promise.all([
      supabase
        .from('rider_assignments')
        .update({ status: 'picked_up', picked_up_at: now })
        .eq('id', assignment.id)
        .then(({ error }) => error),
      supabase
        .from('orders')
        .update({ status: 'dispatched', last_modified: now })
        .eq('id', id)
        .then(({ error }) => error),
    ]);

    if (assignErr || orderErr) {
      return NextResponse.json({ message: 'Could not update status' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  }

  if (action === 'deliver') {
    const { data: assignment } = await supabase
      .from('rider_assignments')
      .select('id, rider_id')
      .eq('order_id', id)
      .eq('rider_id', riderId)
      .single();

    if (!assignment) {
      return NextResponse.json({ message: 'Assignment not found' }, { status: 404 });
    }

    const [assignErr, orderErr] = await Promise.all([
      supabase
        .from('rider_assignments')
        .update({ status: 'delivered', delivered_at: now })
        .eq('id', assignment.id)
        .then(({ error }) => error),
      supabase
        .from('orders')
        .update({ status: 'delivered', completed_at: now, last_modified: now })
        .eq('id', id)
        .then(({ error }) => error),
    ]);

    if (assignErr || orderErr) {
      return NextResponse.json({ message: 'Could not mark as delivered' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ message: 'Unknown action' }, { status: 400 });
}
