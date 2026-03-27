'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function Footer() {
  const pathname = usePathname();

  // Hide on auth, checkout, and order pages
  if (pathname.startsWith('/auth') || pathname.startsWith('/checkout') || pathname.startsWith('/order')) return null;

  return (
    <footer className="bg-[#1A1A2E] text-white hidden md:block">
      <div className="max-w-6xl mx-auto px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-9 h-9 bg-[#34C759] rounded-xl flex items-center justify-center">
                <span className="text-white font-bold text-base">K</span>
              </div>
              <span className="font-bold text-lg tracking-tight">Komis Kenkey</span>
            </div>
            <p className="text-sm text-[#8E8E93] leading-relaxed">
              Delicious kenkey delivered to your doorstep. Experience the authentic taste of home.
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="font-semibold text-sm mb-4 text-white/90">Quick Links</h3>
            <ul className="space-y-2.5">
              {[
                { href: '/', label: 'Menu' },
                { href: '/track', label: 'My Orders' },
                { href: '/profile', label: 'Profile' },
                { href: '/cart', label: 'Cart' },
              ].map(link => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-[#8E8E93] hover:text-[#34C759] transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="font-semibold text-sm mb-4 text-white/90">Contact Us</h3>
            <ul className="space-y-2.5 text-sm text-[#8E8E93]">
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-[#34C759] flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                </svg>
                <a href="tel:0599767244" className="hover:text-[#34C759] transition-colors">0599767244</a>
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-[#34C759] flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                </svg>
                <span>East Legon, Accra</span>
              </li>
            </ul>
          </div>

          {/* Opening Hours */}
          <div>
            <h3 className="font-semibold text-sm mb-4 text-white/90">Opening Hours</h3>
            <ul className="space-y-2 text-sm text-[#8E8E93]">
              <li className="flex justify-between">
                <span>Monday - Saturday</span>
                <span className="text-white/80 font-medium">9:00 AM - 5:00 PM</span>
              </li>
              <li className="flex justify-between">
                <span>Sunday</span>
                <span className="text-[#FF3B30]/80 font-medium">Closed</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-white/10 mt-10 pt-6 text-center">
          <p className="text-xs text-[#8E8E93]">
            &copy; {new Date().getFullYear()} Komis Kenkey. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
