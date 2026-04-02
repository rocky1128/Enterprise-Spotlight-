import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '../../../../lib/server-supabase';
import { buildCustomerSessionToken } from '../../../../lib/customer-session';
import { getAuthIdentifierType, normalizeAuthIdentifier } from '../../../../lib/auth-identity';

export async function POST(request) {
  const { identifier } = await request.json();
  const normalizedIdentifier = normalizeAuthIdentifier(identifier);
  const identifierType = getAuthIdentifierType(normalizedIdentifier);

  if (!identifierType) {
    return NextResponse.json({ message: 'Use a valid email address or Ghana phone number.' }, { status: 400 });
  }

  const supabase = createServerSupabaseClient();
  const identifierColumn = identifierType === 'email' ? 'email' : 'phone';

  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq(identifierColumn, normalizedIdentifier)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ message: 'Could not log you in right now.' }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ message: 'No account was found for that email or phone number.' }, { status: 404 });
  }

  return NextResponse.json({
    accessToken: buildCustomerSessionToken(data.id),
    user: {
      id: data.id,
      email: data.email || null,
      phone: data.phone || null,
    },
    profile: data,
  });
}
