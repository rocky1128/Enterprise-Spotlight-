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
import { getAvailableScheduleSlots, formatScheduleLabel } from '../../lib/scheduling';
import { reverseGeocodeLocation, searchAddressSuggestions } from '../../lib/geocoding';

const GHANA_PHONE_REGEX = /^0[235]\d{8}$/;

function DeliveryZoneCard({ zone, deliveryFee }) {
  return (
    <div className="rounded-2xl border border-[#E7ECEA] bg-[#F7FAF8] p-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#34C759] uppercase tracking-[0.18em]">
            {zone.source === 'distance' ? 'Distance-based delivery' : 'Delivery estimate'}
          </p>
          <h3 className="text-sm font-bold text-[#1A1A2E] mt-1">{zone.name}</h3>
          <p className="text-xs text-[#8E8E93] mt-1">
            {zone.eta ? `Estimated travel window: ${zone.eta}` : 'Pickup selected'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-[#8E8E93]">Current fee</p>
          <p className="text-sm font-bold text-[#1A1A2E]">{formatPrice(deliveryFee)}</p>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  const router = useRouter();
  const {
    items,
    subtotal,
    total,
    totalItems,
    customerInfo,
    setCustomerInfo,
    updateCustomerAddress,
    clearCart,
    deliveryFee,
    orderType,
    setOrderType,
    savedAddresses,
    saveAddress,
    removeSavedAddress,
    applySavedAddress,
    selectedAddressId,
    detectedLocation,
    setDetectedLocation,
    restaurantLocation,
    deliveryZone,
    schedule,
    setSchedule,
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
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);

  const packagingFee = packaging === 'paper' ? 5 : 0;
  const grandTotal = total + packagingFee;
  const name = customerInfo.name || profile?.full_name || '';
  const phone = customerInfo.phone || profile?.phone || '';
  const scheduleSlots = useMemo(() => getAvailableScheduleSlots(), []);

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
        setAddressSearchError('We could not load address suggestions right now.');
      } finally {
        setIsSearchingAddress(false);
      }
    }, 350);

    return () => window.clearTimeout(timeoutId);
  }, [customerInfo.address, orderType]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <div className="w-16 h-16 bg-[#F5F5F5] rounded-full flex items-center justify-center mb-4">
          <svg className="w-8 h-8 text-[#8E8E93]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121 0 2.002-.881 1.745-1.97l-1.651-6.983A1.125 1.125 0 0016.966 4.5H7.313" />
          </svg>
        </div>
        <h2 className="text-lg font-bold text-[#1A1A2E]">Nothing to checkout</h2>
        <Link href="/" className="btn-green mt-5">Browse menu</Link>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <div className="w-16 h-16 bg-[#F5F5F5] rounded-full flex items-center justify-center mb-4">
          <svg className="w-8 h-8 text-[#8E8E93]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
          </svg>
        </div>
        <h2 className="text-lg font-bold text-[#1A1A2E]">Sign in to continue</h2>
        <p className="text-sm text-[#8E8E93] mt-1">You need an account to place orders</p>
        <Link href="/auth/login" className="btn-green mt-5">Log in</Link>
        <Link href="/auth/signup" className="text-sm text-[#34C759] font-semibold mt-3">Create account</Link>
      </div>
    );
  }

  const validate = () => {
    const nextErrors = {};

    if (!name.trim()) nextErrors.name = 'Required';
    if (!phone.trim()) {
      nextErrors.phone = 'Required';
    } else if (!GHANA_PHONE_REGEX.test(phone.replace(/\s/g, ''))) {
      nextErrors.phone = 'Invalid Ghana number';
    }

    if (orderType === 'delivery' && !customerInfo.address.trim()) {
      nextErrors.address = 'Required';
    }

    if (schedule.type === 'scheduled' && !schedule.slot) {
      nextErrors.schedule = 'Pick a time slot';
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
      setSaveAddressError('Choose or enter an address before saving it.');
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
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setAddressSearchError('Location is not available on this device.');
      return;
    }

    setIsLocating(true);
    setAddressSearchError('');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const location = await reverseGeocodeLocation(position.coords.latitude, position.coords.longitude);
          setDetectedLocation(location);
          updateCustomerAddress(location.fullAddress || location.label, {
            latitude: location.latitude,
            longitude: location.longitude,
          });
          setAddressSuggestions([]);
        } catch (error) {
          setAddressSearchError(error.message || 'We could not detect your address.');
        } finally {
          setIsLocating(false);
        }
      },
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? 'Please allow location access to use your current position.'
          : 'We could not read your current location.';

        setAddressSearchError(message);
        setIsLocating(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000,
      },
    );
  };

  const handlePay = async () => {
    setIsProcessing(true);
    setPaymentError('');

    try {
      const reference = generateReference();
      const normalizedPhone = phone.replace(/\s/g, '');
      const scheduleLabel = schedule.type === 'scheduled' && schedule.slot ? formatScheduleLabel(schedule.slot) : 'ASAP';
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
        scheduleLabel,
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
            // The webhook will confirm payment if verification is delayed.
          }

          clearCart();
          router.push(`/order?id=${order.id}&ref=${transaction.reference}`);
        },
        onCancel: () => {
          setPaymentError('Payment cancelled. Your order is saved - you can retry.');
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
    <div className="max-w-lg mx-auto px-4 py-6">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/cart" className="w-8 h-8 rounded-full bg-[#F5F5F5] flex items-center justify-center hover:bg-[#EEEEEE] transition-colors">
          <svg className="w-4 h-4 text-[#1A1A2E]" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
        </Link>
        <h1 className="text-lg font-bold text-[#1A1A2E]">Checkout</h1>
      </div>

      {step === 'info' && (
        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="font-semibold text-[#1A1A2E] text-sm mb-3">How do you want your order?</h2>
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'delivery', label: 'Delivery', sub: 'We bring it to you' },
                { key: 'pickup', label: 'Pickup', sub: 'Come get it yourself' },
              ].map((option) => (
                <button
                  key={option.key}
                  onClick={() => setOrderType(option.key)}
                  className={`p-3 rounded-xl border-2 text-center transition-all ${
                    orderType === option.key
                      ? 'border-[#34C759] bg-[#E8F9ED]'
                      : 'border-[#EEEEEE] hover:border-[#D5D5D5]'
                  }`}
                >
                  <span className="text-sm font-medium text-[#1A1A2E] block">{option.label}</span>
                  <span className="text-[11px] text-[#8E8E93]">{option.sub}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="card p-4 space-y-4">
            <div>
              <h2 className="font-semibold text-[#1A1A2E] text-sm">When should we prepare it?</h2>
              <p className="text-xs text-[#8E8E93] mt-1">Use ASAP for the fastest turnaround, or choose a pickup window.</p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'asap', label: 'As soon as possible', sub: 'Fastest prep flow' },
                { key: 'scheduled', label: 'Schedule for later', sub: 'Plan your pickup or delivery' },
              ].map((option) => (
                <button
                  key={option.key}
                  onClick={() => setSchedule((current) => ({ ...current, type: option.key, slot: option.key === 'asap' ? '' : current.slot }))}
                  className={`p-3 rounded-xl border-2 text-left transition-all ${
                    schedule.type === option.key
                      ? 'border-[#34C759] bg-[#E8F9ED]'
                      : 'border-[#EEEEEE] hover:border-[#D5D5D5]'
                  }`}
                >
                  <span className="text-sm font-medium text-[#1A1A2E] block">{option.label}</span>
                  <span className="text-[11px] text-[#8E8E93]">{option.sub}</span>
                </button>
              ))}
            </div>

            {schedule.type === 'scheduled' && (
              <div>
                <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-1.5">Time slot</label>
                <select
                  value={schedule.slot}
                  onChange={(event) => setSchedule((current) => ({ ...current, slot: event.target.value }))}
                  className={errors.schedule ? 'input-field-error' : 'input-field'}
                >
                  <option value="">Select a time</option>
                  {scheduleSlots.map((slot) => (
                    <option key={slot.value} value={slot.value}>{slot.label}</option>
                  ))}
                </select>
                {errors.schedule && <p className="text-xs text-[#FF3B30] mt-1">{errors.schedule}</p>}
              </div>
            )}
          </div>

          <div className="card p-4 space-y-3">
            <h2 className="font-semibold text-[#1A1A2E] text-sm">{orderType === 'delivery' ? 'Delivery details' : 'Pickup details'}</h2>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
              <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-1">Name</label>
              <input
                type="text"
                value={name}
                onChange={(event) => setCustomerInfo((current) => ({ ...current, name: event.target.value }))}
                placeholder="Full name"
                className={errors.name ? 'input-field-error' : 'input-field'}
              />
              {errors.name && <p className="text-xs text-[#FF3B30] mt-1">{errors.name}</p>}
              </div>

              <div>
              <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-1">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(event) => setCustomerInfo((current) => ({ ...current, phone: event.target.value }))}
                placeholder="024 123 4567"
                className={errors.phone ? 'input-field-error' : 'input-field'}
              />
              {errors.phone && <p className="text-xs text-[#FF3B30] mt-1">{errors.phone}</p>}
              </div>
            </div>

            {orderType === 'delivery' && (
              <>
                <div>
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide">Delivery address</label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleUseCurrentLocation}
                        disabled={isLocating}
                        className="rounded-xl bg-[#34C759] px-3.5 py-2 text-[11px] font-semibold text-white disabled:opacity-60"
                      >
                        {isLocating ? 'Locating...' : 'Use current location'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsMapPickerOpen(true)}
                        className="text-[11px] font-semibold text-[#1A1A2E]"
                      >
                        Choose on map
                      </button>
                    </div>
                  </div>

                  {detectedLocation?.fullAddress && customerInfo.address === detectedLocation.fullAddress && (
                    <div className="rounded-2xl border border-[#DCE6E0] bg-[#F7FAF8] px-4 py-3 mb-3">
                      <p className="text-sm font-semibold text-[#1A1A2E]">Using your current location</p>
                      <p className="text-xs text-[#8E8E93] mt-1 truncate">{detectedLocation.fullAddress}</p>
                    </div>
                  )}

                  <input
                    type="text"
                    value={customerInfo.address}
                    onChange={(event) => updateCustomerAddress(event.target.value)}
                    placeholder="Search for an address or enter it manually"
                    className={errors.address ? 'input-field-error' : 'input-field'}
                    autoComplete="street-address"
                  />
                  {errors.address && <p className="text-xs text-[#FF3B30] mt-1">{errors.address}</p>}
                  {addressSearchError && <p className="text-xs text-[#FF3B30] mt-1">{addressSearchError}</p>}

                  {(isSearchingAddress || addressSuggestions.length > 0) && (
                    <div className="mt-2 rounded-2xl border border-[#E7ECEA] bg-white overflow-hidden">
                      {isSearchingAddress && (
                        <div className="px-4 py-3 text-xs text-[#8E8E93]">Searching nearby matches...</div>
                      )}

                      {!isSearchingAddress && addressSuggestions.map((suggestion) => (
                        <button
                          key={suggestion.id}
                          type="button"
                          onClick={() => handleSuggestionSelect(suggestion)}
                          className="w-full px-4 py-3 text-left hover:bg-[#F7FAF8] transition-colors border-t first:border-t-0 border-[#F3F4F6]"
                        >
                          <p className="text-sm font-medium text-[#1A1A2E]">{suggestion.label}</p>
                          <p className="text-xs text-[#8E8E93] mt-1">{suggestion.fullAddress}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {savedAddresses.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide">Saved places</label>
                      <span className="text-[11px] text-[#8E8E93]">Tap to reuse</span>
                    </div>
                    <div className="grid gap-2">
                      {savedAddresses.map((address) => (
                        <div key={address.id} className={`rounded-2xl border p-3 ${
                          selectedAddressId === address.id ? 'border-[#34C759] bg-[#E8F9ED]' : 'border-[#EEEEEE] bg-white'
                        }`}>
                          <div className="flex items-start justify-between gap-3">
                            <button onClick={() => applySavedAddress(address.id)} className="text-left flex-1">
                              <p className="text-sm font-semibold text-[#1A1A2E]">{address.label}</p>
                              <p className="text-xs text-[#8E8E93] mt-1">{address.address}</p>
                            </button>
                            <button onClick={() => removeSavedAddress(address.id)} className="text-[11px] font-semibold text-[#FF3B30]">
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <DeliveryZoneCard zone={deliveryZone} deliveryFee={deliveryFee} />

                <div className="rounded-2xl border border-dashed border-[#DCE6E0] bg-[#FBFCFB] p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#1A1A2E]">Save this address</h3>
                    <p className="text-xs text-[#8E8E93] mt-1">Save the selected address for faster checkout next time.</p>
                  </div>

                  {saveAddressError && (
                    <div className="px-4 py-3 bg-red-50 border border-red-100 rounded-xl text-sm text-[#FF3B30] font-medium">
                      {saveAddressError}
                    </div>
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
              <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-1">Notes (optional)</label>
              <textarea
                value={customerInfo.notes}
                onChange={(event) => setCustomerInfo((current) => ({ ...current, notes: event.target.value }))}
                placeholder="Special instructions..."
                rows={2}
                className="input-field resize-none"
              />
            </div>
          </div>

          <div className="card p-4">
            <h3 className="font-semibold text-[#1A1A2E] text-sm mb-3">Packaging</h3>
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'rubber', label: 'Standard', sub: 'Free' },
                { key: 'paper', label: 'Paper bag', sub: '+ GH₵ 5' },
              ].map((option) => (
                <button
                  key={option.key}
                  onClick={() => setPackaging(option.key)}
                  className={`p-3 rounded-xl border-2 text-center transition-all ${
                    packaging === option.key
                      ? 'border-[#34C759] bg-[#E8F9ED]'
                      : 'border-[#EEEEEE] hover:border-[#D5D5D5]'
                  }`}
                >
                  <span className="text-sm font-medium text-[#1A1A2E] block">{option.label}</span>
                  <span className="text-xs text-[#8E8E93]">{option.sub}</span>
                </button>
              ))}
            </div>
          </div>

          <button onClick={handleContinue} className="btn-green w-full">Continue</button>
        </div>
      )}

      {step === 'review' && (
        <div className="space-y-4">
          {paymentError && (
            <div className="px-4 py-3 bg-red-50 border border-red-100 rounded-xl text-sm text-[#FF3B30] font-medium">
              {paymentError}
            </div>
          )}

          <div className="card p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-[#1A1A2E] text-sm">
                {orderType === 'delivery' ? 'Delivery summary' : 'Pickup summary'}
              </h3>
              <button onClick={() => setStep('info')} className="text-xs text-[#34C759] font-semibold">Edit</button>
            </div>
            <div className="text-sm text-[#8E8E93] space-y-0.5">
              <p className="font-medium text-[#1A1A2E]">{name}</p>
              <p>{phone}</p>
              {orderType === 'delivery' && <p>{customerInfo.address}</p>}
              <p>{schedule.type === 'scheduled' && schedule.slot ? `Scheduled for ${formatScheduleLabel(schedule.slot)}` : 'Prepare as soon as possible'}</p>
            </div>
          </div>

          <div className="card p-4">
            <h3 className="font-semibold text-[#1A1A2E] text-sm mb-2">Items ({totalItems})</h3>
            <div className="space-y-1.5">
              {items.map((item) => (
                <div key={item.name} className="flex justify-between text-sm">
                  <span className="text-[#8E8E93]">{item.quantity}x {item.name}</span>
                  <span className="font-medium text-[#1A1A2E]">{formatPrice(item.price * item.quantity)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-[#8E8E93]">Subtotal</span>
                <span className="text-[#1A1A2E]">{formatPrice(subtotal)}</span>
              </div>
              {orderType === 'delivery' && (
                <div className="flex justify-between text-sm">
                  <span className="text-[#8E8E93]">Delivery ({deliveryZone.name})</span>
                  <span className="text-[#1A1A2E]">{formatPrice(deliveryFee)}</span>
                </div>
              )}
              {packagingFee > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-[#8E8E93]">Paper bag</span>
                  <span className="text-[#1A1A2E]">{formatPrice(packagingFee)}</span>
                </div>
              )}
              <div className="border-t border-[#F5F5F5] pt-2">
                <div className="flex justify-between">
                  <span className="font-bold text-[#1A1A2E]">Total</span>
                  <span className="font-bold text-[#1A1A2E]">{formatPrice(grandTotal)}</span>
                </div>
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
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Processing...
              </>
            ) : (
              `Pay ${formatPrice(grandTotal)}`
            )}
          </button>

          <p className="text-center text-[10px] text-[#8E8E93]">
            Secured by Paystack. MoMo, Visa, and Mastercard accepted.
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
