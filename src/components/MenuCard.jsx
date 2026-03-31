'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useSoldOut } from '../context/SoldOutContext';
import { formatPrice } from '../lib/menu-data';

export default function MenuCard({ item }) {
  const { items, addItem, updateQuantity, favoriteItems, toggleFavorite } = useCart();
  const { showToast } = useToast();
  const { isSoldOut } = useSoldOut();
  const [imageError, setImageError] = useState(false);
  const [isAdding, setIsAdding] = useState(false);

  const cartItem = items.find((currentItem) => currentItem.name === item.name);
  const quantity = cartItem?.quantity || 0;
  const soldOut = isSoldOut(item.name);
  const isPlaceholderImage = item.image?.startsWith('/images/placeholders/');
  const showImage = Boolean(item.image) && !imageError && !isPlaceholderImage;
  const isFavorite = favoriteItems.includes(item.name);

  const handleAdd = () => {
    if (soldOut) return;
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
    <div className={`card-hover group flex h-full min-w-0 flex-col ${soldOut ? 'opacity-70' : ''}`}>
      {/* Image */}
      <div className="relative aspect-[1/1.02] bg-surface-100 overflow-hidden sm:aspect-[16/10]">
        {/* Sold-out overlay */}
        {soldOut && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-ink-900/40 backdrop-blur-[2px]">
            <span className="rounded-full bg-ink-900 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white">
              Sold out
            </span>
          </div>
        )}
        {showImage ? (
          <Image
            src={item.image}
            alt={item.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1200px) 25vw, 33vw"
            className="object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-out"
            onError={() => setImageError(true)}
            draggable={false}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand-50 via-white to-brand-100/60 p-4">
            <div className="flex h-20 w-full max-w-[180px] items-center justify-center rounded-2xl bg-white/80 shadow-card sm:h-24">
              <div className="relative h-10 w-16 sm:h-12 sm:w-20">
                <Image
                  src="/images/komis.png"
                  alt="Komis Kenkey logo"
                  fill
                  sizes="80px"
                  className="object-contain"
                />
              </div>
            </div>
          </div>
        )}

        {/* Favorite button */}
        <button
          onClick={handleFavoriteToggle}
          className={`absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-md transition-all duration-150 sm:right-2.5 sm:top-2.5 sm:h-8 sm:w-8 ${
            isFavorite
              ? 'bg-ink-900/90 text-white shadow-float'
              : 'bg-white/80 text-ink-700 hover:bg-white ring-1 ring-black/[0.04]'
          }`}
          aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <svg className="mx-auto h-3 w-3 sm:h-3.5 sm:w-3.5" fill={isFavorite ? 'currentColor' : 'none'} viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21.435 6.582a5.54 5.54 0 00-7.842 0L12 8.175l-1.593-1.593a5.54 5.54 0 00-7.842 7.842l1.593 1.593L12 23.1l7.842-7.083 1.593-1.593a5.54 5.54 0 000-7.842z" />
          </svg>
        </button>

        {/* Price badge */}
        <div className="absolute bottom-2 left-2 rounded-lg bg-white/95 px-2 py-1 backdrop-blur-sm ring-1 ring-black/[0.04] sm:bottom-2.5 sm:left-2.5 sm:px-2.5">
          <span className="text-[10px] font-bold text-ink-900 sm:text-xs">{formatPrice(item.price)}</span>
        </div>

        {/* Promo badge */}
        {item.category === 'promotions' && (
          <div className="absolute left-2 top-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-white shadow-btn sm:left-2.5 sm:top-2.5 sm:px-2.5 sm:text-[10px]">
            Promo
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-2.5 sm:p-3">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink-900 sm:text-sm">{item.name}</h3>
        {item.description && (
          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-500 sm:text-2xs">
            {item.description}
          </p>
        )}

        <div className="mt-auto pt-2.5 sm:pt-3">
          {soldOut ? (
            <div className="flex h-10 w-full items-center justify-center rounded-xl bg-ink-100 text-xs font-semibold text-ink-400">
              Sold out
            </div>
          ) : quantity === 0 ? (
            <>
              <button
                onClick={handleAdd}
                aria-label={`Add ${item.name} to cart`}
                className={`flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-all duration-200 sm:hidden ${
                  isAdding
                    ? 'bg-brand-500 text-white scale-[0.97]'
                    : 'bg-surface-100 text-ink-900 hover:bg-surface-200 active:scale-[0.97] ring-1 ring-ink-200/50'
                }`}
              >
                {isAdding ? (
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                ) : (
                  <>
                    <span>Add</span>
                    <span className="text-base leading-none">+</span>
                  </>
                )}
              </button>
              <button
                onClick={handleAdd}
                className={`hidden w-full rounded-xl py-2.5 text-xs font-semibold transition-all duration-200 sm:block ${
                  isAdding
                    ? 'bg-brand-500 text-white scale-[0.97]'
                    : 'bg-surface-100 text-ink-900 hover:bg-surface-200 active:scale-[0.97] ring-1 ring-ink-200/50'
                }`}
              >
                {isAdding ? (
                  <span className="flex items-center justify-center gap-1.5">
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                    Added
                  </span>
                ) : 'Add to cart'}
              </button>
            </>
          ) : (
            <div className="flex items-center justify-between rounded-xl bg-brand-500 p-0.5">
              <button
                onClick={() => updateQuantity(item.name, quantity - 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-xs font-bold text-white transition-colors hover:bg-white/30 active:scale-95 sm:h-8 sm:w-8 sm:text-sm"
                aria-label={`Remove one ${item.name}`}
              >
                &minus;
              </button>
              <span className="min-w-[1.25rem] text-center text-xs font-bold tabular-nums text-white sm:min-w-[1.5rem] sm:text-sm">{quantity}</span>
              <button
                onClick={() => updateQuantity(item.name, quantity + 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-xs font-bold text-white transition-colors hover:bg-white/30 active:scale-95 sm:h-8 sm:w-8 sm:text-sm"
                aria-label={`Add one ${item.name}`}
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
