'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';

export default function SignupPage() {
  const router = useRouter();
  const { signUp } = useAuth();
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    router.prefetch('/menu');
    router.prefetch('/auth/login');
  }, [router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.fullName.trim()) return setError('Full name is required');
    if (!/^0[235]\d{8}$/.test(form.phone.replace(/\s/g, ''))) {
      return setError('Enter a valid Ghana phone number (e.g. 0241234567)');
    }
    if (form.password.length < 6) return setError('Password must be at least 6 characters');

    setLoading(true);
    try {
      await signUp({
        email: form.email,
        password: form.password,
        fullName: form.fullName.trim(),
        phone: form.phone.replace(/\s/g, ''),
      });
      router.push('/menu');
    } catch (err) {
      setError(err.message || 'Something went wrong');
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
              Save your details now so checkout, delivery updates, and repeat orders feel effortless later.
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

              {error && (
                <div className="alert-error mt-6">{error}</div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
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
                  <label className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">Phone number</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="024 123 4567"
                    required
                    inputMode="tel"
                    className="input-field"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">Email</label>
                  <input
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
                  <label className="mb-1.5 block text-2xs font-semibold uppercase tracking-wider text-ink-500">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={form.password}
                      onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                      placeholder="Min. 6 characters"
                      required
                      className="input-field pr-12"
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-ink-500 transition-colors hover:text-ink-800"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-green w-full !mt-6"
                >
                  {loading ? 'Creating account...' : 'Create account'}
                </button>
              </form>

              <div className="relative my-8">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-ink-100" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-white px-3 text-xs font-medium text-ink-400">or</span>
                </div>
              </div>

              <p className="text-center text-base text-ink-500">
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
