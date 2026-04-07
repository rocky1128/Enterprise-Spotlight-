import { NextResponse } from 'next/server';
import { createServiceSupabaseClient, getAuthenticatedUser } from '../../../lib/server-supabase';
import { sanitizeCustomerProfile } from '../../../lib/customer-profile';
import { normalizeGhanaPhone } from '../../../lib/ghana-phone';

export async function GET(request) {
  const { accessToken, user } = await getAuthenticatedUser(request);

  if (!user || !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createServiceSupabaseClient();
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('id', user.id)
    .single();

  if (error) {
    return NextResponse.json({ message: 'Failed to load profile' }, { status: 500 });
  }

  return NextResponse.json({ profile: sanitizeCustomerProfile(data) });
}

export async function PATCH(request) {
  const { accessToken, user } = await getAuthenticatedUser(request);

  if (!user || !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const updates = {};

  if (typeof body.full_name === 'string') updates.full_name = body.full_name.trim();
  if (typeof body.phone === 'string') updates.phone = normalizeGhanaPhone(body.phone);

  if (!updates.full_name || !updates.phone) {
    return NextResponse.json({ message: 'Full name and phone are required' }, { status: 400 });
  }

  const supabase = createServiceSupabaseClient();
  const { data, error } = await supabase
    .from('customers')
    .update(updates)
    .eq('id', user.id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ message: 'Failed to update profile' }, { status: 500 });
  }

  return NextResponse.json({ profile: sanitizeCustomerProfile(data) });
}
