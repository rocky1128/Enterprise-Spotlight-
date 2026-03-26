'use client';

import { categories } from '../lib/menu-data';

export default function CategoryFilter({ active, onChange }) {
  return (
    <div className="flex gap-2 overflow-x-auto scrollbar-hide py-1 px-4 md:px-0">
      {categories.map(cat => (
        <button
          key={cat.key}
          onClick={() => onChange(cat.key)}
          className={active === cat.key ? 'pill-active' : 'pill-inactive'}
        >
          {cat.label}
        </button>
      ))}
    </div>
  );
}
