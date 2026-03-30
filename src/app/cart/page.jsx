'use client';

import Link from 'next/link';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { formatPrice } from '../../lib/menu-data';
import { useRoutePrefetch } from '../../hooks/useRoutePrefetch';

export default function CartPage() {
  const {
    items,
    updateQuantity,
    removeItem,
    clearCart,
    subtotal,
    total,
    totalItems,
    deliveryFee,
    orderType,
    deliveryZone,
    packagingCost,
    packagingQuantity,
  } = useCart();
  const { showToast } = useToast();

  useRoutePrefetch(items.length > 0 ? ['/menu', '/checkout', '/track'] : ['/menu']);

  const handleClear = () => {
    clearCart();
    showToast('Cart cleared', 'info');
  };

  const handleRemove = (name) => {
    removeItem(name);
    showToast('Item removed from cart', 'info');
  };

  if (items.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-surface-100">
          <svg className="h-7 w-7 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z" />
          </svg>
        </div>
        <h2 className="text-xl font-bold tracking-tight text-ink-900">Your cart is empty</h2>
        <p className="mt-1.5 text-base text-ink-500">Browse the menu to add items</p>
        <Link href="/menu" className="btn-green mt-6">Browse menu</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-6 sm:px-6">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">Your Cart</h1>
          <p className="mt-1 text-sm text-ink-500">{totalItems} item{totalItems !== 1 ? 's' : ''}</p>
        </div>
        <button
          type="button"
          onClick={handleClear}
          className="text-sm font-semibold text-brand-600 transition-colors hover:text-brand-700"
        >
          Clear all
        </button>
      </div>

      <div className="space-y-4">
        {items.map((item) => (
          <div key={item.name} className="card p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold text-ink-900">{item.name}</h2>
                <p className="mt-1 text-base text-ink-500">{formatPrice(item.price * item.quantity)}</p>
                <button
                  type="button"
                  onClick={() => handleRemove(item.name)}
                  className="mt-3 text-sm font-medium text-brand-600 transition-colors hover:text-brand-700"
                >
                  Remove
                </button>
              </div>

              <div className="flex items-center gap-1 rounded-2xl bg-surface-100 p-1">
                <button
                  type="button"
                  onClick={() => updateQuantity(item.name, item.quantity - 1)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-lg font-medium text-ink-900 transition-colors hover:bg-white"
                >
                  -
                </button>
                <span className="w-9 text-center text-base font-semibold tabular-nums text-ink-900">{item.quantity}</span>
                <button
                  type="button"
                  onClick={() => updateQuantity(item.name, item.quantity + 1)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-lg font-medium text-ink-900 transition-colors hover:bg-white"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card mt-5 p-5">
        <h2 className="text-lg font-semibold text-ink-900">Order summary</h2>

        <div className="mt-5 space-y-3 text-lg">
          <div className="flex items-center justify-between">
            <span className="text-ink-500">Subtotal</span>
            <span className="font-semibold text-ink-900">{formatPrice(subtotal)}</span>
          </div>

          {orderType === 'delivery' && (
            <div className="flex items-center justify-between">
              <span className="text-ink-500">
                {deliveryZone.source === 'pending' ? 'Delivery' : `Delivery (${deliveryZone.name})`}
              </span>
              <span className="font-semibold text-ink-900">
                {deliveryZone.source === 'pending' ? 'Pending' : formatPrice(deliveryFee)}
              </span>
            </div>
          )}

          {packagingCost > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-ink-500">Packaging ({packagingQuantity} paper bag{packagingQuantity !== 1 ? 's' : ''})</span>
              <span className="font-semibold text-ink-900">{formatPrice(packagingCost)}</span>
            </div>
          )}

          <div className="divider !mt-5" />

          <div className="flex items-center justify-between pt-1">
            <span className="text-2xl font-bold text-ink-900">Total</span>
            <span className="text-2xl font-bold text-ink-900">{formatPrice(total)}</span>
          </div>
        </div>
      </div>

      <div className="mt-6 space-y-3">
        <Link href="/checkout" className="btn-green block w-full text-center">
          Proceed to checkout - {formatPrice(total)}
        </Link>
        <Link href="/menu" className="btn-outline block w-full text-center">
          Add more items
        </Link>
      </div>
    </div>
  );
}
