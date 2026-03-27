'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

export default function Header() {
  const { totalItems } = useCart();
  const { isAuthenticated, profile } = useAuth();
  const pathname = usePathname();

  if (pathname.startsWith('/auth')) return null;

  const navLinks = [
    { href: '/', label: 'Menu' },
    { href: '/track', label: 'Track Order' },
  ];

  return (
    <header className="sticky top-0 z-50 bg-[#FFFCF8]/95 backdrop-blur-md border-b border-[#F0ECE6] shadow-header">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[60px] flex items-center justify-between gap-4">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="w-9 h-9 rounded-xl overflow-hidden flex items-center justify-center shrink-0 ring-1 ring-black/[0.04]">
            <Image
              src="/images/komis.png"
              alt="Komis Kenkey logo"
              width={36}
              height={36}
              className="w-full h-full object-contain"
              priority
            />
          </div>
          <span className="font-bold text-ink-900 text-md tracking-tight group-hover:text-brand-600 transition-colors">
            Komis Kenkey
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1 flex-1 justify-center">
          {navLinks.map((link) => {
            const isActive = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-white text-ink-900 shadow-btn ring-1 ring-black/[0.04]'
                    : 'text-ink-500 hover:text-ink-900 hover:bg-white/60'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-2">
          {/* Mobile track button */}
          <Link
            href="/track"
            className="md:hidden flex items-center justify-center w-9 h-9 rounded-xl bg-white text-ink-700 shadow-btn ring-1 ring-black/[0.04] hover:bg-surface-50 transition-colors"
            aria-label="Track order"
          >
            <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
            </svg>
          </Link>

          {/* Cart */}
          <Link
            href="/cart"
            className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-brand-500 text-white shadow-btn-green hover:bg-brand-600 transition-all duration-150 active:scale-95"
            aria-label="Cart"
          >
            <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
            </svg>
            {totalItems > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-ink-900 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1 ring-2 ring-[#FFFCF8]">
                {totalItems}
              </span>
            )}
          </Link>

          {/* Profile / Login */}
          {isAuthenticated ? (
            <Link
              href="/profile"
              className="flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-xl bg-white shadow-btn ring-1 ring-black/[0.04] hover:bg-surface-50 transition-colors"
            >
              <div className="w-7 h-7 bg-gradient-to-br from-brand-400 to-brand-600 rounded-lg flex items-center justify-center shrink-0">
                <span className="text-white text-xs font-bold">
                  {(profile?.full_name || 'U')[0].toUpperCase()}
                </span>
              </div>
              <span className="text-xs font-semibold text-ink-900 hidden sm:block max-w-[80px] truncate">
                {profile?.full_name?.split(' ')[0] || 'Account'}
              </span>
            </Link>
          ) : (
            <Link
              href="/auth/login"
              className="bg-white text-ink-900 px-4 py-2 rounded-xl text-sm font-semibold shadow-btn ring-1 ring-black/[0.04] hover:bg-surface-50 transition-colors"
            >
              Log in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
