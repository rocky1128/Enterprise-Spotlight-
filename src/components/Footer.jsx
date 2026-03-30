'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function Footer() {
  const pathname = usePathname();

  if (pathname.startsWith('/auth') || pathname.startsWith('/checkout') || pathname.startsWith('/order')) return null;

  return (
    <footer className="bg-ink-900 text-white hidden md:block">
      <div className="max-w-6xl mx-auto px-6 pt-14 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-white/10">
                <Image
                  src="/images/komis.png"
                  alt="Komis Kenkey logo"
                  width={36}
                  height={36}
                  className="h-full w-full object-contain"
                />
              </div>
              <span className="font-bold text-lg tracking-tight">Komis Kenkey</span>
            </div>
            <p className="text-sm text-ink-400 leading-relaxed max-w-[240px]">
              Delicious kenkey delivered to your doorstep. Experience the authentic taste of home.
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="font-semibold text-sm mb-4 text-white/80 uppercase tracking-wider text-2xs">Quick Links</h3>
            <ul className="space-y-3">
              {[
                { href: '/', label: 'Home' },
                { href: '/menu', label: 'Menu' },
                { href: '/track', label: 'My Orders' },
                { href: '/profile', label: 'Profile' },
                { href: '/cart', label: 'Cart' },
              ].map(link => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-ink-400 hover:text-brand-400 transition-colors duration-150">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="font-semibold text-sm mb-4 text-white/80 uppercase tracking-wider text-2xs">Contact Us</h3>
            <ul className="space-y-3 text-sm text-ink-400">
              <li className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] flex items-center justify-center flex-shrink-0">
                  <svg className="w-4 h-4 text-brand-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                  </svg>
                </div>
                <a href="tel:0599767244" className="hover:text-brand-400 transition-colors">0599 767 244</a>
              </li>
              <li className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] flex items-center justify-center flex-shrink-0">
                  <svg className="w-4 h-4 text-brand-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                  </svg>
                </div>
                <span>East Legon, Accra</span>
              </li>
            </ul>
          </div>

          {/* Opening Hours */}
          <div>
            <h3 className="font-semibold text-sm mb-4 text-white/80 uppercase tracking-wider text-2xs">Opening Hours</h3>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between items-center py-2 border-b border-white/[0.06]">
                <span className="text-ink-400">Monday - Saturday</span>
                <span className="text-white/90 font-medium text-sm">10 AM - 5 PM</span>
              </div>
              <div className="flex justify-between items-center py-2">
                <span className="text-ink-400">Sunday</span>
                <span className="text-red-400/90 font-medium text-sm">Closed</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-white/[0.06] mt-12 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-ink-500">
            &copy; {new Date().getFullYear()} Komis Kenkey. All rights reserved.
          </p>
          <p className="text-xs text-ink-500">
            Payments secured by Paystack
          </p>
        </div>
      </div>
    </footer>
  );
}
