'use client';

import { useEffect, useState, useRef } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';
import { normalizeAuthIdentifier } from '../../../lib/auth-identity';

const RESEND_COOLDOWN_SECONDS = 60;

function OtpStep({ email, onVerified, onBack }) {
  const { verifyOtp, resendOtp } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [resending, setResending] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedCode = code.trim();
    if (trimmedCode.length !== 6 || !/^\d{6}$/.test(trimmedCode)) {
      return setError('Enter the 6-digit code from your email.');
    }

    setLoading(true);
    try {
      await verifyOtp({ email, code: trimmedCode });
      onVerified();
    } catch (err) {
      setError(err.message || 'Verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || resending) return;

    setResending(true);
    setError('');
    try {
      await resendOtp({ email });
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setCode('');
    } catch (err) {
      setError(err.message || 'Could not resend code.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50">
          <svg className="h-7 w-7 text-brand-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
          </svg>
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-ink-900">Check your email</h2>
        <p className="mt-2 text-sm text-ink-500">
          We sent a 6-digit code to <span className="font-semibold text-ink-700">{email}</span>
        </p>
      </div>

      {error && (
        <div className="alert-error mb-4" role="alert">{error}</div>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        <div>
          <label htmlFor="otp-code" className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">
            Verification code
          </label>
          <input
            ref={inputRef}
            id="otp-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            className="input-field text-center text-2xl font-bold tracking-[0.3em] tabular-nums"
          />
        </div>

        <button
          type="submit"
          disabled={loading || code.length !== 6}
          className="btn-green w-full"
        >
          {loading ? 'Verifying...' : 'Verify and create account'}
        </button>
      </form>

      <div className="mt-6 flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={handleResend}
          disabled={resendCooldown > 0 || resending}
          className="text-sm font-medium text-brand-600 transition-colors hover:text-brand-700 disabled:text-ink-400 disabled:cursor-default"
        >
          {resending
            ? 'Sending...'
            : resendCooldown > 0
              ? `Resend code in ${resendCooldown}s`
              : 'Resend code'}
        </button>

        <button
          type="button"
          onClick={onBack}
          className="text-sm text-ink-500 transition-colors hover:text-ink-700"
        >
          Use a different email
        </button>
      </div>
    </div>
  );
}

export default function SignupPage() {
  const router = useRouter();
  const { signUp } = useAuth();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState('form');
  const [pendingEmail, setPendingEmail] = useState('');

  useEffect(() => {
    router.prefetch('/menu');
    router.prefetch('/auth/login');
  }, [router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.fullName.trim()) return setError('Full name is required');

    const trimmedEmail = form.email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(trimmedEmail)) {
      return setError('Enter a valid email address');
    }

    const trimmedPhone = form.phone.replace(/[\s\-()]/g, '');
    if (!trimmedPhone || !/^(?:\+233|0)(2[034567]|5[0456])\d{7}$/.test(trimmedPhone)) {
      return setError('Enter a valid Ghana phone number (e.g. 0241234567)');
    }

    if (!form.password.trim()) return setError('Password is required');
    if (form.password.length < 8) return setError('Password must be at least 8 characters');
    if (!/[A-Z]/.test(form.password)) return setError('Password must include at least one uppercase letter');
    if (!/[a-z]/.test(form.password)) return setError('Password must include at least one lowercase letter');
    if (!/\d/.test(form.password)) return setError('Password must include at least one number');

    setLoading(true);
    try {
      const data = await signUp({
        email: normalizeAuthIdentifier(form.email),
        phone: form.phone.trim(),
        fullName: form.fullName.trim(),
        password: form.password,
      });

      if (data.pendingVerification) {
        setPendingEmail(normalizeAuthIdentifier(form.email));
        setStep('otp');
        return;
      }

      router.push('/menu');
    } catch (err) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpVerified = () => {
    router.push('/menu');
  };

  const handleBackToForm = () => {
    setStep('form');
    setError('');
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

            <h1 className="mt-10 text-3xl font-bold tracking-tight">
              {step === 'otp' ? 'Verify your email' : 'Create your account'}
            </h1>
          </div>

          <div className="px-6 py-8 sm:px-8 sm:py-10">
            <div className="mx-auto max-w-md">
              {step === 'otp' ? (
                <OtpStep
                  email={pendingEmail}
                  onVerified={handleOtpVerified}
                  onBack={handleBackToForm}
                />
              ) : (
                <>
                  <div>
                    <p className="text-sm font-medium text-ink-500">Join Komis Kenkey</p>
                    <h2 className="mt-1 text-3xl font-bold tracking-tight text-ink-900">Set up your details</h2>
                  </div>

                  {error && (
                    <div className="alert-error mt-6" role="alert">{error}</div>
                  )}

                  <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                    <div>
                      <label htmlFor="signup-fullname" className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">Full name</label>
                      <input
                        id="signup-fullname"
                        type="text"
                        value={form.fullName}
                        onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
                        placeholder="Kwame Asante"
                        required
                        autoFocus
                        className="input-field"
                        autoComplete="name"
                      />
                    </div>

                    <div>
                      <label htmlFor="signup-email" className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">
                        Email address
                      </label>
                      <input
                        id="signup-email"
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                        placeholder="your@email.com"
                        required
                        className="input-field"
                        autoComplete="email"
                      />
                    </div>

                    <div>
                      <label htmlFor="signup-phone" className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">
                        Phone number
                      </label>
                      <input
                        id="signup-phone"
                        type="tel"
                        value={form.phone}
                        onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                        placeholder="0241234567"
                        required
                        className="input-field"
                        autoComplete="tel"
                      />
                      <p className="mt-1 text-xs text-ink-400">Ghana phone number for delivery updates.</p>
                    </div>

                    <div>
                      <label htmlFor="signup-password" className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">
                        Password
                      </label>
                      <input
                        id="signup-password"
                        type="password"
                        value={form.password}
                        onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                        placeholder="Create a password"
                        required
                        minLength={8}
                        className="input-field"
                        autoComplete="new-password"
                      />
                      <p className="mt-1 text-xs text-ink-400">At least 8 characters with uppercase, lowercase, and a number.</p>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || !form.fullName || !form.email || !form.phone || !form.password}
                      className="btn-green w-full !mt-6"
                    >
                      {loading ? 'Creating account...' : 'Create account'}
                    </button>
                  </form>

                  <p className="mt-6 text-center text-base text-ink-500">
                    Already have an account?{' '}
                    <Link href="/auth/login" className="font-semibold text-brand-600 transition-colors hover:text-brand-700">
                      Log in
                    </Link>
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
