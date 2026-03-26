'use client';

import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import Link from 'next/link';

export default function ProfilePage() {
  const router = useRouter();
  const { user, profile, isAuthenticated, signOut, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-[#34C759] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <div className="w-16 h-16 bg-[#F5F5F5] rounded-full flex items-center justify-center mb-4">
          <svg className="w-8 h-8 text-[#8E8E93]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
          </svg>
        </div>
        <h2 className="text-lg font-bold text-[#1A1A2E]">Sign in to your account</h2>
        <p className="text-sm text-[#8E8E93] mt-1">Track orders and save your details</p>
        <Link href="/auth/login" className="btn-green mt-5">Log in</Link>
        <Link href="/auth/signup" className="text-sm text-[#34C759] font-semibold mt-3">Create account</Link>
      </div>
    );
  }

  const handleLogout = async () => {
    await signOut();
    router.push('/');
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      {/* Profile header */}
      <div className="flex items-center gap-4 mb-8">
        <div className="w-14 h-14 bg-[#34C759] rounded-full flex items-center justify-center">
          <span className="text-white text-xl font-bold">
            {(profile?.full_name || 'U')[0].toUpperCase()}
          </span>
        </div>
        <div>
          <h1 className="text-lg font-bold text-[#1A1A2E]">{profile?.full_name || 'User'}</h1>
          <p className="text-sm text-[#8E8E93]">{user?.email}</p>
          {profile?.phone && <p className="text-sm text-[#8E8E93]">{profile.phone}</p>}
        </div>
      </div>

      {/* Menu */}
      <div className="card divide-y divide-[#F5F5F5]">
        <Link href="/track" className="flex items-center justify-between px-4 py-4 hover:bg-[#FAFAFA] transition-colors">
          <div className="flex items-center gap-3">
            <svg className="w-5 h-5 text-[#8E8E93]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
            </svg>
            <span className="text-sm font-medium text-[#1A1A2E]">My Orders</span>
          </div>
          <svg className="w-4 h-4 text-[#C5C5C5]" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
        </Link>
      </div>

      <button
        onClick={handleLogout}
        className="w-full mt-6 px-4 py-3.5 text-sm font-semibold text-[#FF3B30] bg-red-50 rounded-2xl hover:bg-red-100 transition-colors"
      >
        Log out
      </button>
    </div>
  );
}
