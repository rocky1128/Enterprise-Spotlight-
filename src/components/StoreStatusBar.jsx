'use client';

import { useEffect, useState } from 'react';
import { getStoreStatusSnapshot } from '../lib/store-status';

export default function StoreStatusBar() {
  const [status, setStatus] = useState(() => getStoreStatusSnapshot());

  useEffect(() => {
    const syncStatus = () => setStatus(getStoreStatusSnapshot());

    syncStatus();
    const interval = window.setInterval(syncStatus, 60000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div className="bg-[#12121a] px-4 py-3 text-center text-[13px] font-medium text-white">
      <span className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 leading-relaxed">
        <span className={`h-2.5 w-2.5 rounded-full ${status.isOpen ? 'bg-emerald-400' : 'bg-red-500'}`} aria-hidden="true" />
        <span>{status.isOpen ? `Store open now. ${status.message}` : `Store closed. ${status.message}`}</span>
      </span>
    </div>
  );
}
