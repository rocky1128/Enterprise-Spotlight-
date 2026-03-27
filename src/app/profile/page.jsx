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
  pending_payment: { label: 'Pending payment', color: 'badge-neutral' },
  paid: { label: 'Preparing', color: 'badge-warning' },
  ready: { label: 'Ready', color: 'badge-success' },
  picked_up: { label: 'Picked up', color: 'badge-success' },
  delivered: { label: 'Delivered', color: 'badge-success' },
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
        <div className="w-8 h-8 spinner" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <div className="w-16 h-16 bg-surface-100 rounded-2xl flex items-center justify-center mb-4">
          <svg className="w-7 h-7 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-ink-900 tracking-tight">Sign in to your account</h2>
        <p className="text-base text-ink-500 mt-1.5">Track orders and save your details</p>
        <Link href="/auth/login" className="btn-green mt-6">Log in</Link>
        <Link href="/auth/signup" className="text-sm text-brand-600 font-semibold mt-3 hover:text-brand-700 transition-colors">
          Create account
        </Link>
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
      setFormError('Enter a valid Ghana phone number, e.g. 0241234567.');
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
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Profile header */}
      <div className="flex items-start gap-4">
        <div className="w-14 h-14 bg-gradient-to-br from-brand-400 to-brand-600 rounded-2xl flex items-center justify-center shadow-btn-green">
          <span className="text-white text-xl font-bold">
            {(profile?.full_name || 'U')[0].toUpperCase()}
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-ink-900 tracking-tight">{profile?.full_name || 'User'}</h1>
          <p className="text-base text-ink-500 truncate">{user?.email}</p>
          {profile?.phone && <p className="text-xs text-ink-400 mt-0.5">{profile.phone}</p>}
        </div>
        <button
          onClick={() => {
            setIsEditing((current) => !current);
            setFormError('');
          }}
          className={`text-xs font-semibold px-3 py-2 rounded-xl transition-colors ${
            isEditing
              ? 'text-ink-700 bg-surface-100 hover:bg-surface-200'
              : 'text-brand-600 bg-brand-50 hover:bg-brand-100'
          }`}
        >
          {isEditing ? 'Close' : 'Edit profile'}
        </button>
      </div>

      {/* Edit profile form */}
      {isEditing && (
        <div className="card p-4 space-y-3.5 animate-fade-in">
          <div>
            <h2 className="text-sm font-bold text-ink-900">Saved details</h2>
            <p className="text-xs text-ink-500 mt-0.5">These prefill checkout automatically.</p>
          </div>

          {formError && (
            <div className="alert-error">{formError}</div>
          )}

          <div>
            <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-1.5">Full Name</label>
            <input
              type="text"
              value={form.fullName}
              onChange={(event) => setForm((current) => ({ ...current, fullName: event.target.value }))}
              className="input-field"
              placeholder="Kwame Asante"
            />
          </div>

          <div>
            <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-1.5">Phone Number</label>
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
                setForm({ fullName: profile?.full_name || '', phone: profile?.phone || '' });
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

      {/* Saved places */}
      <div className="card p-4">
        <div className="flex items-center justify-between gap-4 mb-3.5">
          <div>
            <h2 className="text-sm font-bold text-ink-900">Saved places</h2>
            <p className="text-xs text-ink-500 mt-0.5">Your delivery addresses for one-tap checkout.</p>
          </div>
          <Link href="/checkout" className="text-xs font-semibold text-brand-600 hover:text-brand-700 transition-colors">
            Add new
          </Link>
        </div>

        {savedAddresses.length > 0 ? (
          <div className="space-y-2">
            {savedAddresses.map((address) => {
              const zone = getZoneById(address.zoneId);

              return (
                <div key={address.id} className="rounded-xl border border-ink-200/60 p-3.5 bg-surface-50">
                  <div className="flex items-start justify-between gap-3">
                    <button onClick={() => applySavedAddress(address.id)} className="text-left flex-1">
                      <p className="text-sm font-semibold text-ink-900">{address.label}</p>
                      <p className="text-xs text-ink-500 mt-0.5">{address.address}</p>
                      <p className="text-2xs text-brand-600 mt-1.5 font-medium">{zone.name} · {zone.eta}</p>
                    </button>
                    <button
                      onClick={() => removeSavedAddress(address.id)}
                      className="text-2xs font-semibold text-accent-red hover:text-red-600 transition-colors"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl bg-surface-50 p-4 text-sm text-ink-500 border border-ink-200/40">
            Save an address during checkout and it will appear here.
          </div>
        )}
      </div>

      {/* Saved meals */}
      <div className="card p-4">
        <div className="flex items-center justify-between gap-4 mb-3.5">
          <div>
            <h2 className="text-sm font-bold text-ink-900">Saved meals</h2>
            <p className="text-xs text-ink-500 mt-0.5">Your go-to combos, ready to reorder.</p>
          </div>
          <Link href="/cart" className="text-xs font-semibold text-brand-600 hover:text-brand-700 transition-colors">
            Save from cart
          </Link>
        </div>

        {savedMeals.length > 0 ? (
          <div className="space-y-2">
            {savedMeals.map((meal) => (
              <div key={meal.id} className="rounded-xl border border-ink-200/60 p-3.5 bg-surface-50">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-ink-900">{meal.name}</p>
                    <p className="text-xs text-ink-500 mt-0.5 line-clamp-2">
                      {meal.items.map((item) => `${item.quantity}x ${item.name}`).join(', ')}
                    </p>
                    <p className="text-base font-bold text-ink-900 mt-2 tabular-nums">{formatPrice(meal.total)}</p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button onClick={() => applySavedMeal(meal)} className="btn-green !px-4 !py-2 !text-xs !rounded-xl">
                      Add
                    </button>
                    <button
                      onClick={() => removeSavedMeal(meal.id)}
                      className="text-2xs font-semibold text-accent-red hover:text-red-600 transition-colors"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl bg-surface-50 p-4 text-sm text-ink-500 border border-ink-200/40">
            Save a meal from the cart to create reorder shortcuts.
          </div>
        )}
      </div>

      {/* Active orders */}
      {activeOrders.length > 0 && (
        <div>
          <h2 className="text-sm font-bold text-ink-900 mb-3 flex items-center gap-2">
            <span className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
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
                        <p className="text-2xs text-ink-500 font-medium tabular-nums">#{order.id.slice(-6)}</p>
                        <span className={status.color}>{status.label}</span>
                      </div>
                      <p className="text-base font-medium text-ink-900 mt-1 truncate">
                        {order.items?.map((item) => `${item.quantity}x ${item.name}`).join(', ')}
                      </p>
                    </div>
                    <span className="text-base font-bold text-ink-900 tabular-nums">{formatPrice(order.total)}</span>
                  </div>
                  <div className="mt-3">
                    <Link href={`/order?id=${order.id}`} className="btn-outline w-full !py-2.5 text-center block !text-xs">
                      {order.status === 'pending_payment' ? 'Pay now' : 'Track order'}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Order history */}
      <div>
        <h2 className="text-sm font-bold text-ink-900 mb-3">Order History</h2>
        {ordersLoading ? (
          <div className="flex justify-center py-8">
            <div className="w-6 h-6 spinner border-[3px]" />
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
                        <p className="text-2xs text-ink-400 tabular-nums">#{order.id.slice(-6)}</p>
                        <span className="text-2xs text-ink-400">{time}</span>
                      </div>
                      <p className="text-base font-medium text-ink-900 mt-1 truncate">
                        {order.items?.map((item) => `${item.quantity}x ${item.name}`).join(', ')}
                      </p>
                      <p className="text-sm font-bold text-ink-900 mt-1 tabular-nums">{formatPrice(order.total)}</p>
                    </div>
                    <button
                      onClick={() => handleReorder(order)}
                      className="flex-shrink-0 px-3.5 py-2 bg-brand-50 text-brand-600 rounded-xl text-xs font-semibold hover:bg-brand-100 transition-colors"
                    >
                      Reorder
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : ordersLoaded ? (
          <div className="text-center py-10 bg-white rounded-2xl shadow-card">
            <p className="text-base text-ink-500">No past orders yet</p>
            <Link href="/" className="text-sm text-brand-600 font-semibold mt-2 inline-block hover:text-brand-700 transition-colors">
              Browse menu
            </Link>
          </div>
        ) : null}
      </div>

      {/* Logout */}
      <button
        onClick={handleLogout}
        className="w-full px-4 py-3.5 text-base font-semibold text-accent-red bg-accent-red-light rounded-2xl hover:bg-red-100 transition-colors"
      >
        Log out
      </button>
    </div>
  );
}
