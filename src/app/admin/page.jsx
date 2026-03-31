'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { useSoldOut } from '../../context/SoldOutContext';
import { getAllItems, formatPrice } from '../../lib/menu-data';

export default function AdminPage() {
  const router = useRouter();
  const { isAuthenticated, loading, accessToken } = useAuth();
  const { soldOutItems, toggleSoldOut } = useSoldOut();
  const [toggling, setToggling] = useState(null);
  const [search, setSearch] = useState('');

  const allItems = getAllItems();
  const filteredItems = allItems.filter((item) =>
    item.name.toLowerCase().includes(search.toLowerCase()),
  );

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.push('/auth/login');
    }
  }, [loading, isAuthenticated, router]);

  if (loading || !isAuthenticated) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 spinner" />
      </div>
    );
  }

  const handleToggle = async (itemName) => {
    setToggling(itemName);
    try {
      await toggleSoldOut(itemName, accessToken);
    } finally {
      setToggling(null);
    }
  };

  const soldOutCount = soldOutItems.size;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="section-label">POS Staff</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-900">Manage Stock</h1>
          <p className="mt-1 text-sm text-ink-500">
            {soldOutCount > 0 ? `${soldOutCount} item${soldOutCount !== 1 ? 's' : ''} marked sold out` : 'All items available'}
          </p>
        </div>
        <Link href="/menu" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
          View menu
        </Link>
      </div>

      <div className="mb-4">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search menu items..."
          className="input-field"
        />
      </div>

      <div className="rounded-[24px] border border-ink-200/70 bg-white overflow-hidden shadow-card">
        {filteredItems.map((item, idx) => {
          const isSoldOut = soldOutItems.has(item.name);
          const isToggling = toggling === item.name;

          return (
            <div
              key={item.name}
              className={`flex items-center justify-between gap-4 px-5 py-4 ${idx !== 0 ? 'border-t border-ink-100' : ''}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className={`text-sm font-semibold ${isSoldOut ? 'text-ink-400 line-through' : 'text-ink-900'}`}>
                    {item.name}
                  </p>
                  {isSoldOut && (
                    <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-500">
                      Sold out
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-ink-400">
                  {formatPrice(item.price)} · {item.category === 'mainPackages' ? 'Package' : item.category === 'promotions' ? 'Promo' : 'Extra'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleToggle(item.name)}
                disabled={isToggling}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none disabled:opacity-50 ${
                  isSoldOut ? 'bg-brand-500' : 'bg-ink-200'
                }`}
                aria-label={isSoldOut ? `Mark ${item.name} as available` : `Mark ${item.name} as sold out`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${
                    isSoldOut ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          );
        })}

        {filteredItems.length === 0 && (
          <div className="px-5 py-10 text-center text-sm text-ink-500">No items match your search.</div>
        )}
      </div>

      <p className="mt-4 text-center text-xs text-ink-400">
        Changes sync instantly to the menu in real-time.
      </p>
    </div>
  );
}
