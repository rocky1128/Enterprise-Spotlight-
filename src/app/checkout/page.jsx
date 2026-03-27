'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import LocationMapPicker from '../../components/LocationMapPicker';
import { formatPrice } from '../../lib/menu-data';
import { createOrder, confirmOrderPayment } from '../../lib/orders';
import { initiatePayment, generateReference } from '../../lib/paystack';
import { searchAddressSuggestions } from '../../lib/geocoding';
import { detectCurrentLocationAddress } from '../../lib/current-location';

const GHANA_PHONE_REGEX = /^0[235]\d{8}$/;

function DeliveryZoneCard({ zone, deliveryFee, isResolving }) {
  const statusLabel = zone.source === 'route'
    ? 'Exact route quote'
    : zone.source === 'distance'
      ? 'Distance estimate'
      : zone.source === 'zone'
        ? 'Area estimate'
        : zone.source === 'pending'
          ? 'Delivery fee pending'
          : 'Delivery estimate';
  const helperText = zone.source === 'route'
    ? (zone.eta ? `Based on driving route. ETA: ${zone.eta}` : 'Based on the driving route to your pin.')
    : zone.source === 'distance'
      ? (zone.eta ? `Using map distance. ETA: ${zone.eta}` : 'Using map distance while we confirm the route.')
      : zone.source === 'zone'
        ? 'Using your area. Pin the map for a more exact fee.'
        : 'Choose a suggestion or pin the map to calculate delivery.';

  return (
    <div className="rounded-2xl border border-brand-200/50 bg-brand-50/50 p-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="section-label text-[10px]">{statusLabel}</p>
          <h3 className="text-sm font-bold text-ink-900 mt-1">{zone.name}</h3>
          <p className="text-xs text-ink-500 mt-1">{helperText}</p>
        </div>
        <div className="text-right">
          <p className="text-2xs text-ink-500">{isResolving ? 'Checking...' : 'Fee'}</p>
          <p className="text-base font-bold text-ink-900 tabular-nums">
            {zone.source === 'pending' ? 'Pending' : formatPrice(deliveryFee)}
          </p>
        </div>
      </div>
    </div>
  );
}

