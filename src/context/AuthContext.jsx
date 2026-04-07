'use client';

import { createContext, useContext, useState, useEffect, useCallback } from 'react';

const AuthContext = createContext();
const CUSTOMER_SESSION_STORAGE_KEY = 'komis_customer_session';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback((nextSession, nextProfile = null) => {
    setSession(nextSession);
    setUser(nextSession?.user ?? null);
    setProfile(nextProfile);
  }, []);

  const readAuthResponse = useCallback(async (response, fallbackMessage) => {
    const data = await response.json();

    if (!response.ok) {
      const error = new Error(data.message || fallbackMessage);
      error.code = data.code || '';
      throw error;
    }

    return data;
  }, []);

  const persistSession = useCallback((nextSession, nextProfile = null) => {
    if (typeof window !== 'undefined') {
      if (nextSession) {
        window.localStorage.setItem(CUSTOMER_SESSION_STORAGE_KEY, JSON.stringify(nextSession));
      } else {
        window.localStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
      }
    }

    applySession(nextSession, nextProfile);
  }, []);

  const fetchProfile = useCallback(async (accessToken) => {
    if (!accessToken) {
      setProfile(null);
      return {
        profile: null,
        unauthorized: true,
        transientFailure: false,
      };
    }

    try {
      const response = await fetch('/api/profile', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        const unauthorized = response.status === 401 || response.status === 403;
        if (unauthorized) {
          setProfile(null);
        }

        return {
          profile: null,
          unauthorized,
          transientFailure: !unauthorized,
        };
      }

      const data = await response.json();
      const nextProfile = data.profile ?? null;
      setProfile(nextProfile);
      return {
        profile: nextProfile,
        unauthorized: false,
        transientFailure: false,
      };
    } catch {
      setProfile(null);
      return {
        profile: null,
        unauthorized: false,
        transientFailure: true,
      };
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        const storedValue = window.localStorage.getItem(CUSTOMER_SESSION_STORAGE_KEY);

        if (!storedValue) {
          if (isMounted) {
            applySession(null, null);
          }
          return;
        }

        const storedSession = JSON.parse(storedValue);
        const accessToken = storedSession?.access_token || storedSession?.accessToken || '';

        if (!accessToken) {
          window.localStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
          if (isMounted) {
            applySession(null, null);
          }
          return;
        }

        const profileResult = await fetchProfile(accessToken);

        if (profileResult.profile) {
          const nextSession = {
            access_token: accessToken,
            user: {
              id: profileResult.profile.id,
              email: profileResult.profile.email || null,
              phone: profileResult.profile.phone || null,
            },
          };

          if (isMounted) {
            applySession(nextSession, profileResult.profile);
          }
          return;
        }

        if (profileResult.unauthorized) {
          window.localStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
          if (isMounted) {
            applySession(null, null);
          }
          return;
        }

        const fallbackSession = {
          access_token: accessToken,
          user: storedSession?.user ?? null,
        };

        if (isMounted) {
          applySession(fallbackSession, null);
        }
      } catch {
        if (isMounted) {
          applySession(null, null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, [applySession, fetchProfile]);

  const refreshProfile = async () => {
    const result = await fetchProfile(session?.access_token);
    if (result.unauthorized) {
      persistSession(null, null);
      return null;
    }
    return result.profile ?? null;
  };


  const signUp = async ({ email, phone, fullName, password }) => {
    const response = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        phone,
        fullName,
        password,
      }),
    });
    const data = await readAuthResponse(response, 'Could not create your account.');

    // Email signups require OTP verification — don't persist session yet
    if (data.pendingVerification) {
      return data;
    }

    const nextSession = {
      access_token: data.accessToken || '',
      user: data.user,
    };

    persistSession(nextSession, data.profile ?? null);
    return data;
  };

  const verifyOtp = async ({ email, code }) => {
    const response = await fetch('/api/auth/verify-otp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, code }),
    });
    const data = await readAuthResponse(response, 'Could not verify your code.');

    const nextSession = {
      access_token: data.accessToken || '',
      user: data.user,
    };

    persistSession(nextSession, data.profile ?? null);
    return data;
  };

  const resendOtp = async ({ email }) => {
    const response = await fetch('/api/auth/resend-otp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email }),
    });
    return readAuthResponse(response, 'Could not resend verification code.');
  };

  const signIn = async ({ identifier, password }) => {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        identifier,
        password,
      }),
    });
    const data = await readAuthResponse(response, 'Could not log you in.');

    const nextSession = {
      access_token: data.accessToken || '',
      user: data.user,
    };

    persistSession(nextSession, data.profile ?? null);
    return data;
  };

  const setPassword = async ({ identifier, fullName, password }) => {
    const response = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        identifier,
        fullName,
        password,
      }),
    });

    const data = await readAuthResponse(response, 'Could not set your password.');

    const nextSession = {
      access_token: data.accessToken || '',
      user: data.user,
    };

    persistSession(nextSession, data.profile ?? null);
    return data;
  };

  const signOut = async () => {
    persistSession(null, null);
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
      signUp,
      verifyOtp,
      resendOtp,
      signIn,
      setPassword,
      signOut,
      updateProfile,
      refreshProfile,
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
