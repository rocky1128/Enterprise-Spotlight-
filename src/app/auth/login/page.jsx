'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';

export default function LoginPage() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await signIn({ email: form.email, password: form.password });
      router.push('/');
    } catch (err) {
      setError(err.message === 'Invalid login credentials'
        ? 'Wrong email or password. Please try again.'
        : err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col">
      {/* Back link */}
      <div className="px-4 sm:px-6 py-4">
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-ink-500 font-medium hover:text-ink-900 transition-colors">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
          Back to menu
        </Link>
      </div>

      <div className="flex-1 flex flex-col justify-center px-6 pb-12 max-w-sm mx-auto w-full">
        {/* Header */}
        <div className="flex items-center gap-3.5 mb-8">
          <div className="w-12 h-12 bg-gradient-to-br from-brand-400 to-brand-600 rounded-2xl flex items-center justify-center shadow-btn-green">
            <span className="text-white font-bold text-xl">K</span>
          </div>
          <div>
            <h1 className="text-xl font-bold text-ink-900 tracking-tight">Welcome back</h1>
            <p className="text-base text-ink-500">Log in to Komis Kenkey</p>
          </div>
        </div>

        {error && (
          <div className="alert-error mb-4">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-1.5">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
              placeholder="your@email.com"
              required
              className="input-field"
              autoComplete="email"
            />
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-1.5">Password</label>
            <input
              type="password"
              value={form.password}
              onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
              placeholder="Enter password"
              required
              className="input-field"
              autoComplete="current-password"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !form.email || !form.password}
            className="btn-green w-full !mt-6"
          >
            {loading ? 'Logging in...' : 'Log in'}
          </button>
        </form>

        <div className="relative my-8">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-ink-100"></div>
          </div>
          <div className="relative flex justify-center">
            <span className="bg-white px-3 text-xs text-ink-400 font-medium">or</span>
          </div>
        </div>

        <p className="text-center text-base text-ink-500">
          Don&apos;t have an account?{' '}
          <Link href="/auth/signup" className="text-brand-600 font-semibold hover:text-brand-700 transition-colors">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}
