'use client';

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
      <div className="relative aspect-[16/10] bg-[#F5F5F5] overflow-hidden">
        {showImage ? (
          <img
            src={item.image}
            alt={item.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            onError={() => setImageError(true)}
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-start justify-end bg-gradient-to-br from-green-50 via-white to-emerald-100 p-4">
            <div className="w-10 h-10 rounded-2xl bg-white/90 flex items-center justify-center shadow-sm">
              <svg className="w-5 h-5 text-[#34C759]" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v18m9-9H3" />
              </svg>
            </div>
            <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#34C759]">
              {item.category === 'promotions' ? 'Featured promo' : item.category === 'extras' ? 'Extra item' : 'Fresh package'}
            </p>
            <p className="mt-1 text-sm font-semibold text-[#1A1A2E]">{item.name}</p>
          </div>
        )}

        <button
          onClick={handleFavoriteToggle}
          className={`absolute top-2 right-2 w-9 h-9 rounded-full backdrop-blur-sm border transition-colors ${
            isFavorite
              ? 'bg-[#1A1A2E] border-[#1A1A2E] text-white'
              : 'bg-white/90 border-white text-[#1A1A2E]'
          }`}
          aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <svg className="w-4 h-4 mx-auto" fill={isFavorite ? 'currentColor' : 'none'} viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21.435 6.582a5.54 5.54 0 00-7.842 0L12 8.175l-1.593-1.593a5.54 5.54 0 00-7.842 7.842l1.593 1.593L12 23.1l7.842-7.083 1.593-1.593a5.54 5.54 0 000-7.842z" />
          </svg>
        </button>

        <div className="absolute bottom-2 left-2 bg-white/95 backdrop-blur-sm px-2.5 py-1 rounded-lg">
          <span className="font-bold text-[#1A1A2E] text-xs">{formatPrice(item.price)}</span>
        </div>
        {item.category === 'promotions' && (
          <div className="absolute top-2 left-2 bg-[#FF9500] text-white text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider">
            Promo
          </div>
        )}
      </div>

      <div className="p-3 flex flex-col flex-1">
        <h3 className="font-semibold text-[#1A1A2E] text-[13px] leading-tight">{item.name}</h3>
        {item.description && (
          <p className="text-[11px] text-[#8E8E93] mt-1 line-clamp-2 leading-relaxed">{item.description}</p>
        )}

        <div className="mt-auto pt-2.5">
          {quantity === 0 ? (
            <button
              onClick={handleAdd}
              className={`w-full py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 ${
                isAdding
                  ? 'bg-[#34C759] text-white scale-95'
                  : 'bg-[#F5F5F5] text-[#1A1A2E] hover:bg-[#EEEEEE] active:scale-95'
              }`}
            >
              {isAdding ? 'Added!' : 'Add +'}
            </button>
          ) : (
            <div className="flex items-center justify-between bg-[#34C759] rounded-xl p-0.5">
              <button
                onClick={() => updateQuantity(item.name, quantity - 1)}
                className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center text-white font-bold text-sm hover:bg-white/30 transition-colors"
              >
                -
              </button>
              <span className="font-bold text-white text-sm min-w-[1.5rem] text-center">{quantity}</span>
              <button
                onClick={() => updateQuantity(item.name, quantity + 1)}
                className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center text-white font-bold text-sm hover:bg-white/30 transition-colors"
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
