'use client';

import { categories } from '../lib/menu-data';

export default function CategoryFilter({ active, onChange }) {
  return (
    <div className="flex gap-2 overflow-x-auto py-1 scrollbar-hide">
      {categories.map(cat => (
        <button
          key={cat.key}
          onClick={() => onChange(cat.key)}
          className={`${active === cat.key ? 'pill-active' : 'pill-inactive'} !px-3.5 !py-2 !text-[13px] sm:!px-4 sm:!py-2.5 sm:!text-sm`}
        >
          <span className="sm:hidden">{cat.shortLabel || cat.label}</span>
          <span className="hidden sm:inline">{cat.label}</span>
        </button>
      ))}
    </div>
  );
}
