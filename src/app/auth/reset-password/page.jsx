'use client';

import { Suspense, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../context/AuthContext';
import { getAuthIdentifierError, normalizeAuthIdentifier } from '../../../lib/auth-identity';

const SUPPORT_PHONE_DISPLAY = '0599 767 244';
const SUPPORT_PHONE_HREF = '0599767244';

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setPassword } = useAuth();
  const [form, setForm] = useState({
    fullName: '',
    identifier: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const prefilledIdentifier = searchParams.get('identifier') || '';

    if (prefilledIdentifier) {
      setForm((current) => (
        current.identifier
          ? current
          : {
              ...current,
              identifier: prefilledIdentifier,
            }
      ));
    }

    router.prefetch('/menu');
    router.prefetch('/auth/login');
  }, [router, searchParams]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setErrorCode('');

    if (!form.fullName.trim()) {
      setError('Enter the full name on the account.');
      return;
    }

    const identifierError = getAuthIdentifierError(form.identifier);
    if (identifierError) {
      setError(identifierError);
      return;
    }

    if (!form.password.trim()) {
      setError('Enter your new password.');
      return;
    }

    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      await setPassword({
        fullName: form.fullName.trim(),
        identifier: normalizeAuthIdentifier(form.identifier),
        password: form.password,
      });
      router.push('/menu');
    } catch (err) {
      setError(err.message || 'Could not set your password.');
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
            <Link href="/auth/login" className="inline-flex items-center gap-2 text-sm font-medium text-white/70 transition-colors hover:text-white">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
              </svg>
              Back to login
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

            <h1 className="mt-10 text-3xl font-bold tracking-tight">Set your password</h1>
          </div>

          <div className="px-6 py-8 sm:px-8 sm:py-10">
            <div className="mx-auto max-w-md">
              <div>
                <p className="text-sm font-medium text-ink-500">Account recovery</p>
                <h2 className="mt-1 text-3xl font-bold tracking-tight text-ink-900">Choose a new password</h2>
              </div>

              {error && (
                <div className="alert-error mt-6">
                  <p>{error}</p>
                  {errorCode === 'password_already_set' && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <Link href="/auth/login" className="text-sm font-semibold text-brand-700 transition-colors hover:text-brand-800">
                        Back to login
                      </Link>
                      <a href={`tel:${SUPPORT_PHONE_HREF}`} className="text-sm font-semibold text-brand-700 transition-colors hover:text-brand-800">
                        Call {SUPPORT_PHONE_DISPLAY}
                      </a>
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">
                    Full name
                  </label>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(event) => setForm((current) => ({ ...current, fullName: event.target.value }))}
                    placeholder="Kwame Asante"
                    required
                    autoFocus={!form.identifier}
                    className="input-field"
                    autoComplete="name"
                  />
                  <p className="mt-1 text-xs text-ink-400">Use the same name already saved on the account.</p>
                </div>

                <div>
                  <label className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">
                    Email or phone number
                  </label>
                  <input
                    type="text"
                    value={form.identifier}
                    onChange={(event) => setForm((current) => ({ ...current, identifier: event.target.value }))}
                    placeholder="your@email.com or 0241234567"
                    required
                    autoFocus={!form.fullName && !form.identifier}
                    className="input-field"
                    autoComplete="username"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">
                    New password
                  </label>
                  <input
                    type="password"
                    value={form.password}
                    onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
                    placeholder="Create a password"
                    required
                    minLength={6}
                    className="input-field"
                    autoComplete="new-password"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">
                    Confirm new password
                  </label>
                  <input
                    type="password"
                    value={form.confirmPassword}
                    onChange={(event) => setForm((current) => ({ ...current, confirmPassword: event.target.value }))}
                    placeholder="Enter it again"
                    required
                    minLength={6}
                    className="input-field"
                    autoComplete="new-password"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || !form.fullName || !form.identifier || !form.password || !form.confirmPassword}
                  className="btn-green w-full !mt-6"
                >
                  {loading ? 'Saving password...' : 'Set password and continue'}
                </button>
              </form>

              <p className="mt-6 text-center text-base text-ink-500">
                Remembered it already?{' '}
                <Link href="/auth/login" className="font-semibold text-brand-600 transition-colors hover:text-brand-700">
                  Back to login
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={(
        <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,#faf9f7_0%,#fff7f1_100%)] px-4 py-6 sm:px-6 sm:py-8">
          <div className="w-8 h-8 spinner" />
        </div>
      )}
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
