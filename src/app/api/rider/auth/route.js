import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '../../../../lib/server-supabase';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const { phone, pin, name } = await request.json();

  if (!phone?.trim() || !pin?.trim()) {
    return NextResponse.json({ message: 'Phone and PIN are required' }, { status: 400 });
  }

  if (!/^\d{4}$/.test(pin)) {
    return NextResponse.json({ message: 'PIN must be exactly 4 digits' }, { status: 400 });
  }

  const supabase = createServerSupabaseClient();

  const { data: existing } = await supabase
    .from('riders')
    .select('id, name, phone, pin, is_active')
    .eq('phone', phone.trim())
    .single();

  if (existing) {
    if (!existing.is_active) {
      return NextResponse.json({ message: 'This account has been deactivated. Contact your manager.' }, { status: 403 });
    }
    if (existing.pin !== pin) {
      return NextResponse.json({ message: 'Incorrect PIN' }, { status: 401 });
    }
    return NextResponse.json({ rider: { id: existing.id, name: existing.name, phone: existing.phone } });
  }

  // New rider — name is required
  if (!name?.trim()) {
    return NextResponse.json({ message: 'Name is required to create a new account', newRider: true }, { status: 400 });
  }

  const { data: created, error } = await supabase
    .from('riders')
    .insert({ name: name.trim(), phone: phone.trim(), pin })
    .select('id, name, phone')
    .single();

  if (error) {
    return NextResponse.json({ message: 'Could not create rider account' }, { status: 500 });
  }

  return NextResponse.json({ rider: created });
}
