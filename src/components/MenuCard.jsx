'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatPrice } from '../lib/menu-data';

export default function MenuCard({ item }) {
  const { items, addItem, updateQuantity, favoriteItems, toggleFavorite } = useCart();
  const { showToast } = useToast();
  const [imageError, setImageError] = useState(false);
  const [isAdding, setIsAdding] = useState(false);

  const cartItem = items.find((currentItem) => currentItem.name === item.name);
  const quantity = cartItem?.quantity || 0;
  const showImage = Boolean(item.image) && !imageError;
  const isFavorite = favoriteItems.includes(item.name);

  const handleAdd = () => {
    setIsAdding(true);
    addItem({ name: item.name, price: item.price, category: item.category });
    showToast(`${item.name} added to cart`, 'success');
    setTimeout(() => setIsAdding(false), 400);
  };

  const handleFavoriteToggle = () => {
    toggleFavorite(item.name);
    showToast(isFavorite ? 'Removed from favorites' : 'Added to favorites', 'info');
  };

  return (
    <div className="card-hover group flex flex-col h-full">
      {/* Image */}
      <div className="relative aspect-[16/10] bg-surface-100 overflow-hidden">
        {showImage ? (
          <Image
            src={item.image}
            alt={item.name}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-out"
            onError={() => setImageError(true)}
            draggable={false}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-start justify-end bg-gradient-to-br from-brand-50 via-white to-brand-100/60 p-4">
            <div className="w-9 h-9 rounded-xl bg-white/90 flex items-center justify-center shadow-card">
              <svg className="w-4 h-4 text-brand-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v18m9-9H3" />
              </svg>
            </div>
            <p className="mt-2.5 section-label text-[10px]">
              {item.category === 'promotions' ? 'Featured promo' : item.category === 'extras' ? 'Extra item' : 'Fresh package'}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-ink-900">{item.name}</p>
          </div>
        )}

        {/* Favorite button */}
        <button
          onClick={handleFavoriteToggle}
          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full backdrop-blur-md transition-all duration-150 ${
            isFavorite
              ? 'bg-ink-900/90 text-white shadow-float'
              : 'bg-white/80 text-ink-700 hover:bg-white ring-1 ring-black/[0.04]'
          }`}
          aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <svg className="w-3.5 h-3.5 mx-auto" fill={isFavorite ? 'currentColor' : 'none'} viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21.435 6.582a5.54 5.54 0 00-7.842 0L12 8.175l-1.593-1.593a5.54 5.54 0 00-7.842 7.842l1.593 1.593L12 23.1l7.842-7.083 1.593-1.593a5.54 5.54 0 000-7.842z" />
          </svg>
        </button>

        {/* Price badge */}
        <div className="absolute bottom-2.5 left-2.5 bg-white/95 backdrop-blur-sm px-2.5 py-1 rounded-lg ring-1 ring-black/[0.04]">
          <span className="font-bold text-ink-900 text-xs">{formatPrice(item.price)}</span>
        </div>

        {/* Promo badge */}
        {item.category === 'promotions' && (
          <div className="absolute top-2.5 left-2.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg uppercase tracking-wider shadow-btn">
            Promo
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-3 flex flex-col flex-1">
        <h3 className="font-semibold text-ink-900 text-sm leading-snug">{item.name}</h3>
        {item.description && (
          <p className="text-2xs text-ink-500 mt-1 line-clamp-2 leading-relaxed">{item.description}</p>
        )}

        <div className="mt-auto pt-3">
          {quantity === 0 ? (
            <button
              onClick={handleAdd}
              className={`w-full py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 ${
                isAdding
                  ? 'bg-brand-500 text-white scale-[0.97]'
                  : 'bg-surface-100 text-ink-900 hover:bg-surface-200 active:scale-[0.97] ring-1 ring-ink-200/50'
              }`}
            >
              {isAdding ? (
                <span className="flex items-center justify-center gap-1.5">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                  Added
                </span>
              ) : 'Add to cart'}
            </button>
          ) : (
            <div className="flex items-center justify-between bg-brand-500 rounded-xl p-0.5">
              <button
                onClick={() => updateQuantity(item.name, quantity - 1)}
                className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center text-white font-bold text-sm hover:bg-white/30 transition-colors active:scale-95"
              >
                &minus;
              </button>
              <span className="font-bold text-white text-sm min-w-[1.5rem] text-center tabular-nums">{quantity}</span>
              <button
                onClick={() => updateQuantity(item.name, quantity + 1)}
                className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center text-white font-bold text-sm hover:bg-white/30 transition-colors active:scale-95"
              >
                +
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
