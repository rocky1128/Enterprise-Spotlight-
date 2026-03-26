'use client';

import { useCart } from '../../context/CartContext';
import { formatPrice } from '../../lib/menu-data';
import Link from 'next/link';

export default function CartPage() {
  const { items, updateQuantity, removeItem, clearCart, subtotal, deliveryFee, total, totalItems } = useCart();

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <div className="w-16 h-16 bg-[#F5F5F5] rounded-full flex items-center justify-center mb-4">
          <svg className="w-8 h-8 text-[#8E8E93]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121 0 2.002-.881 1.745-1.97l-1.651-6.983A1.125 1.125 0 0016.966 4.5H7.313" />
          </svg>
        </div>
        <h2 className="text-lg font-bold text-[#1A1A2E]">Your cart is empty</h2>
        <p className="text-sm text-[#8E8E93] mt-1">Browse the menu to add items</p>
        <Link href="/" className="btn-green mt-5">Browse menu</Link>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-lg font-bold text-[#1A1A2E]">Cart <span className="text-[#8E8E93] font-normal">({totalItems})</span></h1>
        <button onClick={clearCart} className="text-xs text-[#FF3B30] font-semibold">Clear all</button>
      </div>

      {/* Items */}
      <div className="space-y-2">
        {items.map(item => (
          <div key={item.name} className="card p-4 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <h3 className="font-medium text-[#1A1A2E] text-sm truncate">{item.name}</h3>
              <p className="text-xs text-[#8E8E93] mt-0.5">{formatPrice(item.price * item.quantity)}</p>
            </div>
            <div className="flex items-center gap-1 bg-[#F5F5F5] rounded-xl p-0.5">
              <button
                onClick={() => updateQuantity(item.name, item.quantity - 1)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#1A1A2E] font-medium hover:bg-[#EEEEEE] transition-colors"
              >
                −
              </button>
              <span className="w-6 text-center font-semibold text-sm text-[#1A1A2E]">{item.quantity}</span>
              <button
                onClick={() => updateQuantity(item.name, item.quantity + 1)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#1A1A2E] font-medium hover:bg-[#EEEEEE] transition-colors"
              >
                +
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Summary */}
      <div className="card p-4 mt-4">
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-[#8E8E93]">Subtotal</span>
            <span className="font-medium text-[#1A1A2E]">{formatPrice(subtotal)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-[#8E8E93]">Delivery</span>
            <span className="font-medium text-[#1A1A2E]">{formatPrice(deliveryFee)}</span>
          </div>
          <div className="border-t border-[#F5F5F5] pt-2">
            <div className="flex justify-between">
              <span className="font-bold text-[#1A1A2E]">Total</span>
              <span className="font-bold text-[#1A1A2E]">{formatPrice(total)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 space-y-2.5">
        <Link href="/checkout" className="btn-green w-full text-center block">
          Checkout &middot; {formatPrice(total)}
        </Link>
        <Link href="/" className="btn-outline w-full text-center block">Add more items</Link>
      </div>
    </div>
  );
}
