import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getAuthenticatedUser } from '../../../lib/server-supabase';

export const dynamic = 'force-dynamic';

const MAX_ADDRESSES = 3;

export async function GET(request) {
  const { user, accessToken } = await getAuthenticatedUser(request);

  if (!user || !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createServerSupabaseClient(accessToken);
  const { data, error } = await supabase
    .from('saved_addresses')
    .select('id, label, address, latitude, longitude, zone_id, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(MAX_ADDRESSES);

  if (error) {
    return NextResponse.json({ message: 'Failed to fetch saved addresses' }, { status: 500 });
  }

  const addresses = (data || []).map((row) => ({
    id: row.id,
    label: row.label,
    address: row.address,
    latitude: row.latitude || '',
    longitude: row.longitude || '',
    zoneId: row.zone_id || '',
  }));

  return NextResponse.json({ addresses });
}

export async function POST(request) {
  const { user, accessToken } = await getAuthenticatedUser(request);

  if (!user || !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const { label, address, latitude, longitude, zoneId } = await request.json();

  if (!label?.trim() || !address?.trim()) {
    return NextResponse.json({ message: 'Label and address are required' }, { status: 400 });
  }

  const supabase = createServerSupabaseClient(accessToken);

  const { count, error: countError } = await supabase
    .from('saved_addresses')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id);

  if (countError) {
    return NextResponse.json({ message: 'Failed to save address' }, { status: 500 });
  }

  if (count >= MAX_ADDRESSES) {
    return NextResponse.json({ message: `You can save up to ${MAX_ADDRESSES} addresses` }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('saved_addresses')
    .insert({
      user_id: user.id,
      label: label.trim(),
      address: address.trim(),
      latitude: latitude || null,
      longitude: longitude || null,
      zone_id: zoneId || null,
    })
    .select('id, label, address, latitude, longitude, zone_id')
    .single();

  if (error) {
    return NextResponse.json({ message: 'Failed to save address' }, { status: 500 });
  }

  return NextResponse.json({
    address: {
      id: data.id,
      label: data.label,
      address: data.address,
      latitude: data.latitude || '',
      longitude: data.longitude || '',
      zoneId: data.zone_id || '',
    },
  });
}

export async function DELETE(request) {
  const { user, accessToken } = await getAuthenticatedUser(request);

  if (!user || !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');

  if (!id) {
    return NextResponse.json({ message: 'Address id is required' }, { status: 400 });
  }

  const supabase = createServerSupabaseClient(accessToken);
  const { error } = await supabase
    .from('saved_addresses')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) {
    return NextResponse.json({ message: 'Failed to delete address' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
