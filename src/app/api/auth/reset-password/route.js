import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '../../../../lib/server-supabase';
import { buildCustomerSessionToken } from '../../../../lib/customer-session';
import { sanitizeCustomerProfile } from '../../../../lib/customer-profile';
import { getAuthIdentifierType, normalizeAuthIdentifier } from '../../../../lib/auth-identity';
import { hashPassword, validatePassword } from '../../../../lib/password';

const SUPPORT_PHONE = '0599767244';

function normalizeName(value = '') {
  return String(value).trim().replace(/\s+/g, ' ').toLowerCase();
}

export async function POST(request) {
  const { identifier, fullName, password } = await request.json();
  const normalizedIdentifier = normalizeAuthIdentifier(identifier);
  const identifierType = getAuthIdentifierType(normalizedIdentifier);

  if (!identifierType) {
    return NextResponse.json({ message: 'Use a valid email address or Ghana phone number.' }, { status: 400 });
  }

  const passwordError = validatePassword(password);
  if (passwordError) {
    return NextResponse.json({ message: passwordError }, { status: 400 });
  }

  const supabase = createServerSupabaseClient();
  const identifierColumn = identifierType === 'email' ? 'email' : 'phone';

  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq(identifierColumn, normalizedIdentifier)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ message: 'Could not look up that account right now.' }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ message: 'No account was found for that email or phone number.' }, { status: 404 });
  }

  const storedFullName = normalizeName(data.full_name);
  const submittedFullName = normalizeName(fullName);

  if (storedFullName && storedFullName !== submittedFullName) {
    return NextResponse.json(
      { message: 'Enter the same full name that is saved on your account.' },
      { status: 403 },
    );
  }

  if (data.password_hash) {
    return NextResponse.json(
      {
        code: 'password_already_set',
        message: `This account already has a password. If you forgot it, call ${SUPPORT_PHONE} for help.`,
      },
      { status: 409 },
    );
  }

  const { data: updatedCustomer, error: updateError } = await supabase
    .from('customers')
    .update({
      password_hash: hashPassword(password),
    })
    .eq('id', data.id)
    .is('password_hash', null)
    .select('*')
    .single();

  if (updateError || !updatedCustomer) {
    return NextResponse.json(
      { message: 'Could not save your password right now. Please try again.' },
      { status: 500 },
    );
  }

  return NextResponse.json({
    accessToken: buildCustomerSessionToken(updatedCustomer.id),
    user: {
      id: updatedCustomer.id,
      email: updatedCustomer.email || null,
      phone: updatedCustomer.phone || null,
    },
    profile: sanitizeCustomerProfile(updatedCustomer),
  });
}
