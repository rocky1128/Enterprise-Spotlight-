'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export function useRoutePrefetch(paths = []) {
  const router = useRouter();
  const pathKey = paths.join('|');

  useEffect(() => {
    const normalizedPaths = pathKey ? pathKey.split('|') : [];

    if (!normalizedPaths.length) {
      return undefined;
    }

    const prefetchRoutes = () => {
      normalizedPaths.forEach((path) => {
        router.prefetch(path);
      });
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const idleCallbackId = window.requestIdleCallback(prefetchRoutes, { timeout: 1200 });
      return () => window.cancelIdleCallback(idleCallbackId);
    }

    const timeoutId = window.setTimeout(prefetchRoutes, 150);
    return () => window.clearTimeout(timeoutId);
  }, [pathKey, router]);
}