function StepIndicator({ current }) {
  const steps = ['Details', 'Review & Pay'];
  return (
    <div className="flex items-center gap-2 mb-6">
      {steps.map((label, i) => {
        const stepKey = i === 0 ? 'info' : 'review';
        const isActive = current === stepKey;
        const isDone = current === 'review' && i === 0;
        return (
          <div key={label} className="flex items-center gap-2">
            {i > 0 && <div className={`w-8 h-[2px] rounded-full ${isDone || isActive ? 'bg-brand-500' : 'bg-ink-200'}`} />}
            <div className="flex items-center gap-1.5">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                isDone ? 'bg-brand-500 text-white' : isActive ? 'bg-ink-900 text-white' : 'bg-ink-100 text-ink-500'
              }`}>
                {isDone ? (
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                ) : i + 1}
              </div>
              <span className={`text-xs font-medium ${isActive || isDone ? 'text-ink-900' : 'text-ink-500'}`}>{label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function CheckoutPage() {
  const router = useRouter();
  const {
    items, subtotal, total, totalItems, customerInfo, setCustomerInfo,
    updateCustomerAddress, clearCart, deliveryFee, orderType, setOrderType,
    savedAddresses, saveAddress, removeSavedAddress, applySavedAddress,
    selectedAddressId, detectedLocation, setDetectedLocation,
    restaurantLocation, deliveryZone, isResolvingDeliveryQuote,
  } = useCart();
  const { isAuthenticated, profile, user, accessToken } = useAuth();
  const [step, setStep] = useState('info');
  const [errors, setErrors] = useState({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [packaging, setPackaging] = useState('rubber');
  const [addressDraft, setAddressDraft] = useState({ label: '' });
  const [saveAddressError, setSaveAddressError] = useState('');
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [isSearchingAddress, setIsSearchingAddress] = useState(false);
  const [addressSearchError, setAddressSearchError] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [locationStatus, setLocationStatus] = useState('');
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);

  const packagingFee = packaging === 'paper' ? 5 : 0;
  const grandTotal = total + packagingFee;
  const name = customerInfo.name || profile?.full_name || '';
  const phone = customerInfo.phone || profile?.phone || '';

  useEffect(() => {
    if (orderType !== 'delivery') {
      setAddressSuggestions([]);
      setAddressSearchError('');
      setIsSearchingAddress(false);
      return undefined;
    }

    const query = customerInfo.address.trim();
    if (query.length < 3) {
      setAddressSuggestions([]);
      setAddressSearchError('');
      setIsSearchingAddress(false);
      return undefined;
    }

    const timeoutId = window.setTimeout(async () => {
      try {
        setIsSearchingAddress(true);
        setAddressSearchError('');
        const suggestions = await searchAddressSuggestions(query);
        setAddressSuggestions(suggestions);
      } catch {
        setAddressSuggestions([]);
        setAddressSearchError('Could not load address suggestions right now.');
      } finally {
        setIsSearchingAddress(false);
      }
    }, 350);

    return () => window.clearTimeout(timeoutId);
  }, [customerInfo.address, orderType]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <div className="w-16 h-16 bg-surface-100 rounded-2xl flex items-center justify-center mb-4">
          <svg className="w-7 h-7 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-ink-900 tracking-tight">Nothing to checkout</h2>
        <p className="text-base text-ink-500 mt-1">Add items from the menu first</p>
        <Link href="/" className="btn-green mt-6">Browse menu</Link>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <div className="w-16 h-16 bg-surface-100 rounded-2xl flex items-center justify-center mb-4">
          <svg className="w-7 h-7 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-ink-900 tracking-tight">Sign in to continue</h2>
        <p className="text-base text-ink-500 mt-1">You need an account to place orders</p>
        <Link href="/auth/login" className="btn-green mt-6">Log in</Link>
        <Link href="/auth/signup" className="text-sm text-brand-600 font-semibold mt-3 hover:text-brand-700 transition-colors">
          Create account
        </Link>
      </div>
    );
  }

  const validate = () => {
    const nextErrors = {};
    if (!name.trim()) nextErrors.name = 'Required';
    if (!phone.trim()) {
      nextErrors.phone = 'Required';
    } else if (!GHANA_PHONE_REGEX.test(phone.replace(/\s/g, ''))) {
      nextErrors.phone = 'Enter a valid Ghana number (e.g. 0241234567)';
    }
    if (orderType === 'delivery' && !customerInfo.address.trim()) {
      nextErrors.address = 'Required';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleContinue = () => {
    if (validate()) setStep('review');
  };

  const handleSaveAddress = () => {
    const resolvedAddress = customerInfo.address.trim();
    if (!resolvedAddress) {
      setSaveAddressError('Choose or enter an address before saving.');
      return;
    }
    const savedAddress = saveAddress({
      label: addressDraft.label,
      address: resolvedAddress,
      latitude: customerInfo.latitude,
      longitude: customerInfo.longitude,
    });
    if (!savedAddress) {
      setSaveAddressError('Add a short label before saving this address.');
      return;
    }
    setAddressDraft({ label: '' });
    setSaveAddressError('');
  };

  const handleSuggestionSelect = (suggestion) => {
    updateCustomerAddress(suggestion.fullAddress || suggestion.label, {
      latitude: suggestion.latitude,
      longitude: suggestion.longitude,
    });
    setAddressSuggestions([]);
    setAddressSearchError('');
  };

  const handleUseCurrentLocation = async () => {
    setIsLocating(true);
    setAddressSearchError('');
    setLocationStatus('Finding your location...');
    try {
      const location = await detectCurrentLocationAddress({
        targetAccuracy: 20,
        minimumAcceptedAccuracy: 50,
        timeoutMs: 25000,
        onProgress: ({ accuracy }) => {
          setLocationStatus(accuracy <= 20 ? 'Finalizing...' : 'Improving accuracy...');
        },
      });
      setDetectedLocation(location);
      updateCustomerAddress(location.fullAddress || location.label, {
        latitude: location.latitude,
        longitude: location.longitude,
      });
      setAddressSuggestions([]);
      setLocationStatus('Location found');
    } catch (error) {
      setAddressSearchError(error.message || 'Could not detect your address.');
      setLocationStatus('');
    } finally {
      setIsLocating(false);
    }
  };

  const handlePay = async () => {
    setIsProcessing(true);
    setPaymentError('');
    try {
      const reference = generateReference();
      const normalizedPhone = phone.replace(/\s/g, '');
      const savedAddressLabel = savedAddresses.find((address) => address.id === selectedAddressId)?.label || '';

      const order = await createOrder({
        items,
        total: grandTotal,
        customerName: name.trim(),
        customerPhone: normalizedPhone,
        deliveryAddress: orderType === 'delivery' ? customerInfo.address.trim() : null,
        notes: customerInfo.notes.trim(),
        paymentReference: reference,
        packaging,
        orderType: orderType === 'pickup' ? 'in-person' : 'online',
        scheduleLabel: 'ASAP',
        zoneName: orderType === 'delivery' ? deliveryZone.name : 'Pickup',
        addressLabel: savedAddressLabel,
      }, accessToken);

      await initiatePayment({
        email: user?.email || `${normalizedPhone}@customer.komiskenkey.com`,
        amount: grandTotal,
        reference,
        phone: normalizedPhone,
        metadata: {
          orderId: order.id,
          customerName: name,
          address: customerInfo.address,
        },
        onSuccess: async (transaction) => {
          try {
            const response = await fetch(`/api/paystack/verify?reference=${transaction.reference}`);
            const data = await response.json();
            if (data.success) {
              await confirmOrderPayment(order.id, transaction.reference, data.amount, accessToken);
            }
          } catch {
            // Webhook will confirm if verification is delayed
          }
          clearCart();
          router.push(`/order?id=${order.id}&ref=${transaction.reference}`);
        },
        onCancel: () => {
          setPaymentError('Payment cancelled. Your order is saved — you can retry.');
          setIsProcessing(false);
        },
        onError: (error) => {
          setPaymentError(error?.message || 'Payment failed. Please try again.');
          setIsProcessing(false);
        },
      });
    } catch (error) {
      setPaymentError(error.message || 'Something went wrong');
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-6">
      {/* Back & title */}
      <div className="flex items-center gap-3 mb-2">
        <Link href="/cart" className="w-9 h-9 rounded-xl bg-surface-100 flex items-center justify-center hover:bg-surface-200 transition-colors ring-1 ring-ink-200/40">
          <svg className="w-4 h-4 text-ink-900" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
        </Link>
        <h1 className="text-xl font-bold text-ink-900 tracking-tight">Checkout</h1>
      </div>

      <StepIndicator current={step} />

      {step === 'info' && (
        <div className="space-y-4">
          {/* Order type */}
          <div className="card p-4">
            <h2 className="font-semibold text-ink-900 text-sm mb-3">How do you want your order?</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { key: 'delivery', label: 'Delivery', sub: 'We bring it to you', icon: '🚗' },
                { key: 'pickup', label: 'Pickup', sub: 'Come get it yourself', icon: '🏪' },
              ].map((option) => (
                <button
                  key={option.key}
                  onClick={() => setOrderType(option.key)}
                  className={`p-3.5 rounded-xl border-2 text-center transition-all ${
                    orderType === option.key
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-ink-200/60 hover:border-ink-300'
                  }`}
                >
                  <span className="text-xl block mb-1">{option.icon}</span>
                  <span className="text-sm font-semibold text-ink-900 block">{option.label}</span>
                  <span className="text-2xs text-ink-500">{option.sub}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Customer details */}
          <div className="card p-4 space-y-3.5">
            <h2 className="font-semibold text-ink-900 text-sm">
              {orderType === 'delivery' ? 'Delivery details' : 'Pickup details'}
            </h2>

            <div className="grid gap-3.5 md:grid-cols-2">
              <div>
                <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-1.5">Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(event) => setCustomerInfo((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Full name"
                  className={errors.name ? 'input-field-error' : 'input-field'}
                />
                {errors.name && <p className="text-xs text-accent-red mt-1">{errors.name}</p>}
              </div>
              <div>
                <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-1.5">Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(event) => setCustomerInfo((current) => ({ ...current, phone: event.target.value }))}
                  placeholder="024 123 4567"
                  className={errors.phone ? 'input-field-error' : 'input-field'}
                />
                {errors.phone && <p className="text-xs text-accent-red mt-1">{errors.phone}</p>}
              </div>
            </div>

            {orderType === 'delivery' && (
              <>
                <div>
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider">Delivery address</label>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleUseCurrentLocation}
                        disabled={isLocating}
                        className="rounded-xl bg-brand-500 px-3 py-1.5 text-2xs font-semibold text-white disabled:opacity-60 hover:bg-brand-600 transition-colors"
                      >
                        {isLocating ? 'Locating...' : 'Use current location'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsMapPickerOpen(true)}
                        className="text-2xs font-semibold text-ink-700 hover:text-ink-900 transition-colors"
                      >
                        Choose on map
                      </button>
                    </div>
                  </div>

                  {detectedLocation?.fullAddress && customerInfo.address === detectedLocation.fullAddress && (
                    <div className="rounded-xl border border-brand-200/50 bg-brand-50/50 px-4 py-3 mb-3">
                      <p className="text-sm font-semibold text-ink-900">Using your current location</p>
                      <p className="text-xs text-ink-500 mt-0.5 truncate">{detectedLocation.fullAddress}</p>
                    </div>
                  )}

                  <input
                    type="text"
                    value={customerInfo.address}
                    onChange={(event) => updateCustomerAddress(event.target.value)}
                    placeholder="Search for an address or enter manually"
                    className={errors.address ? 'input-field-error' : 'input-field'}
                    autoComplete="street-address"
                  />
                  {errors.address && <p className="text-xs text-accent-red mt-1">{errors.address}</p>}
                  {addressSearchError && <p className="text-xs text-accent-red mt-1">{addressSearchError}</p>}
                  {!addressSearchError && locationStatus && (
                    <p className="text-xs text-brand-600 mt-1">{locationStatus}</p>
                  )}
                  <p className="text-2xs text-ink-500 mt-2 leading-relaxed">
                    Tap a suggestion, use current location, or drop a pin for the most accurate fee.
                  </p>

                  {(isSearchingAddress || addressSuggestions.length > 0) && (
                    <div className="mt-2 rounded-xl border border-ink-200/60 bg-white overflow-hidden shadow-card">
                      {isSearchingAddress && (
                        <div className="px-4 py-3 text-xs text-ink-500">Searching nearby...</div>
                      )}
                      {!isSearchingAddress && addressSuggestions.map((suggestion) => (
                        <button
                          key={suggestion.id}
                          type="button"
                          onClick={() => handleSuggestionSelect(suggestion)}
                          className="w-full px-4 py-3 text-left hover:bg-surface-50 transition-colors border-t first:border-t-0 border-ink-100"
                        >
                          <p className="text-sm font-medium text-ink-900">{suggestion.label}</p>
                          <p className="text-xs text-ink-500 mt-0.5">{suggestion.fullAddress}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {savedAddresses.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider">Saved places</label>
                      <span className="text-2xs text-ink-500">Tap to reuse</span>
                    </div>
                    <div className="grid gap-2">
                      {savedAddresses.map((address) => (
                        <div key={address.id} className={`rounded-xl border-2 p-3 ${
                          selectedAddressId === address.id ? 'border-brand-500 bg-brand-50' : 'border-ink-200/60 bg-white'
                        }`}>
                          <div className="flex items-start justify-between gap-3">
                            <button onClick={() => applySavedAddress(address.id)} className="text-left flex-1">
                              <p className="text-sm font-semibold text-ink-900">{address.label}</p>
                              <p className="text-xs text-ink-500 mt-0.5">{address.address}</p>
                            </button>
                            <button onClick={() => removeSavedAddress(address.id)} className="text-2xs font-semibold text-accent-red hover:text-red-600 transition-colors">
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <DeliveryZoneCard
                  zone={deliveryZone}
                  deliveryFee={deliveryFee}
                  isResolving={isResolvingDeliveryQuote}
                />

                <div className="rounded-xl border border-dashed border-ink-200 bg-surface-50 p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-ink-900">Save this address</h3>
                    <p className="text-xs text-ink-500 mt-0.5">Save for faster checkout next time.</p>
                  </div>
                  {saveAddressError && (
                    <div className="alert-error text-sm">{saveAddressError}</div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={addressDraft.label}
                      onChange={(event) => setAddressDraft((current) => ({ ...current, label: event.target.value }))}
                      placeholder="Label e.g. Office"
                      className="input-field flex-1"
                    />
                    <button onClick={handleSaveAddress} className="btn-outline !px-4 !py-3">Save</button>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-2xs font-semibold text-ink-500 uppercase tracking-wider mb-1.5">Notes (optional)</label>
              <textarea
                value={customerInfo.notes}
                onChange={(event) => setCustomerInfo((current) => ({ ...current, notes: event.target.value }))}
                placeholder="Special instructions..."
                rows={2}
                className="input-field resize-none"
              />
            </div>
          </div>

          {/* Packaging */}
          <div className="card p-4">
            <h3 className="font-semibold text-ink-900 text-sm mb-3">Packaging</h3>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { key: 'rubber', label: 'Standard', sub: 'Free', icon: '📦' },
                { key: 'paper', label: 'Paper bag', sub: '+ GH₵ 5', icon: '🛍️' },
              ].map((option) => (
                <button
                  key={option.key}
                  onClick={() => setPackaging(option.key)}
                  className={`p-3.5 rounded-xl border-2 text-center transition-all ${
                    packaging === option.key
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-ink-200/60 hover:border-ink-300'
                  }`}
                >
                  <span className="text-lg block mb-0.5">{option.icon}</span>
                  <span className="text-sm font-semibold text-ink-900 block">{option.label}</span>
                  <span className="text-2xs text-ink-500">{option.sub}</span>
                </button>
              ))}
            </div>
          </div>

          <button onClick={handleContinue} className="btn-green w-full">
            Continue to review
          </button>
        </div>
      )}

      {step === 'review' && (
        <div className="space-y-4">
          {paymentError && (
            <div className="alert-error">{paymentError}</div>
          )}

          {/* Summary */}
          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-ink-900 text-sm">
                {orderType === 'delivery' ? 'Delivery summary' : 'Pickup summary'}
              </h3>
              <button onClick={() => setStep('info')} className="text-xs text-brand-600 font-semibold hover:text-brand-700 transition-colors">
                Edit
              </button>
            </div>
            <div className="text-base text-ink-500 space-y-1">
              <p className="font-medium text-ink-900">{name}</p>
              <p>{phone}</p>
              {orderType === 'delivery' && <p>{customerInfo.address}</p>}
              <p>Prepare ASAP</p>
            </div>
          </div>

          {/* Items */}
          <div className="card p-4">
            <h3 className="font-semibold text-ink-900 text-sm mb-3">Items ({totalItems})</h3>
            <div className="space-y-2">
              {items.map((item) => (
                <div key={item.name} className="flex justify-between text-base">
                  <span className="text-ink-500">{item.quantity}x {item.name}</span>
                  <span className="font-medium text-ink-900 tabular-nums">{formatPrice(item.price * item.quantity)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Totals */}
          <div className="card p-4">
            <div className="space-y-2">
              <div className="flex justify-between text-base">
                <span className="text-ink-500">Subtotal</span>
                <span className="text-ink-900 tabular-nums">{formatPrice(subtotal)}</span>
              </div>
              {orderType === 'delivery' && (
                <div className="flex justify-between text-base">
                  <span className="text-ink-500">Delivery ({deliveryZone.name})</span>
                  <span className="text-ink-900 tabular-nums">{formatPrice(deliveryFee)}</span>
                </div>
              )}
              {packagingFee > 0 && (
                <div className="flex justify-between text-base">
                  <span className="text-ink-500">Paper bag</span>
                  <span className="text-ink-900 tabular-nums">{formatPrice(packagingFee)}</span>
                </div>
              )}
              <div className="divider" />
              <div className="flex justify-between pt-0.5">
                <span className="font-bold text-ink-900 text-lg">Total</span>
                <span className="font-bold text-ink-900 text-lg tabular-nums">{formatPrice(grandTotal)}</span>
              </div>
            </div>
          </div>

          <button
            onClick={handlePay}
            disabled={isProcessing}
            className="btn-green w-full flex items-center justify-center gap-2"
          >
            {isProcessing ? (
              <>
                <div className="w-4 h-4 spinner border-2 border-white/30 border-t-white" />
                Processing...
              </>
            ) : (
              `Pay ${formatPrice(grandTotal)}`
            )}
          </button>

          <p className="text-center text-2xs text-ink-500 flex items-center justify-center gap-1.5">
            <svg className="w-3.5 h-3.5 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
            </svg>
            Secured by Paystack. MoMo, Visa & Mastercard accepted.
          </p>
        </div>
      )}

      {isMapPickerOpen && (
        <LocationMapPicker
          initialLocation={{
            fullAddress: customerInfo.address,
            latitude: customerInfo.latitude,
            longitude: customerInfo.longitude,
          }}
          restaurantLocation={restaurantLocation}
          onClose={() => setIsMapPickerOpen(false)}
          onConfirm={(location) => {
            updateCustomerAddress(location.fullAddress || location.label, {
              latitude: location.latitude,
              longitude: location.longitude,
            });
            setAddressSuggestions([]);
            setAddressSearchError('');
            setIsMapPickerOpen(false);
          }}
        />
      )}
    </div>
  );
}
