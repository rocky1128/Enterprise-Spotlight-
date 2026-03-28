'use client';

import { categories } from '../lib/menu-data';

export default function CategoryFilter({ active, onChange }) {
  return (
    <div className="flex gap-2 overflow-x-auto py-1 scrollbar-hide">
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
