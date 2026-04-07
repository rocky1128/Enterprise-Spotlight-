import { NextResponse } from 'next/server';
import { createServiceSupabaseClient } from '../../../lib/server-supabase';
import { getPosUserFromRequest } from '../../../lib/pos-session';
import { sendAssignedOrderPushNotification } from '../../../lib/rider-push';
import { buildPosCorsHeaders, isPosCorsOriginAllowed } from '../../../lib/pos-cors';

export const dynamic = 'force-dynamic';

const ALLOWED_RESOURCES = new Set([
  'orders',
  'expenses',
  'inventory',
  'inventory-resets',
  'riders',
  'rider-presence',
  'rider-assignments',
]);

function corsHeaders(request) {
  return buildPosCorsHeaders(request, 'GET,POST,OPTIONS');
}

function json(request, body, init = {}) {
  return NextResponse.json(body, {
    ...init,
    headers: {
      ...corsHeaders(request),
      ...(init.headers || {}),
    },
  });
}

function hasPermission(user, permission) {
  return user?.role === 'admin' || user?.permissions?.includes(permission);
}

function requireUser(request) {
  const user = getPosUserFromRequest(request);
  if (!user) {
    return { error: json(request, { message: 'Unauthorized' }, { status: 401 }), user: null };
  }

  return { error: null, user };
}

function assertPermission(request, user, permission) {
  if (!hasPermission(user, permission)) {
    return json(request, { message: 'Forbidden' }, { status: 403 });
  }

  return null;
}

function requireAllowedOrigin(request) {
  if (!isPosCorsOriginAllowed(request)) {
    return json(request, { message: 'Forbidden origin' }, { status: 403 });
  }

  return null;
}

async function listOrders(supabase) {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .order('timestamp', { ascending: false });

  if (error) throw error;
  return data || [];
}

