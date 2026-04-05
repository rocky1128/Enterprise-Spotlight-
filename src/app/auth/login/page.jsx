'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';
import { getAuthIdentifierError, normalizeAuthIdentifier } from '../../../lib/auth-identity';

export default function LoginPage() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [loading, setLoading] = useState(false);

  const resetHref = form.identifier.trim()
    ? `/auth/reset-password?identifier=${encodeURIComponent(form.identifier.trim())}`
    : '/auth/reset-password';

  useEffect(() => {
    router.prefetch('/menu');
    router.prefetch('/auth/signup');
    router.prefetch('/auth/reset-password');
  }, [router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setErrorCode('');

    const identifierError = getAuthIdentifierError(form.identifier);
    if (identifierError) {
      setError(identifierError);
      return;
    }

    if (!form.password.trim()) {
      setError('Enter your password.');
      return;
    }

    setLoading(true);

    try {
      await signIn({
        identifier: normalizeAuthIdentifier(form.identifier),
        password: form.password,
      });
      router.push('/menu');
    } catch (err) {
      setError(err.message || 'We could not log you in.');
      setErrorCode(err.code || '');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#faf9f7_0%,#fff7f1_100%)] px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-5xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-[32px] bg-white shadow-[0_24px_80px_rgba(17,24,39,0.12)] ring-1 ring-black/[0.04] lg:grid-cols-[420px_minmax(0,1fr)]">
          <div className="border-b border-ink-100 bg-[#12121a] px-6 py-8 text-white lg:border-b-0 lg:border-r lg:border-white/10 lg:px-8 lg:py-10">
            <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-white/70 transition-colors hover:text-white">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
              </svg>
              Back home
            </Link>

            <div className="mt-10 flex items-center gap-3">
              <div className="relative h-14 w-14 overflow-hidden rounded-2xl bg-white ring-1 ring-white/10">
                <Image
                  src="/images/komis.png"
                  alt="Komis Kenkey logo"
                  fill
                  sizes="56px"
                  className="object-contain"
                  priority
                />
              </div>
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-200">Komis Kenkey</p>
              </div>
            </div>

            <h1 className="mt-10 text-3xl font-bold tracking-tight">Ready for your kenkey?</h1>
            <p className="mt-3 max-w-xs text-sm leading-6 text-white/70">
              Log in with the same email or phone number you used when creating your account.
            </p>
          </div>

          <div className="px-6 py-8 sm:px-8 sm:py-10">
            <div className="mx-auto max-w-md">
              <div>
                <h2 className="text-3xl font-bold tracking-tight text-ink-900">Log in</h2>
              </div>

              {error && (
                <div className="alert-error mt-6" role="alert">
                  <p>{error}</p>
                  {errorCode === 'password_setup_required' && (
                    <div className="mt-3">
                      <Link href={resetHref} className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 transition-colors hover:text-brand-800">
                        Set your password now
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12l-7.5 7.5M3 12h17.25" />
                        </svg>
                      </Link>
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="login-identifier" className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">
                    Email or phone number
                  </label>
                  <input
                    id="login-identifier"
                    type="text"
                    value={form.identifier}
                    onChange={(e) => setForm((prev) => ({ ...prev, identifier: e.target.value }))}
                    placeholder="your@email.com or 0241234567"
                    required
                    autoFocus
                    className="input-field"
                    autoComplete="username"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <label htmlFor="login-password" className="block text-2xs font-semibold uppercase tracking-wider text-ink-500">
                      Password
                    </label>
                    <Link href={resetHref} className="text-xs font-semibold text-brand-600 transition-colors hover:text-brand-700">
                      Need help with password?
                    </Link>
                  </div>
                  <input
                    id="login-password"
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                    placeholder="Enter your password"
                    required
                    className="input-field"
                    autoComplete="current-password"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || !form.identifier || !form.password}
                  className="!mt-6 w-full rounded-2xl bg-[#D93025] px-6 py-3 text-base font-semibold text-white shadow-[0_12px_30px_rgba(217,48,37,0.22)] transition-all duration-150 hover:bg-[#b6251c] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93025]/35 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#f2b8b4] disabled:text-white/85 disabled:shadow-none disabled:active:scale-100"
                >
                  {loading ? 'Logging in...' : 'Log in'}
                </button>
              </form>

              <p className="mt-6 text-center text-base text-ink-500">
                Don&apos;t have an account?{' '}
                <Link href="/auth/signup" className="font-semibold text-brand-600 transition-colors hover:text-brand-700">
                  Sign up
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
