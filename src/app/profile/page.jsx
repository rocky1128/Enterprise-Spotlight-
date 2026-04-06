'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import LocationMapPicker from '../../components/LocationMapPicker';
import { getMyOrders } from '../../lib/orders';
import { formatPrice } from '../../lib/menu-data';
import { getZoneById } from '../../lib/delivery';
import { getCustomerOrderProgress, isCustomerOrderComplete } from '../../lib/order-status';
import { formatGhanaPhoneForDisplay, isValidGhanaPhone, normalizeGhanaPhone } from '../../lib/ghana-phone';
import { useRoutePrefetch } from '../../hooks/useRoutePrefetch';

function formatOrderItemSummary(items) {
  if (Array.isArray(items) && items.length > 0) {
    return items.map((item) => `${item.quantity}x ${item.name}`).join(', ');
  }

  if (typeof items === 'string' && items.trim()) {
    try {
      const parsed = JSON.parse(items);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item) => `${item.quantity}x ${item.name}`).join(', ');
      }
    } catch {
      return items;
    }
  }

  return 'Order details unavailable';
}

function formatOrderShortId(orderId) {
  return String(orderId || '').slice(-6) || '------';
}

export default function ProfilePage() {
  const router = useRouter();
  const { user, profile, isAuthenticated, signOut, loading, updateProfile, accessToken } = useAuth();
  const {
    addItem,
    setCustomerInfo,
    savedAddresses,
    saveAddress,
    removeSavedAddress,
    applySavedAddress,
    restaurantLocation,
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
  const [loyaltyBalance, setLoyaltyBalance] = useState(null);
  const [referralCode, setReferralCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [isAddingAddress, setIsAddingAddress] = useState(false);
  const [addLabel, setAddLabel] = useState('Home');
  const [addAddressText, setAddAddressText] = useState('');
  const [addAddressLocation, setAddAddressLocation] = useState(null);
  const [isAddressMapOpen, setIsAddressMapOpen] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [addAddressError, setAddAddressError] = useState('');

  useRoutePrefetch(['/menu', '/cart', '/checkout', '/track', '/order']);

  useEffect(() => {
    setForm({
      fullName: profile?.full_name || '',
      phone: formatGhanaPhoneForDisplay(profile?.phone || ''),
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

  useEffect(() => {
    if (!accessToken) return;

    fetch('/api/loyalty', { headers: { Authorization: `Bearer ${accessToken}` } })
      .then((res) => res.json())
      .then((data) => setLoyaltyBalance(data.balance ?? 0))
      .catch(() => {});

    fetch('/api/referral', { headers: { Authorization: `Bearer ${accessToken}` } })
      .then((res) => res.json())
      .then((data) => setReferralCode(data.code || ''))
      .catch(() => {});
  }, [accessToken]);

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
    const normalizedPhone = normalizeGhanaPhone(form.phone);
    const trimmedName = form.fullName.trim();

    if (!trimmedName) {
      setFormError('Full name is required.');
      return;
    }

    if (!isValidGhanaPhone(form.phone)) {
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
        phone: formatGhanaPhoneForDisplay(normalizedPhone),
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

  const activeOrders = orders.filter((order) => !isCustomerOrderComplete(order));
  const pastOrders = orders.filter((order) => isCustomerOrderComplete(order));

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex items-start gap-4">
        <div className="w-14 h-14 bg-gradient-to-br from-brand-400 to-brand-600 rounded-2xl flex items-center justify-center shadow-btn-green">
          <span className="text-white text-xl font-bold">
            {(profile?.full_name || 'U')[0].toUpperCase()}
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-ink-900 tracking-tight">{profile?.full_name || 'User'}</h1>
          <p className="text-base text-ink-500 truncate">{user?.email || profile?.phone || 'Komis customer'}</p>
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

      {/* Loyalty Points & Referral Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-ink-200/70 bg-white p-4 shadow-card">
          <div className="flex items-center gap-2 mb-1">
            <svg className="h-4 w-4 text-brand-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
            </svg>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Points</p>
          </div>
          <p className="text-2xl font-bold text-ink-900">{loyaltyBalance ?? '—'}</p>
          <p className="mt-1 text-xs text-ink-500">
            {loyaltyBalance !== null && loyaltyBalance >= 100
              ? `Worth GHS ${Math.floor(loyaltyBalance / 100) * 10} off`
              : 'Earn 1 point per order placed'}
          </p>
        </div>

        <div className="rounded-2xl border border-ink-200/70 bg-white p-4 shadow-card">
          <div className="flex items-center gap-2 mb-1">
            <svg className="h-4 w-4 text-brand-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />
            </svg>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Referral</p>
          </div>
          {referralCode ? (
            <>
              <p className="text-lg font-bold tracking-widest text-ink-900">{referralCode}</p>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(referralCode);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 2000);
                }}
                className="mt-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                {copiedCode ? 'Copied!' : 'Copy code'}
              </button>
            </>
          ) : (
            <p className="text-xs text-ink-500 mt-1">Share your code for GHS 10 off each friend&apos;s first order</p>
          )}
        </div>
      </div>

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
              placeholder="0241234567 or +233241234567"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button onClick={handleSaveProfile} disabled={isSaving} className="btn-green flex-1">
              {isSaving ? 'Saving...' : 'Save changes'}
            </button>
            <button
              onClick={() => {
                setForm({ fullName: profile?.full_name || '', phone: formatGhanaPhoneForDisplay(profile?.phone || '') });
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

      {activeOrders.length > 0 && (
        <div>
          <h2 className="text-sm font-bold text-ink-900 mb-3 flex items-center gap-2">
            <span className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
            Active Orders
          </h2>
          <div className="space-y-2">
            {activeOrders.map((order) => {
              const status = getCustomerOrderProgress(order);

              return (
                <div key={order.id} className="card p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-2xs text-ink-500 font-medium tabular-nums">#{formatOrderShortId(order.id)}</p>
                        <span className={status.color}>{status.label}</span>
                      </div>
                      <p className="text-base font-medium text-ink-900 mt-1 truncate">
                        {formatOrderItemSummary(order.items)}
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
                        <p className="text-2xs text-ink-400 tabular-nums">#{formatOrderShortId(order.id)}</p>
                        <span className="text-2xs text-ink-400">{time}</span>
                      </div>
                      <p className="text-base font-medium text-ink-900 mt-1 truncate">
                        {formatOrderItemSummary(order.items)}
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
            <Link href="/menu" className="text-sm text-brand-600 font-semibold mt-2 inline-block hover:text-brand-700 transition-colors">
              Browse menu
            </Link>
          </div>
        ) : null}
      </div>

      <div className="card p-4">
        <div className="flex items-center justify-between gap-4 mb-3.5">
          <div>
            <h2 className="text-sm font-bold text-ink-900">Saved places</h2>
            <p className="text-xs text-ink-500 mt-0.5">Your delivery addresses for one-tap checkout.</p>
          </div>
          {!isAddingAddress && savedAddresses.length < 3 && (
            <button
              type="button"
              onClick={() => {
                setAddLabel('Home');
                setAddAddressText('');
                setAddAddressLocation(null);
                setAddAddressError('');
                setIsAddingAddress(true);
              }}
              className="text-xs font-semibold text-brand-600 hover:text-brand-700 transition-colors"
            >
              Add new
            </button>
          )}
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
                      <p className="text-2xs text-brand-600 mt-1.5 font-medium">{zone.name} - {zone.eta}</p>
                    </button>
                    <button
                      onClick={() => removeSavedAddress(address.id)}
                      className="text-2xs font-semibold text-brand-600 hover:text-brand-700 transition-colors"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          !isAddingAddress && (
            <div className="rounded-xl bg-surface-50 p-4 text-sm text-ink-500 border border-ink-200/40">
              No saved addresses yet. Tap &ldquo;Add new&rdquo; to add one.
            </div>
          )
        )}

        {isAddingAddress && (
          <div className="mt-3 space-y-3 animate-fade-in">
            <div>
              <p className="text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-2">Label</p>
              <div className="flex gap-2">
                {['Home', 'Work', 'Other'].map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setAddLabel(option)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                      addLabel === option
                        ? 'bg-brand-600 text-white'
                        : 'bg-surface-100 text-ink-700 hover:bg-surface-200'
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-1.5">Address</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={addAddressText}
                  onChange={(e) => {
                    setAddAddressText(e.target.value);
                    if (addAddressLocation) setAddAddressLocation(null);
                  }}
                  placeholder="e.g. 14 Liberation Road, Accra"
                  className="input-field flex-1"
                />
                <button
                  type="button"
                  onClick={() => setIsAddressMapOpen(true)}
                  title="Pin on map"
                  className="flex-shrink-0 px-3 py-2 rounded-xl bg-surface-100 hover:bg-surface-200 text-ink-600 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                  </svg>
                </button>
              </div>
              {addAddressLocation && (
                <p className="text-2xs text-brand-600 mt-1 font-medium">Pinned on map</p>
              )}
            </div>

            {addAddressError && (
              <div className="alert-error">{addAddressError}</div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={isSavingAddress}
                onClick={async () => {
                  const text = addAddressText.trim();
                  if (!text) {
                    setAddAddressError('Please enter an address.');
                    return;
                  }
                  setIsSavingAddress(true);
                  setAddAddressError('');
                  try {
                    await saveAddress({
                      label: addLabel,
                      address: addAddressLocation?.fullAddress || text,
                      latitude: addAddressLocation?.latitude || '',
                      longitude: addAddressLocation?.longitude || '',
                    });
                    setIsAddingAddress(false);
                    showToast('Address saved', 'success');
                  } catch (err) {
                    setAddAddressError(err.message || 'Could not save address.');
                  } finally {
                    setIsSavingAddress(false);
                  }
                }}
                className="btn-green flex-1"
              >
                {isSavingAddress ? 'Saving...' : 'Save address'}
              </button>
              <button
                type="button"
                onClick={() => setIsAddingAddress(false)}
                className="btn-outline flex-1"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {isAddressMapOpen && (
        <LocationMapPicker
          initialLocation={{
            fullAddress: addAddressText,
            latitude: addAddressLocation?.latitude,
            longitude: addAddressLocation?.longitude,
          }}
          restaurantLocation={restaurantLocation}
          onClose={() => setIsAddressMapOpen(false)}
          onConfirm={(location) => {
            setAddAddressText(location.fullAddress || location.label || addAddressText);
            setAddAddressLocation(location);
            setIsAddressMapOpen(false);
          }}
        />
      )}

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
                      className="text-2xs font-semibold text-brand-600 hover:text-brand-700 transition-colors"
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

      <button
        onClick={handleLogout}
        className="w-full rounded-2xl border border-ink-200 bg-white px-4 py-3.5 text-base font-semibold text-ink-700 transition-colors hover:bg-surface-50"
      >
        Log out
      </button>
    </div>
  );
}
