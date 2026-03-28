'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import MenuCard from './MenuCard';
import CategoryFilter from './CategoryFilter';
import SearchBar from './SearchBar';
import { getAllItems, formatPrice } from '../lib/menu-data';
import { useCart } from '../context/CartContext';
import { useRoutePrefetch } from '../hooks/useRoutePrefetch';

const DEFAULT_STICKY_BAR_HEIGHT = 116;

function CartSummaryPanel({ inline = false }) {
  const {
    items,
    subtotal,
    total,
    totalItems,
    deliveryFee,
    orderType,
    deliveryZone,
    clearCart,
  } = useCart();

  return (
    <div className={`rounded-[26px] border border-ink-200/70 bg-white shadow-card ${inline ? '' : 'sticky top-[88px]'}`}>
      <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-400">My Cart</p>
          <h2 className="mt-1 text-lg font-bold text-ink-900">
            {totalItems > 0 ? `${totalItems} item${totalItems !== 1 ? 's' : ''}` : 'Empty cart'}
          </h2>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={clearCart}
            className="text-xs font-semibold text-brand-600 transition-colors hover:text-brand-700"
          >
            Clear all
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-100">
            <svg className="h-6 w-6 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.7} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z" />
            </svg>
          </div>
          <p className="mt-4 text-sm font-semibold text-ink-900">Add more items</p>
          <p className="mt-1 text-sm text-ink-500">Your running total will appear here while you shop.</p>
        </div>
      ) : (
        <>
          <div className="max-h-[320px] space-y-3 overflow-y-auto px-5 py-4">
            {items.map((item) => (
              <div key={item.name} className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink-900">{item.name}</p>
                  <p className="mt-0.5 text-xs text-ink-500">
                    {item.quantity} x {formatPrice(item.price)}
                  </p>
                </div>
                <p className="whitespace-nowrap text-sm font-semibold text-ink-900">
                  {formatPrice(item.quantity * item.price)}
                </p>
              </div>
            ))}
          </div>

          <div className="border-t border-ink-100 px-5 py-4">
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between text-ink-500">
                <span>SubTotal</span>
                <span className="font-medium text-ink-900">{formatPrice(subtotal)}</span>
              </div>
              {orderType === 'delivery' && (
                <div className="flex items-center justify-between text-ink-500">
                  <span>{deliveryZone.source === 'pending' ? 'Delivery' : `Delivery (${deliveryZone.name})`}</span>
                  <span className="font-medium text-ink-900">
                    {deliveryZone.source === 'pending' ? 'Pending' : formatPrice(deliveryFee)}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-4">
              <span className="text-base font-bold text-ink-900">Total</span>
              <span className="text-lg font-bold text-ink-900">{formatPrice(total)}</span>
            </div>

            <div className="mt-4 space-y-2.5">
              <Link href="/cart" className="btn-green block w-full text-center">
                View cart
              </Link>
              <Link href="/menu" className="btn-outline block w-full text-center">
                Add more items
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function MenuExperience({ mode = 'menu' }) {
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [stickyBarHeight, setStickyBarHeight] = useState(DEFAULT_STICKY_BAR_HEIGHT);
  const [showStickyShadow, setShowStickyShadow] = useState(false);
  const menuSectionRef = useRef(null);
  const stickyBarRef = useRef(null);
  const { totalItems, total } = useCart();

  const allItems = useMemo(() => getAllItems(), []);
  const isSearchMode = mode === 'search';
  const hasDesktopCart = totalItems > 0;

  useRoutePrefetch(totalItems > 0 ? ['/cart', '/checkout', '/track'] : ['/cart', '/track']);

  useEffect(() => {
    if (isSearchMode) {
      menuSectionRef.current?.scrollIntoView({ block: 'start' });
    }
  }, [isSearchMode]);

  useEffect(() => {
    const stickyBar = stickyBarRef.current;
    if (!stickyBar) return undefined;

    const updateStickyBarHeight = () => {
      const nextHeight = Math.ceil(stickyBar.getBoundingClientRect().height);
      if (nextHeight > 0) {
        setStickyBarHeight((currentHeight) => (
          currentHeight === nextHeight ? currentHeight : nextHeight
        ));
      }
    };

    updateStickyBarHeight();

    const resizeObserver = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => updateStickyBarHeight());

    resizeObserver?.observe(stickyBar);
    window.addEventListener('resize', updateStickyBarHeight);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateStickyBarHeight);
    };
  }, []);

  useEffect(() => {
    const updateStickyShadow = () => {
      const menuSectionTop = menuSectionRef.current?.getBoundingClientRect().top;
      if (typeof menuSectionTop !== 'number') return;

      const headerHeightValue = getComputedStyle(document.documentElement)
        .getPropertyValue('--site-header-height')
        .trim();
      const parsedHeaderHeight = Number.parseFloat(headerHeightValue);
      const headerHeight = Number.isNaN(parsedHeaderHeight) ? 60 : parsedHeaderHeight;

      setShowStickyShadow(menuSectionTop < headerHeight);
    };

    updateStickyShadow();
    window.addEventListener('scroll', updateStickyShadow, { passive: true });
    window.addEventListener('resize', updateStickyShadow);

    return () => {
      window.removeEventListener('scroll', updateStickyShadow);
      window.removeEventListener('resize', updateStickyShadow);
    };
  }, []);

  const filtered = useMemo(() => {
    let result = allItems;

    if (category !== 'all') {
      result = result.filter((item) => item.category === category);
    }

    if (search.trim()) {
      const query = search.toLowerCase();
      result = result.filter((item) => (
        item.name.toLowerCase().includes(query)
        || (item.description && item.description.toLowerCase().includes(query))
      ));
    }

    return result;
  }, [allItems, category, search]);

  return (
    <div className="overflow-x-hidden bg-[linear-gradient(180deg,#ffffff_0%,#f8fafc_100%)] pb-6">
      <div className="mx-auto max-w-6xl px-3 pb-24 pt-0 sm:px-6 sm:pt-6">
        <div className={`grid items-start gap-6 ${hasDesktopCart ? 'xl:grid-cols-[minmax(0,1fr)_340px]' : 'xl:grid-cols-1'}`}>
          <div className="min-w-0">
            <div
              ref={menuSectionRef}
              style={{ scrollMarginTop: 'calc(var(--site-header-height) + 12px)' }}
            >
              <div className="sticky top-[var(--site-header-height)] z-[100] h-0">
                <div
                  ref={stickyBarRef}
                  className={`space-y-3 bg-white px-4 py-3 transition-shadow duration-200 ${
                    showStickyShadow
                      ? 'shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                      : ''
                  }`}
                >
                  <SearchBar
                    value={search}
                    onChange={setSearch}
                    autoFocus={isSearchMode}
                    placeholder="Search menu items"
                  />
                  <CategoryFilter active={category} onChange={setCategory} />
                </div>
              </div>
            </div>

            <div style={{ paddingTop: `${stickyBarHeight + 16}px` }}>
              {filtered.length > 0 ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-3">
                  {filtered.map((item) => (
                    <MenuCard key={item.name} item={item} />
                  ))}
                </div>
              ) : (
                <div className="rounded-[24px] border border-dashed border-ink-200 bg-white px-6 py-16 text-center shadow-card">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-100">
                    <svg className="h-6 w-6 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                    </svg>
                  </div>
                  <h2 className="mt-4 text-lg font-bold text-ink-900">No items matched that search</h2>
                  <p className="mt-1 text-sm text-ink-500">Try another keyword or switch categories.</p>
                </div>
              )}

              <div className="mt-6 xl:hidden">
                <CartSummaryPanel inline />
              </div>
            </div>
          </div>

          {hasDesktopCart && (
            <div className="hidden animate-sidebar-in xl:block">
              <CartSummaryPanel />
            </div>
          )}
        </div>
      </div>

      {totalItems > 0 && (
        <div className="fixed bottom-20 left-4 right-4 z-50 xl:hidden">
          <Link
            href="/cart"
            className="flex items-center justify-between rounded-2xl bg-brand-500 px-5 py-3.5 text-white shadow-float transition-colors hover:bg-brand-600"
          >
            <span className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 text-sm font-bold">
                {totalItems}
              </span>
              <span className="font-semibold">View cart</span>
            </span>
            <span className="text-base font-bold">{formatPrice(total)}</span>
          </Link>
        </div>
      )}
    </div>
  );
}
