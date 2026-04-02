'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';
import { getAuthIdentifierError, getAuthIdentifierType, normalizeAuthIdentifier } from '../../../lib/auth-identity';

export default function LoginPage() {
  const router = useRouter();
  const { requestSignInCode, verifyCode } = useAuth();
  const [form, setForm] = useState({ identifier: '', code: '' });
  const [codeSent, setCodeSent] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    router.prefetch('/menu');
    router.prefetch('/auth/signup');
  }, [router]);

  const handleRequestCode = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    const identifierError = getAuthIdentifierError(form.identifier);
    if (identifierError) {
      setError(identifierError);
      return;
    }

    setLoading(true);

    try {
      const normalizedIdentifier = normalizeAuthIdentifier(form.identifier);
      const identifierType = getAuthIdentifierType(normalizedIdentifier);

      await requestSignInCode({ identifier: normalizedIdentifier });
      setCodeSent(true);
      setInfoMessage(
        identifierType === 'phone'
          ? 'We sent a verification code to your phone number.'
          : 'We sent a verification code to your email address.',
      );
    } catch (err) {
      setError(err.message || 'We could not send your verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (!form.code.trim()) {
      setError('Enter the verification code you received.');
      return;
    }

    setLoading(true);

    try {
      await verifyCode({
        identifier: form.identifier,
        code: form.code.trim(),
      });
      router.push('/menu');
    } catch (err) {
      setError(err.message || 'The verification code is invalid or expired.');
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
              Sign in with your email or phone number and we&apos;ll send you a verification code.
            </p>
          </div>

          <div className="px-6 py-8 sm:px-8 sm:py-10">
            <div className="mx-auto max-w-md">
              <div>
                <h2 className="text-3xl font-bold tracking-tight text-ink-900">Log in</h2>
              </div>

              {infoMessage && (
                <div className="alert-success mt-6">{infoMessage}</div>
              )}

              {error && (
                <div className="alert-error mt-6">{error}</div>
              )}

              <form onSubmit={codeSent ? handleVerifyCode : handleRequestCode} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">
                    Email or phone number
                  </label>
                  <input
                    type="text"
                    value={form.identifier}
                    onChange={(e) => setForm((prev) => ({ ...prev, identifier: e.target.value }))}
                    placeholder="your@email.com or 0241234567"
                    required
                    autoFocus
                    className="input-field"
                    autoComplete="username"
                    disabled={codeSent}
                  />
                </div>

                {codeSent && (
                  <div>
                    <label className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">
                      Verification code
                    </label>
                    <input
                      type="text"
                      value={form.code}
                      onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))}
                      placeholder="Enter code"
                      required
                      className="input-field"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || !form.identifier || (codeSent && !form.code)}
                  className="!mt-6 w-full rounded-2xl bg-[#D93025] px-6 py-3 text-base font-semibold text-white shadow-[0_12px_30px_rgba(217,48,37,0.22)] transition-all duration-150 hover:bg-[#b6251c] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93025]/35 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#f2b8b4] disabled:text-white/85 disabled:shadow-none disabled:active:scale-100"
                >
                  {loading ? (codeSent ? 'Verifying...' : 'Sending code...') : (codeSent ? 'Verify code' : 'Send verification code')}
                </button>

                {codeSent && (
                  <button
                    type="button"
                    onClick={handleRequestCode}
                    disabled={loading}
                    className="w-full text-sm font-semibold text-brand-600 transition-colors hover:text-brand-700 disabled:opacity-50"
                  >
                    Resend code
                  </button>
                )}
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
