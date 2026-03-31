import { NextResponse } from 'next/server';
import { createServerSupabaseClient, getAuthenticatedUser } from '../../../lib/server-supabase';

export const dynamic = 'force-dynamic';

// GET: fetch all sold-out item names
export async function GET() {
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from('menu_sold_out')
    .select('item_name')
    .eq('sold_out', true);

  if (error) {
    return NextResponse.json({ soldOut: [] });
  }

  return NextResponse.json({ soldOut: (data || []).map((row) => row.item_name) });
}

// POST: toggle sold-out status for an item (POS staff only — requires auth)
export async function POST(request) {
  const { user } = await getAuthenticatedUser(request);

  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const { itemName, soldOut } = await request.json();

  if (!itemName) {
    return NextResponse.json({ message: 'itemName is required' }, { status: 400 });
  }

  const supabase = createServerSupabaseClient();
  const { error } = await supabase
    .from('menu_sold_out')
    .upsert({ item_name: itemName, sold_out: soldOut, updated_at: new Date().toISOString() }, { onConflict: 'item_name' });

  if (error) {
    return NextResponse.json({ message: 'Failed to update sold-out status' }, { status: 500 });
  }

  return NextResponse.json({ success: true, itemName, soldOut });
}
