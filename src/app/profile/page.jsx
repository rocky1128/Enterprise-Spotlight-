'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { getMyOrders } from '../../lib/orders';
import { formatPrice } from '../../lib/menu-data';
import { getZoneById } from '../../lib/delivery';

const STATUS_MAP = {
  pending_payment: { label: 'Pending payment', color: 'bg-gray-100 text-gray-600' },
  paid: { label: 'Preparing', color: 'bg-orange-50 text-orange-600' },
  ready: { label: 'Ready', color: 'bg-[#E8F9ED] text-[#34C759]' },
  picked_up: { label: 'Picked up', color: 'bg-green-50 text-green-600' },
  delivered: { label: 'Delivered', color: 'bg-green-50 text-green-600' },
};

const GHANA_PHONE_REGEX = /^0[235]\d{8}$/;

export default function ProfilePage() {
  const router = useRouter();
  const { user, profile, isAuthenticated, signOut, loading, updateProfile, accessToken } = useAuth();
  const {
    addItem,
    setCustomerInfo,
    savedAddresses,
    removeSavedAddress,
    applySavedAddress,
    savedMeals,
    applySavedMeal,
    removeSavedMeal,
  } = useCart();
  const { showToast } = useToast();
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({ fullName: '', phone: '' });

  useEffect(() => {
    setForm({
      fullName: profile?.full_name || '',
      phone: profile?.phone || '',
    });
  }, [profile?.full_name, profile?.phone]);

  useEffect(() => {
    if (!accessToken || ordersLoaded) return;

    setOrdersLoading(true);
    getMyOrders(accessToken)
      .then((result) => {
        setOrders(result);
        setOrdersLoaded(true);
      })
      .finally(() => setOrdersLoading(false));
  }, [accessToken, ordersLoaded]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-[#34C759] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <div className="w-16 h-16 bg-[#F5F5F5] rounded-full flex items-center justify-center mb-4">
          <svg className="w-8 h-8 text-[#8E8E93]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
          </svg>
        </div>
        <h2 className="text-lg font-bold text-[#1A1A2E]">Sign in to your account</h2>
        <p className="text-sm text-[#8E8E93] mt-1">Track orders and save your details</p>
        <Link href="/auth/login" className="btn-green mt-5">Log in</Link>
        <Link href="/auth/signup" className="text-sm text-[#34C759] font-semibold mt-3">Create account</Link>
      </div>
    );
  }

  const handleLogout = async () => {
    await signOut();
    router.push('/');
  };

  const handleReorder = (order) => {
    let addedCount = 0;
    order.items?.forEach((item) => {
      for (let index = 0; index < item.quantity; index += 1) {
        addItem({ name: item.name, price: item.price, category: item.category || 'mainPackages' });
        addedCount += 1;
      }
    });
    showToast(`${addedCount} item${addedCount !== 1 ? 's' : ''} added to cart`, 'success');
  };

  const handleSaveProfile = async () => {
    const normalizedPhone = form.phone.replace(/\s/g, '');
    const trimmedName = form.fullName.trim();

    if (!trimmedName) {
      setFormError('Full name is required.');
      return;
    }

    if (!GHANA_PHONE_REGEX.test(normalizedPhone)) {
      setFormError('Enter a valid Ghana phone number, for example 0241234567.');
      return;
    }

    setIsSaving(true);
    setFormError('');

    try {
      await updateProfile({
        full_name: trimmedName,
        phone: normalizedPhone,
      });
      setCustomerInfo((current) => ({
        ...current,
        name: trimmedName,
        phone: normalizedPhone,
      }));
      setIsEditing(false);
      showToast('Profile updated', 'success');
      setOrdersLoaded(false);
    } catch (error) {
      setFormError(error.message || 'Could not update your profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const activeOrders = orders.filter((order) => ['paid', 'ready', 'pending_payment'].includes(order.status));
  const pastOrders = orders.filter((order) => ['picked_up', 'delivered'].includes(order.status));

  return (
    <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
      <div className="flex items-start gap-4">
        <div className="w-14 h-14 bg-[#34C759] rounded-full flex items-center justify-center">
          <span className="text-white text-xl font-bold">
            {(profile?.full_name || 'U')[0].toUpperCase()}
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-lg font-bold text-[#1A1A2E]">{profile?.full_name || 'User'}</h1>
          <p className="text-sm text-[#8E8E93] truncate">{user?.email}</p>
          {profile?.phone && <p className="text-xs text-[#8E8E93]">{profile.phone}</p>}
        </div>
        <button
          onClick={() => {
            setIsEditing((current) => !current);
            setFormError('');
          }}
          className="text-xs font-semibold text-[#34C759] bg-[#E8F9ED] px-3 py-2 rounded-xl"
        >
          {isEditing ? 'Close' : 'Edit profile'}
        </button>
      </div>

      {isEditing && (
        <div className="card p-4 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-[#1A1A2E]">Saved details</h2>
            <p className="text-xs text-[#8E8E93] mt-1">These details prefill checkout automatically.</p>
          </div>

          {formError && (
            <div className="px-4 py-3 bg-red-50 border border-red-100 rounded-xl text-sm text-[#FF3B30] font-medium">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-1.5">Full Name</label>
            <input
              type="text"
              value={form.fullName}
              onChange={(event) => setForm((current) => ({ ...current, fullName: event.target.value }))}
              className="input-field"
              placeholder="Kwame Asante"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-1.5">Phone Number</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
              className="input-field"
              placeholder="024 123 4567"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button onClick={handleSaveProfile} disabled={isSaving} className="btn-green flex-1">
              {isSaving ? 'Saving...' : 'Save changes'}
            </button>
            <button
              onClick={() => {
                setForm({
                  fullName: profile?.full_name || '',
                  phone: profile?.phone || '',
                });
                setFormError('');
                setIsEditing(false);
              }}
              className="btn-outline flex-1"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="card p-4">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <h2 className="text-sm font-bold text-[#1A1A2E]">Saved places</h2>
            <p className="text-xs text-[#8E8E93] mt-1">Inspired by major delivery apps, your top drop-offs stay one tap away.</p>
          </div>
          <Link href="/checkout" className="text-xs font-semibold text-[#34C759]">Open checkout</Link>
        </div>

        {savedAddresses.length > 0 ? (
          <div className="space-y-2">
            {savedAddresses.map((address) => {
              const zone = getZoneById(address.zoneId);

              return (
                <div key={address.id} className="rounded-2xl border border-[#EEF0F2] p-3 bg-[#FBFCFB]">
                  <div className="flex items-start justify-between gap-3">
                    <button onClick={() => applySavedAddress(address.id)} className="text-left flex-1">
                      <p className="text-sm font-semibold text-[#1A1A2E]">{address.label}</p>
                      <p className="text-xs text-[#8E8E93] mt-1">{address.address}</p>
                      <p className="text-[11px] text-[#34C759] mt-2">{zone.name} · {zone.eta}</p>
                    </button>
                    <button onClick={() => removeSavedAddress(address.id)} className="text-[11px] font-semibold text-[#FF3B30]">
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#F7F8F9] p-4 text-sm text-[#8E8E93]">
            Save an address during checkout and it will appear here.
          </div>
        )}
      </div>

      <div className="card p-4">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <h2 className="text-sm font-bold text-[#1A1A2E]">Saved meals</h2>
            <p className="text-xs text-[#8E8E93] mt-1">Your repeat combos, ready to drop back into the cart.</p>
          </div>
          <Link href="/cart" className="text-xs font-semibold text-[#34C759]">Save from cart</Link>
        </div>

        {savedMeals.length > 0 ? (
          <div className="space-y-2">
            {savedMeals.map((meal) => (
              <div key={meal.id} className="rounded-2xl border border-[#EEF0F2] p-3 bg-[#FBFCFB]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[#1A1A2E]">{meal.name}</p>
                    <p className="text-xs text-[#8E8E93] mt-1 line-clamp-2">
                      {meal.items.map((item) => `${item.quantity}x ${item.name}`).join(', ')}
                    </p>
                    <p className="text-sm font-bold text-[#1A1A2E] mt-2">{formatPrice(meal.total)}</p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button onClick={() => applySavedMeal(meal)} className="btn-green !px-4 !py-2.5 !text-xs">
                      Add
                    </button>
                    <button onClick={() => removeSavedMeal(meal.id)} className="text-[11px] font-semibold text-[#FF3B30]">
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#F7F8F9] p-4 text-sm text-[#8E8E93]">
            Save a meal from the cart to create your own reorder shortcuts.
          </div>
        )}
      </div>

      {activeOrders.length > 0 && (
        <div>
          <h2 className="text-sm font-bold text-[#1A1A2E] mb-3 flex items-center gap-2">
            <span className="w-2 h-2 bg-[#FF9500] rounded-full animate-pulse" />
            Active Orders
          </h2>
          <div className="space-y-2">
            {activeOrders.map((order) => {
              const status = STATUS_MAP[order.status] || STATUS_MAP.pending_payment;

              return (
                <div key={order.id} className="card p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-xs text-[#8E8E93] font-medium">#{order.id.slice(-6)}</p>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${status.color}`}>
                          {status.label}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#1A1A2E] mt-1 truncate">
                        {order.items?.map((item) => `${item.quantity}x ${item.name}`).join(', ')}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-[#1A1A2E]">{formatPrice(order.total)}</span>
                  </div>
                  <div className="flex gap-2 mt-3">
                    <Link href={`/order?id=${order.id}`} className="btn-outline !px-4 !py-2.5 text-center flex-1">
                      {order.status === 'pending_payment' ? 'Pay now' : 'Track order'}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-3">Order History</h2>
        {ordersLoading ? (
          <div className="flex justify-center py-8">
            <div className="w-6 h-6 border-3 border-[#34C759] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : pastOrders.length > 0 ? (
          <div className="space-y-2">
            {pastOrders.map((order) => {
              const time = new Date(order.timestamp).toLocaleDateString('en-GH', {
                day: 'numeric', month: 'short', year: 'numeric',
              });

              return (
                <div key={order.id} className="card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-xs text-[#8E8E93]">#{order.id.slice(-6)}</p>
                        <span className="text-[10px] text-[#8E8E93]">{time}</span>
                      </div>
                      <p className="text-sm font-medium text-[#1A1A2E] mt-1 truncate">
                        {order.items?.map((item) => `${item.quantity}x ${item.name}`).join(', ')}
                      </p>
                      <p className="text-xs font-semibold text-[#1A1A2E] mt-1">{formatPrice(order.total)}</p>
                    </div>
                    <button
                      onClick={() => handleReorder(order)}
                      className="flex-shrink-0 px-3 py-2 bg-[#E8F9ED] text-[#34C759] rounded-xl text-xs font-semibold hover:bg-[#D0F4DB] transition-colors"
                    >
                      Reorder
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : ordersLoaded ? (
          <div className="text-center py-8 bg-white rounded-2xl">
            <p className="text-sm text-[#8E8E93]">No past orders yet</p>
            <Link href="/" className="text-sm text-[#34C759] font-semibold mt-2 inline-block">Browse menu</Link>
          </div>
        ) : null}
      </div>

      <button
        onClick={handleLogout}
        className="w-full px-4 py-3.5 text-sm font-semibold text-[#FF3B30] bg-red-50 rounded-2xl hover:bg-red-100 transition-colors"
      >
        Log out
      </button>
    </div>
  );
}
