import { createClient } from '@supabase/supabase-js';
import { isCustomerSessionToken } from './customer-session';
import { verifyAndExtractCustomerId } from './customer-session-server';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function noStoreFetch(input, init = {}) {
  return fetch(input, {
    ...init,
    cache: 'no-store',
    next: {
      ...(init.next || {}),
      revalidate: 0,
    },
  });
}

function buildOptions(accessToken) {
  const options = {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      fetch: noStoreFetch,
    },
  };

  if (accessToken && !isCustomerSessionToken(accessToken)) {
    options.global = {
      ...options.global,
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    };
  }

  return options;
}

export function createServerSupabaseClient(accessToken) {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase configuration');
  }

  return createClient(supabaseUrl, supabaseAnonKey, buildOptions(accessToken));
}

export function createServiceSupabaseClient() {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('Missing Supabase service role configuration');
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      fetch: noStoreFetch,
    },
  });
}

export function getAccessTokenFromRequest(request) {
  const authorization = request.headers.get('authorization') || '';
  const [scheme, token] = authorization.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return null;
  }

  return token;
}

export async function getAuthenticatedUser(request) {
  const accessToken = getAccessTokenFromRequest(request);

  if (!accessToken) {
    return { accessToken: null, user: null, customer: null };
  }

  const customerId = verifyAndExtractCustomerId(accessToken);

  if (customerId) {
    let customerLookupClient = null;
    try {
      customerLookupClient = createServiceSupabaseClient();
    } catch {
      customerLookupClient = createServerSupabaseClient();
    }

    const { data: customer, error } = await customerLookupClient
      .from('customers')
      .select('*')
      .eq('id', customerId)
      .maybeSingle();

    if (error || !customer) {
      return { accessToken: null, user: null, customer: null };
    }

    return {
      accessToken,
      user: {
        id: customer.id,
        email: customer.email || null,
        phone: customer.phone || null,
      },
      customer,
    };
  }

  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase.auth.getUser(accessToken);

  if (error) {
    return { accessToken: null, user: null, customer: null };
  }

  return { accessToken, user: data.user ?? null, customer: null };
}
