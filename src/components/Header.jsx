'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

export default function Header() {
  const { totalItems } = useCart();
  const { isAuthenticated, profile } = useAuth();
  const pathname = usePathname();

  // Hide header on auth pages
  if (pathname.startsWith('/auth')) return null;

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-[#EEEEEE]">
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-[#34C759] rounded-xl flex items-center justify-center">
            <span className="text-white font-bold text-sm">K</span>
          </div>
          <span className="font-bold text-[#1A1A2E] text-base tracking-tight">Komi&apos;s Kenkey</span>
        </Link>

        {/* Right side */}
        <div className="flex items-center gap-2">
          {/* Track order - desktop only */}
          <Link
            href="/track"
            className="hidden md:flex items-center gap-1.5 text-sm text-[#2F313F] font-medium hover:text-[#34C759] transition-colors px-3 py-2 rounded-xl"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
            </svg>
            Orders
          </Link>

          {/* Cart */}
          <Link href="/cart" className="relative flex items-center gap-1.5 px-3 py-2 rounded-xl hover:bg-[#F5F5F5] transition-colors">
            <svg className="w-5 h-5 text-[#1A1A2E]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121 0 2.002-.881 1.745-1.97l-1.651-6.983A1.125 1.125 0 0016.966 4.5H7.313" />
            </svg>
            {totalItems > 0 && (
              <span className="absolute -top-0.5 left-6 min-w-[18px] h-[18px] bg-[#34C759] text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1">
                {totalItems}
              </span>
            )}
          </Link>

          {/* Profile / Login */}
          {isAuthenticated ? (
            <Link href="/profile" className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-[#F5F5F5] hover:bg-[#EEEEEE] transition-colors">
              <div className="w-7 h-7 bg-[#34C759] rounded-full flex items-center justify-center">
                <span className="text-white text-xs font-bold">
                  {(profile?.full_name || 'U')[0].toUpperCase()}
                </span>
              </div>
              <span className="text-xs font-semibold text-[#1A1A2E] hidden sm:block max-w-[80px] truncate">
                {profile?.full_name?.split(' ')[0] || 'Account'}
              </span>
            </Link>
          ) : (
            <Link href="/auth/login" className="btn-green !py-2 !px-4 !text-xs">
              Log in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