async function listExpenses(supabase, user, request) {
  let query = supabase
    .from('expenses')
    .select('*');

  if (user.role !== 'admin' && user.fullName) {
    query = query.or(`status.eq.approved,"by".eq.${user.fullName}`);
  }

  const startDate = request.nextUrl.searchParams.get('startDate');
  const endDate = request.nextUrl.searchParams.get('endDate');

  if (startDate && user.role === 'admin') {
    query = query.gte('timestamp', new Date(startDate).toISOString());
  }

  if (endDate && user.role === 'admin') {
    const inclusiveEndDate = new Date(endDate);
    inclusiveEndDate.setDate(inclusiveEndDate.getDate() + 1);
    query = query.lt('timestamp', inclusiveEndDate.toISOString());
  }

  query = query.order('timestamp', { ascending: false });

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function listInventory(supabase) {
  const { data, error } = await supabase
    .from('inventory')
    .select('*')
    .order('last_modified', { ascending: false });

  if (error) throw error;
  return data || [];
}

async function listInventoryResets(supabase, request) {
  let query = supabase
    .from('inventory_resets')
    .select('id, reset_date, reset_by, reset_at');

  const date = request.nextUrl.searchParams.get('date');
  if (date) {
    query = query.eq('reset_date', date);
  }

  query = query.order('reset_date', { ascending: false });

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function listRiders(supabase) {
  const { data, error } = await supabase
    .from('riders')
    .select('id, name, phone, is_active')
    .or('is_active.eq.true,is_active.is.null')
    .order('name', { ascending: true });

  if (error) throw error;
  return data || [];
}

async function listRiderPresence(supabase) {
  const { data, error } = await supabase
    .from('rider_presence')
    .select('rider_id, availability_status, current_order_id, last_seen_at, last_location_at');

  if (error) throw error;
  return data || [];
}

async function listRiderAssignments(supabase) {
  const { data, error } = await supabase
    .from('rider_assignments')
    .select('*')
    .order('assigned_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

async function upsertOrder(supabase, payload) {
  const { data, error } = await supabase
    .from('orders')
    .upsert(payload, { onConflict: 'id' })
    .select('id')
    .single();

  if (error) throw error;
  return data;
}

async function upsertExpense(supabase, payload) {
  const { data, error } = await supabase
    .from('expenses')
    .upsert(payload, { onConflict: 'id' })
    .select('id')
    .single();

  if (error) throw error;
  return data;
}

async function deleteExpense(supabase, payload) {
  const { error } = await supabase
    .from('expenses')
    .delete()
    .eq('id', payload.id);

  if (error) throw error;
  return { id: payload.id };
}

async function upsertInventory(supabase, payload) {
  const { supabase_id, supabaseId, data: payloadData, ...rowPayload } = payload || {};

  if (payload.supabase_id || payload.supabaseId) {
    const { data, error } = await supabase
      .from('inventory')
      .update(payloadData || rowPayload)
      .eq('id', supabase_id || supabaseId)
      .select('id')
      .single();

    if (error) throw error;
    return data;
  }

  const ingredientId = rowPayload.ingredient_id || null;
  const itemName = String(rowPayload.item_name || '').trim();

  if (ingredientId) {
    const { data: existing } = await supabase
      .from('inventory')
      .select('id')
      .eq('ingredient_id', ingredientId)
      .limit(1)
      .maybeSingle();

    if (existing?.id) {
      const { data, error } = await supabase
        .from('inventory')
        .update(rowPayload)
        .eq('id', existing.id)
        .select('id')
        .single();

      if (error) throw error;
      return data;
    }
  }

  if (itemName) {
    const { data: existing } = await supabase
      .from('inventory')
      .select('id')
      .ilike('item_name', itemName)
      .limit(1)
      .maybeSingle();

    if (existing?.id) {
      const { data, error } = await supabase
        .from('inventory')
        .update(rowPayload)
        .eq('id', existing.id)
        .select('id')
        .single();

      if (error) throw error;
      return data;
    }
  }

  const { data, error } = await supabase
    .from('inventory')
    .insert(rowPayload)
    .select('id')
    .single();

  if (error) throw error;
  return data;
}

async function deleteInventory(supabase, payload) {
  const { error } = await supabase
    .from('inventory')
    .delete()
    .eq('id', payload.id);

  if (error) throw error;
  return { id: payload.id };
}

async function upsertInventoryReset(supabase, payload) {
  const { data: existing } = await supabase
    .from('inventory_resets')
    .select('id')
    .eq('reset_date', payload.reset_date)
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    const { data, error } = await supabase
      .from('inventory_resets')
      .update({
        reset_by: payload.reset_by,
        reset_at: payload.reset_at,
      })
      .eq('id', existing.id)
      .select('id')
      .single();

    if (error) throw error;
    return data;
  }

  const { data, error } = await supabase
    .from('inventory_resets')
    .insert(payload)
    .select('id')
    .single();

  if (error) throw error;
  return data;
}

async function deleteInventoryReset(supabase, payload) {
  const { error } = await supabase
    .from('inventory_resets')
    .delete()
    .eq('reset_date', payload.reset_date);

  if (error) throw error;
  return { reset_date: payload.reset_date };
}

async function upsertRiderAssignment(supabase, payload) {
  const { id, data: payloadData, ...rowPayload } = payload || {};
  let previousAssignment = null;

  if (payload.id) {
    const { data: existingAssignment } = await supabase
      .from('rider_assignments')
      .select('id, order_id, rider_id, status')
      .eq('id', id)
      .maybeSingle();

    previousAssignment = existingAssignment || null;

    const { data, error } = await supabase
      .from('rider_assignments')
      .update(payloadData || rowPayload)
      .eq('id', id)
      .select('id, order_id, rider_id, status')
      .single();

    if (error) throw error;

    const shouldNotifyAssignedRider = data?.rider_id
      && data?.status === 'assigned'
      && (
        !previousAssignment
        || previousAssignment.rider_id !== data.rider_id
        || previousAssignment.status !== 'assigned'
      );

    if (shouldNotifyAssignedRider) {
      try {
        await sendAssignedOrderPushNotification(supabase, {
          orderId: data.order_id,
          riderId: data.rider_id,
        });
      } catch (pushError) {
        console.error('Assigned rider push error:', pushError);
      }
    }

    return { id: data.id };
  }

  const { data, error } = await supabase
    .from('rider_assignments')
    .insert(rowPayload)
    .select('id, order_id, rider_id, status')
    .single();

  if (error) throw error;

  if (data?.rider_id && data?.status === 'assigned') {
    try {
      await sendAssignedOrderPushNotification(supabase, {
        orderId: data.order_id,
        riderId: data.rider_id,
      });
    } catch (pushError) {
      console.error('Assigned rider push error:', pushError);
    }
  }

  return { id: data.id };
}

export async function OPTIONS(request) {
  const originError = requireAllowedOrigin(request);
  if (originError) {
    return originError;
  }

  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(request),
  });
}

export async function GET(request) {
  const originError = requireAllowedOrigin(request);
  if (originError) {
    return originError;
  }

  const { error, user } = requireUser(request);
  if (error) {
    return error;
  }

  const resource = request.nextUrl.searchParams.get('resource') || 'bootstrap';
  const supabase = createServiceSupabaseClient();

  try {
    if (resource === 'bootstrap') {
      const permissionError = assertPermission(request, user, 'pos');
      if (permissionError) {
        return permissionError;
      }

      const [orders, expenses, inventory, riders, riderPresence, riderAssignments] = await Promise.all([
        listOrders(supabase),
        listExpenses(supabase, user, request),
        listInventory(supabase),
        listRiders(supabase),
        listRiderPresence(supabase),
        listRiderAssignments(supabase),
      ]);

      return json(request, { orders, expenses, inventory, riders, riderPresence, riderAssignments });
    }

    if (!ALLOWED_RESOURCES.has(resource)) {
      return json(request, { message: 'Unknown resource' }, { status: 400 });
    }

    if (resource === 'orders') {
      return json(request, { data: await listOrders(supabase) });
    }

    if (resource === 'expenses') {
      const permissionError = assertPermission(request, user, user.role === 'admin' ? 'expenses' : 'myexpenses');
      if (permissionError) {
        return permissionError;
      }
      return json(request, { data: await listExpenses(supabase, user, request) });
    }

    if (resource === 'inventory') {
      const permissionError = assertPermission(request, user, 'inventory');
      if (permissionError) {
        return permissionError;
      }
      return json(request, { data: await listInventory(supabase) });
    }

    if (resource === 'inventory-resets') {
      const permissionError = assertPermission(request, user, 'inventory');
      if (permissionError) {
        return permissionError;
      }
      return json(request, { data: await listInventoryResets(supabase, request) });
    }

    if (resource === 'riders' || resource === 'rider-presence' || resource === 'rider-assignments') {
      const permissionError = assertPermission(request, user, 'riders');
      if (permissionError) {
        return permissionError;
      }

      if (resource === 'riders') return json(request, { data: await listRiders(supabase) });
      if (resource === 'rider-presence') return json(request, { data: await listRiderPresence(supabase) });
      return json(request, { data: await listRiderAssignments(supabase) });
    }

    return json(request, { message: 'Unsupported resource' }, { status: 400 });
  } catch (routeError) {
    const isMissingServiceRole = routeError?.message === 'Missing Supabase service role configuration';
    return json(
      request,
      {
        message: isMissingServiceRole
          ? 'POS backend is missing SUPABASE_SERVICE_ROLE_KEY.'
          : 'Server error',
      },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  const originError = requireAllowedOrigin(request);
  if (originError) {
    return originError;
  }

  const { error, user } = requireUser(request);
  if (error) {
    return error;
  }

  const supabase = createServiceSupabaseClient();

  try {
    const { resource, action, payload } = await request.json();

    if (!ALLOWED_RESOURCES.has(resource)) {
      return json(request, { message: 'Unknown resource' }, { status: 400 });
    }

    if (resource === 'orders') {
      const permissionError = assertPermission(request, user, 'pos');
      if (permissionError) {
        return permissionError;
      }

      if (action !== 'upsert') {
        return json(request, { message: 'Unsupported order action' }, { status: 400 });
      }

      return json(request, { data: await upsertOrder(supabase, payload) });
    }

    if (resource === 'expenses') {
      const permissionError = assertPermission(request, user, user.role === 'admin' ? 'expenses' : 'myexpenses');
      if (permissionError) {
        return permissionError;
      }

      if (action === 'upsert') {
        return json(request, { data: await upsertExpense(supabase, payload) });
      }

      if (action === 'delete') {
        if (user.role !== 'admin' && payload.by !== user.fullName) {
          return json(request, { message: 'Forbidden' }, { status: 403 });
        }
        return json(request, { data: await deleteExpense(supabase, payload) });
      }

      return json(request, { message: 'Unsupported expense action' }, { status: 400 });
    }

    if (resource === 'inventory') {
      const permissionError = assertPermission(request, user, 'inventory');
      if (permissionError) {
        return permissionError;
      }

      if (action === 'upsert') {
        return json(request, { data: await upsertInventory(supabase, payload) });
      }

      if (action === 'delete') {
        return json(request, { data: await deleteInventory(supabase, payload) });
      }

      return json(request, { message: 'Unsupported inventory action' }, { status: 400 });
    }

    if (resource === 'inventory-resets') {
      const permissionError = assertPermission(request, user, 'inventory');
      if (permissionError) {
        return permissionError;
      }

      if (action === 'upsert') {
        return json(request, { data: await upsertInventoryReset(supabase, payload) });
      }

      if (action === 'delete') {
        return json(request, { data: await deleteInventoryReset(supabase, payload) });
      }

      return json(request, { message: 'Unsupported inventory reset action' }, { status: 400 });
    }

    if (resource === 'rider-assignments') {
      const permissionError = assertPermission(request, user, 'riders');
      if (permissionError) {
        return permissionError;
      }

      if (action !== 'upsert') {
        return json(request, { message: 'Unsupported rider assignment action' }, { status: 400 });
      }

      return json(request, { data: await upsertRiderAssignment(supabase, payload) });
    }

    return json(request, { message: 'Unsupported resource action' }, { status: 400 });
  } catch (routeError) {
    const isMissingServiceRole = routeError?.message === 'Missing Supabase service role configuration';
    return json(
      request,
      {
        message: isMissingServiceRole
          ? 'POS backend is missing SUPABASE_SERVICE_ROLE_KEY.'
          : 'Server error',
      },
      { status: 500 },
    );
  }
}
