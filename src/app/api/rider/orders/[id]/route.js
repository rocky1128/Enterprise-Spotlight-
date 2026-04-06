import { NextResponse } from 'next/server';
import { createServiceSupabaseClient } from '../../../../../lib/server-supabase';
import { getRiderIdFromRequest } from '../../../../../lib/rider-session';

export const dynamic = 'force-dynamic';

function sanitizeDeliveryProofCode(value) {
  return `${value || ''}`.replace(/\D/g, '').slice(0, 4);
}

// GET — fetch a single order + its assignment
export async function GET(request, { params }) {
  const authenticatedRiderId = getRiderIdFromRequest(request);
  if (!authenticatedRiderId) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const { id } = params;
  const supabase = createServiceSupabaseClient();
  const { data: rider } = await supabase
    .from('riders')
    .select('id, is_active')
    .eq('id', authenticatedRiderId)
    .maybeSingle();

  if (!rider?.is_active) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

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

  if (assignmentResult.data?.rider_id && assignmentResult.data.rider_id !== authenticatedRiderId) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }

  return NextResponse.json({
    order: orderResult.data,
    assignment: assignmentResult.data || null,
  });
}

// PATCH — claim, mark picked up, or mark delivered
export async function PATCH(request, { params }) {
  const authenticatedRiderId = getRiderIdFromRequest(request);
  if (!authenticatedRiderId) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const { id } = params;
  const { action, deliveryCode } = await request.json();

  if (!action) {
    return NextResponse.json({ message: 'action is required' }, { status: 400 });
  }

  // Use the authenticated rider ID, ignoring any riderId from the body to prevent spoofing
  const effectiveRiderId = authenticatedRiderId;

  const supabase = createServiceSupabaseClient();
  const { data: rider } = await supabase
    .from('riders')
    .select('id, is_active')
    .eq('id', authenticatedRiderId)
    .maybeSingle();

  if (!rider?.is_active) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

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
      .insert({ order_id: id, rider_id: effectiveRiderId, status: 'accepted' });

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
      .eq('rider_id', effectiveRiderId)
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
    const [{ data: assignment }, { data: order }] = await Promise.all([
      supabase
        .from('rider_assignments')
        .select('id, rider_id, status')
        .eq('order_id', id)
        .eq('rider_id', effectiveRiderId)
        .single(),
      supabase
        .from('orders')
        .select('id, order_type, delivery_proof_code')
        .eq('id', id)
        .single(),
    ]);

    if (!assignment) {
      return NextResponse.json({ message: 'Assignment not found' }, { status: 404 });
    }

    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 });
    }

    if (assignment.status !== 'picked_up') {
      return NextResponse.json({ message: 'Order must be picked up before you can mark it delivered' }, { status: 409 });
    }

    if (order.order_type !== 'in-person') {
      const submittedCode = sanitizeDeliveryProofCode(deliveryCode);

      if (!/^\d{4}$/.test(submittedCode)) {
        return NextResponse.json({ message: 'Enter the customer\'s 4-digit delivery code' }, { status: 400 });
      }

      if (!order.delivery_proof_code) {
        return NextResponse.json({ message: 'Delivery code is not available for this order yet' }, { status: 409 });
      }

      if (submittedCode !== order.delivery_proof_code) {
        return NextResponse.json({ message: 'That delivery code does not match this order' }, { status: 400 });
      }
    }

    const [assignErr, orderErr] = await Promise.all([
      supabase
        .from('rider_assignments')
        .update({ status: 'delivered', delivered_at: now })
        .eq('id', assignment.id)
        .then(({ error }) => error),
      supabase
        .from('orders')
        .update({ status: 'delivered', completed_at: now, last_modified: now, delivery_proof_verified_at: now })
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
