'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { formatPrice } from '../../lib/menu-data';
import { formatScheduleLabel } from '../../lib/scheduling';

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
    schedule,
    saveCurrentCartAsMeal,
    customerInfo,
    savedAddresses,
    applySavedAddress,
    selectedAddressId,
    detectedLocation,
    useDetectedLocationAsAddress,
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
        <button onClick={handleClear} className="text-xs text-[#FF3B30] font-semibold">Clear all</button>
      </div>

      <div className="card p-4 mb-4 bg-gradient-to-br from-white to-[#F7FAF8] border border-[#EEF0F2]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#34C759] uppercase tracking-[0.2em]">Order setup</p>
            <h2 className="text-base font-bold text-[#1A1A2E] mt-1">
              {orderType === 'delivery' ? 'Delivery' : 'Pickup'}
            </h2>
            <p className="text-xs text-[#8E8E93] mt-1">
              {schedule.type === 'scheduled' && schedule.slot
                ? `Scheduled for ${formatScheduleLabel(schedule.slot)}`
                : 'ASAP ordering selected'}
            </p>
          </div>

          {orderType === 'delivery' && (
            <div className="rounded-2xl bg-[#F5F8F6] px-3 py-2 text-right">
              <p className="text-[11px] text-[#8E8E93]">
                {deliveryZone.source === 'distance' ? 'Delivery distance' : 'Delivery estimate'}
              </p>
              <p className="text-sm font-semibold text-[#1A1A2E]">{deliveryZone.name}</p>
              <p className="text-[11px] text-[#8E8E93]">{deliveryZone.eta}</p>
            </div>
          )}
        </div>
      </div>

      {orderType === 'delivery' && (
        <div className="card p-4 mb-4">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#1A1A2E]">Delivery address</h2>
              <p className="text-xs text-[#8E8E93] mt-1">
                {activeAddress
                  ? activeAddress
                  : 'Choose where you want your order delivered.'}
              </p>
            </div>
            <Link href="/checkout" className="text-[11px] font-semibold text-[#34C759]">
              Change
            </Link>
          </div>

          <div className="space-y-2">
            {detectedLocation?.fullAddress && (
              <button
                onClick={useDetectedLocationAsAddress}
                className={`w-full rounded-2xl border p-3 text-left transition-colors ${
                  usingDetectedLocation
                    ? 'border-[#34C759] bg-[#E8F9ED]'
                    : 'border-[#EEEEEE] hover:border-[#D9E6DD]'
                }`}
              >
                <p className="text-sm font-semibold text-[#1A1A2E]">Current location</p>
                <p className="text-xs text-[#8E8E93] mt-1">{detectedLocation.fullAddress}</p>
              </button>
            )}

            {savedAddresses.slice(0, 3).map((address) => (
              <button
                key={address.id}
                onClick={() => applySavedAddress(address.id)}
                className={`w-full rounded-2xl border p-3 text-left transition-colors ${
                  selectedAddressId === address.id
                    ? 'border-[#34C759] bg-[#E8F9ED]'
                    : 'border-[#EEEEEE] hover:border-[#D9E6DD]'
                }`}
              >
                <p className="text-sm font-semibold text-[#1A1A2E]">{address.label}</p>
                <p className="text-xs text-[#8E8E93] mt-1">{address.address}</p>
              </button>
            ))}

            {!detectedLocation?.fullAddress && savedAddresses.length === 0 && (
              <Link href="/checkout" className="btn-outline w-full text-center block">
                Add delivery address
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="space-y-2">
        {items.map((item) => (
          <div key={item.name} className="card p-4">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <h3 className="font-medium text-[#1A1A2E] text-sm truncate">{item.name}</h3>
                <p className="text-xs text-[#8E8E93] mt-0.5">{formatPrice(item.price * item.quantity)}</p>
                <button
                  onClick={() => handleRemove(item.name)}
                  className="text-[11px] text-[#FF3B30] font-semibold mt-2"
                >
                  Remove
                </button>
              </div>
              <div className="flex items-center gap-1 bg-[#F5F5F5] rounded-xl p-0.5">
                <button
                  onClick={() => updateQuantity(item.name, item.quantity - 1)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[#1A1A2E] font-medium hover:bg-[#EEEEEE] transition-colors"
                >
                  -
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
          </div>
        ))}
      </div>

      <div className="card p-4 mt-4">
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-[#8E8E93]">Subtotal</span>
            <span className="font-medium text-[#1A1A2E]">{formatPrice(subtotal)}</span>
          </div>
          {orderType === 'delivery' && (
            <div className="flex justify-between text-sm">
              <span className="text-[#8E8E93]">
                Delivery {deliveryZone.name ? `(${deliveryZone.name})` : ''}
              </span>
              <span className="font-medium text-[#1A1A2E]">{formatPrice(deliveryFee)}</span>
            </div>
          )}
          <div className="border-t border-[#F5F5F5] pt-2">
            <div className="flex justify-between">
              <span className="font-bold text-[#1A1A2E]">Total</span>
              <span className="font-bold text-[#1A1A2E]">{formatPrice(total)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="card p-4 mt-4">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <h2 className="text-sm font-bold text-[#1A1A2E]">Save this meal</h2>
            <p className="text-xs text-[#8E8E93] mt-1">Create a reusable shortcut for your regular order.</p>
          </div>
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

      <div className="mt-5 space-y-2.5">
        <Link href="/checkout" className="btn-green w-full text-center block">
          Checkout · {formatPrice(total)}
        </Link>
        <Link href="/" className="btn-outline w-full text-center block">Add more items</Link>
      </div>
    </div>
  );
}
