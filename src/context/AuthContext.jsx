'use client';

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { getAuthIdentifierType, normalizeAuthIdentifier } from '../lib/auth-identity';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  const syncCustomerRecord = useCallback(async (authUser) => {
    if (!authUser?.id) return null;

    const fullName = authUser.user_metadata?.full_name || null;
    const phone = authUser.phone || authUser.user_metadata?.phone || null;
    const email = authUser.email || null;

    await supabase.from('customers').upsert({
      id: authUser.id,
      email,
      full_name: fullName,
      phone,
      created_at: new Date().toISOString(),
    }, { onConflict: 'id' });

    return {
      id: authUser.id,
      email,
      full_name: fullName,
      phone,
    };
  }, []);

  const fetchProfile = useCallback(async (accessToken) => {
    if (!accessToken) {
      setProfile(null);
      return null;
    }

    const response = await fetch('/api/profile', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      setProfile(null);
      return null;
    }

    const data = await response.json();
    setProfile(data.profile ?? null);
    return data.profile ?? null;
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession ?? null);
      setUser(currentSession?.user ?? null);

      if (currentSession?.user) {
        syncCustomerRecord(currentSession.user).catch(() => {});
      }

      if (currentSession?.access_token) {
        fetchProfile(currentSession.access_token);
      } else {
        setProfile(null);
      }

      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);

      if (nextSession?.user) {
        syncCustomerRecord(nextSession.user).catch(() => {});
      }

      if (nextSession?.access_token) {
        fetchProfile(nextSession.access_token);
      } else {
        setProfile(null);
      }
    });

    return () => subscription.unsubscribe();
  }, [fetchProfile, syncCustomerRecord]);

  const requestSignUpCode = async ({ identifier, fullName }) => {
    const normalizedIdentifier = normalizeAuthIdentifier(identifier);
    const identifierType = getAuthIdentifierType(normalizedIdentifier);

    if (!identifierType) {
      throw new Error('Use a valid email address or Ghana phone number.');
    }

    const payload = identifierType === 'email'
      ? { email: normalizedIdentifier }
      : { phone: normalizedIdentifier };
    const metadata = {
      full_name: fullName,
      ...(identifierType === 'phone' ? { phone: normalizedIdentifier } : {}),
    };
    const { data, error } = await supabase.auth.signInWithOtp({
      ...payload,
      options: {
        shouldCreateUser: true,
        data: metadata,
      },
    });

    if (error) throw error;
    return data;
  };

  const requestSignInCode = async ({ identifier }) => {
    const normalizedIdentifier = normalizeAuthIdentifier(identifier);
    const identifierType = getAuthIdentifierType(normalizedIdentifier);

    if (!identifierType) {
      throw new Error('Use a valid email address or Ghana phone number.');
    }

    const payload = identifierType === 'email'
      ? { email: normalizedIdentifier }
      : { phone: normalizedIdentifier };
    const { data, error } = await supabase.auth.signInWithOtp({
      ...payload,
      options: {
        shouldCreateUser: false,
      },
    });

    if (error) throw error;
    return data;
  };

  const verifyCode = async ({ identifier, code }) => {
    const normalizedIdentifier = normalizeAuthIdentifier(identifier);
    const identifierType = getAuthIdentifierType(normalizedIdentifier);

    if (!identifierType) {
      throw new Error('Use a valid email address or Ghana phone number.');
    }

    const payload = identifierType === 'email'
      ? { email: normalizedIdentifier, token: code, type: 'email' }
      : { phone: normalizedIdentifier, token: code, type: 'sms' };
    const { data, error } = await supabase.auth.verifyOtp(payload);

    if (error) throw error;

    if (data.user) {
      await syncCustomerRecord(data.user);
    }

    return data;
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
  };

  const updateProfile = async (updates) => {
    if (!session?.access_token) {
      throw new Error('Not authenticated');
    }

    const response = await fetch('/api/profile', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(updates),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to update profile');
    }

    setProfile(data.profile ?? null);
    return data.profile ?? null;
  };

  return (
    <AuthContext.Provider value={{
      user,
      profile,
      session,
      accessToken: session?.access_token || null,
      loading,
      requestSignUpCode,
      requestSignInCode,
      verifyCode,
      signOut,
      updateProfile,
      refreshProfile: () => fetchProfile(session?.access_token),
      isAuthenticated: !!user,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
