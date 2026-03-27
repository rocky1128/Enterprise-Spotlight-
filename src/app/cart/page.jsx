'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { formatPrice } from '../../lib/menu-data';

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
    saveCurrentCartAsMeal,
    customerInfo,
    savedAddresses,
    applySavedAddress,
    selectedAddressId,
    detectedLocation,
    useDetectedLocationAsAddress,
    isResolvingDeliveryQuote,
  } = useCart();
  const { showToast } = useToast();
  const [mealName, setMealName] = useState('');

  const handleClear = () => {
    clearCart();
    showToast('Cart cleared', 'info');
  };

  const handleRemove = (name) => {
    removeItem(name);
    showToast('Item removed from cart', 'info');
  };

  const handleSaveMeal = () => {
    const savedMeal = saveCurrentCartAsMeal(mealName);

    if (!savedMeal) {
      showToast('Add a short name before saving this meal', 'error');
      return;
    }

    setMealName('');
    showToast('Saved meal added to your shortcuts', 'success');
  };

  const activeAddress = customerInfo.address || '';
  const usingDetectedLocation = Boolean(
    detectedLocation?.fullAddress && activeAddress && detectedLocation.fullAddress === activeAddress,
  );

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <div className="w-16 h-16 bg-surface-100 rounded-2xl flex items-center justify-center mb-4">
          <svg className="w-7 h-7 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-ink-900 tracking-tight">Your cart is empty</h2>
        <p className="text-base text-ink-500 mt-1.5">Browse the menu to add items</p>
        <Link href="/" className="btn-green mt-6">Browse menu</Link>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-ink-900 tracking-tight">Your Cart</h1>
          <p className="text-sm text-ink-500 mt-0.5">{totalItems} item{totalItems !== 1 ? 's' : ''}</p>
        </div>
        <button onClick={handleClear} className="text-xs text-accent-red font-semibold hover:text-red-600 transition-colors px-2 py-1">
          Clear all
        </button>
      </div>

      {/* Order setup card */}
      <div className="card-bordered p-4 mb-4 bg-gradient-to-br from-white to-brand-50/30">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="section-label">Order setup</p>
            <h2 className="text-lg font-bold text-ink-900 mt-1">
              {orderType === 'delivery' ? 'Delivery' : 'Pickup'}
            </h2>
            <p className="text-xs text-ink-500 mt-0.5">Prepare as soon as possible</p>
          </div>

          {orderType === 'delivery' && (
            <div className="rounded-xl bg-surface-50 px-3 py-2.5 text-right border border-ink-200/40">
              <p className="text-2xs text-ink-500">
                {deliveryZone.source === 'route'
                  ? 'Exact route quote'
                  : deliveryZone.source === 'pending'
                    ? 'Fee pending'
                    : 'Delivery estimate'}
              </p>
              <p className="text-sm font-semibold text-ink-900 mt-0.5">{deliveryZone.name}</p>
              <p className="text-2xs text-ink-500 mt-0.5">
                {isResolvingDeliveryQuote
                  ? 'Checking route...'
                  : deliveryZone.eta || 'Add address in checkout'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Delivery address section */}
      {orderType === 'delivery' && (
        <div className="card p-4 mb-4">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h2 className="text-sm font-bold text-ink-900">Delivery address</h2>
              <p className="text-xs text-ink-500 mt-0.5">
                {activeAddress || 'Choose where you want your order delivered.'}
              </p>
            </div>
            <Link href="/checkout" className="text-2xs font-semibold text-brand-600 hover:text-brand-700 transition-colors">
              Change
            </Link>
          </div>

          <div className="space-y-2">
            {detectedLocation?.fullAddress && (
              <button
                onClick={useDetectedLocationAsAddress}
                className={`w-full rounded-xl border-2 p-3 text-left transition-all ${
                  usingDetectedLocation
                    ? 'border-brand-500 bg-brand-50'
                    : 'border-ink-200/60 hover:border-ink-300'
                }`}
              >
                <p className="text-sm font-semibold text-ink-900">Current location</p>
                <p className="text-xs text-ink-500 mt-0.5">{detectedLocation.fullAddress}</p>
              </button>
            )}

            {savedAddresses.slice(0, 3).map((address) => (
              <button
                key={address.id}
                onClick={() => applySavedAddress(address.id)}
                className={`w-full rounded-xl border-2 p-3 text-left transition-all ${
                  selectedAddressId === address.id
                    ? 'border-brand-500 bg-brand-50'
                    : 'border-ink-200/60 hover:border-ink-300'
                }`}
              >
                <p className="text-sm font-semibold text-ink-900">{address.label}</p>
                <p className="text-xs text-ink-500 mt-0.5">{address.address}</p>
              </button>
            ))}

            {!detectedLocation?.fullAddress && savedAddresses.length === 0 && (
              <Link href="/checkout" className="btn-outline w-full text-center block">
                Add delivery address
              </Link>
            )}
          </div>

          {deliveryZone.source !== 'route' && (
            <p className="text-2xs text-ink-500 mt-3 leading-relaxed">
              Pin your spot in checkout for the most accurate delivery fee.
            </p>
          )}
        </div>
      )}

      {/* Cart items */}
      <div className="space-y-2">
        {items.map((item) => (
          <div key={item.name} className="card p-4">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-ink-900 text-base">{item.name}</h3>
                <p className="text-sm text-ink-500 mt-0.5 tabular-nums">{formatPrice(item.price * item.quantity)}</p>
                <button
                  onClick={() => handleRemove(item.name)}
                  className="text-2xs text-accent-red font-semibold mt-2 hover:text-red-600 transition-colors"
                >
                  Remove
                </button>
              </div>
              <div className="flex items-center gap-0.5 bg-surface-100 rounded-xl p-0.5 ring-1 ring-ink-200/40">
                <button
                  onClick={() => updateQuantity(item.name, item.quantity - 1)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-900 font-medium hover:bg-surface-200 transition-colors active:scale-95"
                >
                  &minus;
                </button>
                <span className="w-7 text-center font-semibold text-sm text-ink-900 tabular-nums">{item.quantity}</span>
                <button
                  onClick={() => updateQuantity(item.name, item.quantity + 1)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-900 font-medium hover:bg-surface-200 transition-colors active:scale-95"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Order summary */}
      <div className="card p-4 mt-4">
        <h3 className="text-sm font-bold text-ink-900 mb-3">Order summary</h3>
        <div className="space-y-2.5">
          <div className="flex justify-between text-base">
            <span className="text-ink-500">Subtotal</span>
            <span className="font-medium text-ink-900 tabular-nums">{formatPrice(subtotal)}</span>
          </div>
          {orderType === 'delivery' && (
            <div className="flex justify-between text-base">
              <span className="text-ink-500">
                {deliveryZone.source === 'pending'
                  ? 'Delivery (set after address)'
                  : `Delivery ${deliveryZone.name ? `(${deliveryZone.name})` : ''}`}
              </span>
              <span className="font-medium text-ink-900 tabular-nums">
                {deliveryZone.source === 'pending' ? 'Pending' : formatPrice(deliveryFee)}
              </span>
            </div>
          )}
          {orderType === 'delivery' && (
            <p className="text-2xs text-ink-500 leading-relaxed">
              {deliveryZone.source === 'route'
                ? 'Fee based on driving route to your pinned address.'
                : deliveryZone.source === 'pending'
                  ? 'Add your delivery address in checkout to calculate the fee.'
                  : 'Estimate only — pin your location for an exact fee.'}
            </p>
          )}
          <div className="divider" />
          <div className="flex justify-between pt-0.5">
            <span className="font-bold text-ink-900 text-lg">Total</span>
            <span className="font-bold text-ink-900 text-lg tabular-nums">{formatPrice(total)}</span>
          </div>
        </div>
      </div>

      {/* Save meal shortcut */}
      <div className="card p-4 mt-4">
        <div className="mb-3">
          <h2 className="text-sm font-bold text-ink-900">Save this meal</h2>
          <p className="text-xs text-ink-500 mt-0.5">Create a reusable shortcut for your regular order.</p>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={mealName}
            onChange={(event) => setMealName(event.target.value)}
            placeholder="e.g. Friday office lunch"
            className="input-field flex-1"
          />
          <button onClick={handleSaveMeal} className="btn-outline !px-4 !py-3">Save</button>
        </div>
      </div>

      {/* Action buttons */}
      <div className="mt-6 space-y-2.5">
        <Link href="/checkout" className="btn-green w-full text-center block">
          Checkout · {formatPrice(total)}
        </Link>
        <Link href="/" className="btn-outline w-full text-center block">Add more items</Link>
      </div>
    </div>
  );
}
