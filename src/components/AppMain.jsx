'use client';

import { usePathname } from 'next/navigation';

function hidesBottomNav(pathname = '') {
  return pathname.startsWith('/auth')
    || pathname.startsWith('/checkout')
    || pathname.startsWith('/order')
    || pathname.startsWith('/rider');
}

export default function AppMain({ children }) {
  const pathname = usePathname();
  const bottomPadding = hidesBottomNav(pathname) ? 'pb-0' : 'pb-20';

  return (
    <main className={`flex-1 overflow-x-hidden ${bottomPadding} md:pb-0`}>
      {children}
    </main>
  );
}
