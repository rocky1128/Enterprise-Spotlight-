'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';
import { getAuthIdentifierError, normalizeAuthIdentifier } from '../../../lib/auth-identity';

export default function SignupPage() {
  const router = useRouter();
  const { requestSignUpCode, verifyCode } = useAuth();
  const [form, setForm] = useState({ fullName: '', identifier: '', code: '' });
  const [codeSent, setCodeSent] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    router.prefetch('/menu');
    router.prefetch('/auth/login');
  }, [router]);

  const handleRequestCode = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (!form.fullName.trim()) return setError('Full name is required');
    const identifierError = getAuthIdentifierError(form.identifier);
    if (identifierError) return setError(identifierError);

    setLoading(true);
    try {
      const normalizedIdentifier = normalizeAuthIdentifier(form.identifier);
      await requestSignUpCode({
        identifier: normalizedIdentifier,
        fullName: form.fullName.trim(),
      });
      setCodeSent(true);
      setInfoMessage('We sent a verification code. Enter it below to finish creating your account.');
    } catch (err) {
      setError(err.message || 'Something went wrong');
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
                <p className="mt-1 text-sm text-white/70">Set up once, order anytime.</p>
              </div>
            </div>

            <h1 className="mt-10 text-3xl font-bold tracking-tight">Create your account</h1>
            <p className="mt-3 max-w-xs text-sm leading-6 text-white/70">
              Start with your email or phone number, then verify it with a one-time code.
            </p>

            <div className="mt-8 space-y-4">
              {[
                'Save favorite meals and addresses',
                'Checkout faster every time',
                'Track your orders with one account',
              ].map((item) => (
                <div key={item} className="flex items-center gap-3 text-sm text-white/80">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10">
                    <svg className="h-4 w-4 text-brand-300" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                  </span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="px-6 py-8 sm:px-8 sm:py-10">
            <div className="mx-auto max-w-md">
              <div>
                <p className="text-sm font-medium text-ink-500">Join Komis Kenkey</p>
                <h2 className="mt-1 text-3xl font-bold tracking-tight text-ink-900">Set up your details</h2>
              </div>

              {infoMessage && (
                <div className="alert-success mt-6">{infoMessage}</div>
              )}

              {error && (
                <div className="alert-error mt-6">{error}</div>
              )}

              <form onSubmit={codeSent ? handleVerifyCode : handleRequestCode} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">Full name</label>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
                    placeholder="Kwame Asante"
                    required
                    autoFocus
                    className="input-field"
                  />
                </div>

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
                  disabled={loading || !form.fullName || !form.identifier || (codeSent && !form.code)}
                  className="btn-green w-full !mt-6"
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
                Already have an account?{' '}
                <Link href="/auth/login" className="font-semibold text-brand-600 transition-colors hover:text-brand-700">
                  Log in
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
