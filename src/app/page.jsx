'use client';

import { useState, useMemo } from 'react';
import MenuCard from '../components/MenuCard';
import CategoryFilter from '../components/CategoryFilter';
import SearchBar from '../components/SearchBar';
import { getAllItems, formatPrice } from '../lib/menu-data';
import { useCart } from '../context/CartContext';
import Link from 'next/link';

export default function MenuPage() {
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const { totalItems, total } = useCart();
  const allItems = useMemo(() => getAllItems(), []);

  const filtered = useMemo(() => {
    let result = allItems;
    if (category !== 'all') {
      result = result.filter(item => item.category === category);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(item =>
        item.name.toLowerCase().includes(q) ||
        (item.description && item.description.toLowerCase().includes(q))
      );
    }
    return result;
  }, [allItems, category, search]);

  return (
    <div className="pb-4">
      {/* Hero */}
      <div className="bg-[#1A1A2E] text-white">
        <div className="max-w-6xl mx-auto px-4 py-8 md:py-14">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 bg-[#34C759] rounded-full animate-pulse" />
            <span className="text-xs font-medium text-[#34C759]">Open Now</span>
            <span className="text-[#8E8E93] text-xs mx-1">|</span>
            <span className="text-xs text-[#8E8E93]">Delivery: GH₵ 10</span>
          </div>
          <h2 className="text-2xl md:text-4xl font-bold leading-tight text-balance">
            Kenkey & Grilled<br className="md:hidden" /> Proteins, Delivered
          </h2>
          <p className="mt-2 text-[#8E8E93] text-sm max-w-md leading-relaxed">
            Fresh kenkey with your choice of grilled chicken, fish, turkey and more. Order now, pay online.
          </p>
        </div>
      </div>

      {/* Sticky search + filters */}
      <div className="sticky top-14 z-40 bg-[#F5F5F5] pt-3 pb-2 space-y-2.5">
        <SearchBar value={search} onChange={setSearch} />
        <CategoryFilter active={category} onChange={setCategory} />
      </div>

      {/* Results count */}
      <div className="max-w-6xl mx-auto px-4 pt-2 pb-1">
        <p className="text-xs font-medium text-[#8E8E93]">
          {filtered.length} item{filtered.length !== 1 ? 's' : ''}
          {search && ` for "${search}"`}
        </p>
      </div>

      {/* Menu grid */}
      {filtered.length > 0 ? (
        <div className="max-w-6xl mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 px-4 pt-1">
          {filtered.map(item => (
            <MenuCard key={item.name} item={item} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
          <div className="w-16 h-16 bg-[#F5F5F5] rounded-full flex items-center justify-center mb-3">
            <svg className="w-7 h-7 text-[#8E8E93]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
          </div>
          <h3 className="font-semibold text-[#1A1A2E]">No items found</h3>
          <p className="text-sm text-[#8E8E93] mt-1">Try a different search term</p>
        </div>
      )}

      {/* Floating cart bar */}
      {totalItems > 0 && (
        <div className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:right-6 md:w-auto z-50">
          <Link
            href="/cart"
            className="flex items-center justify-between bg-[#34C759] text-white px-5 py-3.5 rounded-2xl shadow-lg shadow-[#34C759]/25 hover:bg-[#2AA84A] transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="w-6 h-6 bg-white/20 rounded-lg flex items-center justify-center text-xs font-bold">
                {totalItems}
              </span>
              <span className="font-semibold text-sm">View cart</span>
            </div>
            <span className="font-bold text-sm ml-6">{formatPrice(total)}</span>
          </Link>
        </div>
      )}
    </div>
  );
}
