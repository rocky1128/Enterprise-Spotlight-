import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '../../../../lib/server-supabase';
import { buildCustomerSessionToken } from '../../../../lib/customer-session';
import { getAuthIdentifierType, normalizeAuthIdentifier } from '../../../../lib/auth-identity';

function buildCustomerPayload({ fullName, identifier }) {
  const normalizedIdentifier = normalizeAuthIdentifier(identifier);
  const identifierType = getAuthIdentifierType(normalizedIdentifier);

  return {
    identifierType,
    normalizedIdentifier,
    customer: {
      id: crypto.randomUUID(),
      full_name: fullName.trim(),
      email: identifierType === 'email' ? normalizedIdentifier : null,
      phone: identifierType === 'phone' ? normalizedIdentifier : null,
      created_at: new Date().toISOString(),
    },
  };
}

export async function POST(request) {
  const { fullName, identifier } = await request.json();

  if (!fullName?.trim()) {
    return NextResponse.json({ message: 'Full name is required.' }, { status: 400 });
  }

  const { identifierType, normalizedIdentifier, customer } = buildCustomerPayload({ fullName, identifier });

  if (!identifierType) {
    return NextResponse.json({ message: 'Use a valid email address or Ghana phone number.' }, { status: 400 });
  }

  const supabase = createServerSupabaseClient();
  const identifierColumn = identifierType === 'email' ? 'email' : 'phone';

  const { data: existingCustomer, error: existingError } = await supabase
    .from('customers')
    .select('id')
    .eq(identifierColumn, normalizedIdentifier)
    .maybeSingle();

  if (existingError) {
    return NextResponse.json({ message: 'Could not create your account right now.' }, { status: 500 });
  }

  if (existingCustomer) {
    return NextResponse.json({ message: 'An account with that email or phone number already exists.' }, { status: 409 });
  }

  const { data, error } = await supabase
    .from('customers')
    .insert(customer)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json({ message: 'Could not create your account right now.' }, { status: 500 });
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
