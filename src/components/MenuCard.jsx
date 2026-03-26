'use client';

import { useState } from 'react';
import { useCart } from '../context/CartContext';
import { formatPrice } from '../lib/menu-data';

export default function MenuCard({ item }) {
  const { items, addItem, updateQuantity } = useCart();
  const [imageError, setImageError] = useState(false);
  const [isAdding, setIsAdding] = useState(false);

  const cartItem = items.find(i => i.name === item.name);
  const quantity = cartItem?.quantity || 0;

  const handleAdd = () => {
    setIsAdding(true);
    addItem({ name: item.name, price: item.price, category: item.category });
    setTimeout(() => setIsAdding(false), 400);
  };

  return (
    <div className="card-hover group">
      {/* Image */}
      <div className="relative aspect-[16/10] bg-[#F5F5F5] overflow-hidden">
        {!imageError ? (
          <img
            src={item.image}
            alt={item.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            onError={() => setImageError(true)}
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-green-50 to-emerald-50">
            <span className="text-4xl opacity-60">🍽️</span>
          </div>
        )}
        {/* Price badge */}
        <div className="absolute bottom-2 left-2 bg-white/95 backdrop-blur-sm px-2.5 py-1 rounded-lg">
          <span className="font-bold text-[#1A1A2E] text-xs">{formatPrice(item.price)}</span>
        </div>
        {item.category === 'promotions' && (
          <div className="absolute top-2 left-2 bg-[#FF9500] text-white text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider">
            Promo
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-3">
        <h3 className="font-semibold text-[#1A1A2E] text-[13px] leading-tight">{item.name}</h3>
        {item.description && (
          <p className="text-[11px] text-[#8E8E93] mt-1 line-clamp-2 leading-relaxed">{item.description}</p>
        )}

        {/* Action */}
        <div className="mt-2.5">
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
                −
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
