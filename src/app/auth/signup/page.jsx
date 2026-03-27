'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';

export default function SignupPage() {
  const router = useRouter();
  const { signUp } = useAuth();
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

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
      router.push('/');
    } catch (err) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col">
      {/* Back link */}
      <div className="px-4 sm:px-6 py-4">
        <Link href="/auth/login" className="inline-flex items-center gap-2 text-sm text-ink-500 font-medium hover:text-ink-900 transition-colors">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
          Back to login
        </Link>
      </div>

      <div className="flex-1 flex flex-col justify-center px-6 pb-12 max-w-sm mx-auto w-full">
        {/* Header */}
        <div className="flex items-center gap-3.5 mb-8">
          <div className="w-12 h-12 bg-gradient-to-br from-brand-400 to-brand-600 rounded-2xl flex items-center justify-center shadow-btn-green">
            <span className="text-white font-bold text-xl">K</span>
          </div>
          <div>
            <h1 className="text-xl font-bold text-ink-900 tracking-tight">Create account</h1>
            <p className="text-base text-ink-500">Join Komis Kenkey</p>
          </div>
        </div>

        {error && (
          <div className="alert-error mb-4">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-1.5">Full Name</label>
            <input
              type="text"
              value={form.fullName}
              onChange={e => setForm(p => ({ ...p, fullName: e.target.value }))}
              placeholder="Kwame Asante"
              required
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-1.5">Phone Number</label>
            <input
              type="tel"
              value={form.phone}
              onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
              placeholder="024 123 4567"
              required
              className="input-field"
            />
          </div>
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
              placeholder="Min. 6 characters"
              required
              className="input-field"
              autoComplete="new-password"
            />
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
            <div className="w-full border-t border-ink-100"></div>
          </div>
          <div className="relative flex justify-center">
            <span className="bg-white px-3 text-xs text-ink-400 font-medium">or</span>
          </div>
        </div>

        <p className="text-center text-base text-ink-500">
          Already have an account?{' '}
          <Link href="/auth/login" className="text-brand-600 font-semibold hover:text-brand-700 transition-colors">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
