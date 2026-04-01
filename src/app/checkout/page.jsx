'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import LocationMapPicker from '../../components/LocationMapPicker';
import { formatPrice } from '../../lib/menu-data';
import { createOrder, confirmOrderPayment } from '../../lib/orders';
import { generateReference, initiatePayment, preloadPaymentClient } from '../../lib/paystack';
import { searchAddressSuggestions } from '../../lib/geocoding';
import { detectCurrentLocationAddress } from '../../lib/current-location';
import { formatScheduleLabel, getAvailableScheduleSlots } from '../../lib/scheduling';
import { useRoutePrefetch } from '../../hooks/useRoutePrefetch';

const GHANA_PHONE_REGEX = /^0[235]\d{8}$/;

const PAYMENT_OPTIONS = [
  {
    key: 'mobile_money',
    label: 'Mobile Money',
    helper: 'Pay with MTN, Telecel, or AirtelTigo in Paystack.',
    channels: ['mobile_money'],
    enabled: true,
  },
  {
    key: 'card',
    label: 'Credit Card',
    helper: 'Use Visa or Mastercard in Paystack.',
    channels: ['card'],
    enabled: true,
  },
];

function hasCoordinates(location = {}) {
  return location?.latitude !== undefined
    && location?.longitude !== undefined
    && location?.latitude !== null
    && location?.longitude !== null
    && `${location.latitude}` !== ''
    && `${location.longitude}` !== '';
}

function formatAccuracyMeters(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return '';
  return `${Math.round(numeric)}m`;
}

function CheckoutCard({ title, description, icon, action, children }) {
  return (
    <div className="rounded-[30px] border border-ink-200/80 bg-white p-5 shadow-card sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-1 text-ink-900">{icon}</div>
          <div>
            <h2 className="text-lg font-bold text-ink-900">{title}</h2>
            {description && <p className="mt-1 text-sm leading-relaxed text-ink-500">{description}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function StickyCheckoutBar({ step, total, isProcessing, actionLabel, onAction }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-200/70 bg-white/95 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] shadow-nav backdrop-blur-md lg:hidden">
      <div className="mx-auto flex max-w-lg items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400">
            {step === 'location' ? 'Next step' : 'Order total'}
          </p>
          <p className="mt-1 text-lg font-bold text-ink-900">{formatPrice(total)}</p>
        </div>
        <button
          type="button"
          onClick={onAction}
          disabled={isProcessing}
          className="btn-green !min-w-[210px] !rounded-full !px-5 !py-4 !text-base"
        >
          {isProcessing ? 'Opening Paystack...' : actionLabel}
        </button>
      </div>
    </div>
  );
}

function PaymentMethodOption({ option, selected, onSelect }) {
  return (
    <button
      type="button"
      onClick={() => option.enabled && onSelect(option.key)}
      disabled={!option.enabled}
      className={`flex w-full items-start gap-4 rounded-2xl px-1 py-2 text-left transition-opacity ${
        option.enabled ? 'opacity-100' : 'cursor-not-allowed opacity-50'
      }`}
    >
      <span
        className={`mt-1 flex h-8 w-8 items-center justify-center rounded-full border ${
          selected ? 'border-brand-500 bg-brand-500 text-white' : 'border-ink-300 text-transparent'
        }`}
      >
        <span className={`h-3 w-3 rounded-full ${selected ? 'bg-white' : 'bg-transparent'}`} />
      </span>
      <span>
        <span className="block text-base font-semibold text-ink-900">{option.label}</span>
        <span className="mt-1 block text-sm text-ink-500">{option.helper}</span>
      </span>
    </button>
  );
}

function OrderTypeToggle({ orderType, onChange }) {
  return (
    <div className="inline-flex rounded-full border border-ink-200 bg-white p-1">
      {[
        { key: 'delivery', label: 'Delivery' },
        { key: 'pickup', label: 'Pickup' },
      ].map((option) => (
        <button
          key={option.key}
          type="button"
          onClick={() => onChange(option.key)}
          className={`rounded-full px-7 py-3 text-base font-semibold transition-colors ${
            orderType === option.key
              ? 'bg-brand-500 text-white shadow-btn'
              : 'text-ink-700 hover:bg-surface-50'
          }`}
        >
          {option.label}
        </button>
      ))}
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
    applySavedAddress,
    selectedAddressId,
    detectedLocation,
    setDetectedLocation,
    restaurantLocation,
    deliveryZone,
    isResolvingDeliveryQuote,
    schedule,
    setSchedule,
    packaging,
    setPackaging,
    packagingCost,
    packagingQuantity,
    packagingOptions,
  } = useCart();
  const { isAuthenticated, profile, user, accessToken, loading: authLoading } = useAuth();

  const [step, setStep] = useState('location');
  const [errors, setErrors] = useState({});
  const [paymentError, setPaymentError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSearchingAddress, setIsSearchingAddress] = useState(false);
  const [addressSearchError, setAddressSearchError] = useState('');
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [isLocating, setIsLocating] = useState(false);
  const [locationStatus, setLocationStatus] = useState('');
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('mobile_money');
  const [draftOrderId, setDraftOrderId] = useState(null);

  // Loyalty points
  const [loyaltyBalance, setLoyaltyBalance] = useState(0);
  const [loyaltyToRedeem, setLoyaltyToRedeem] = useState(0);
  const [loyaltyDiscount, setLoyaltyDiscount] = useState(0);

  // Referral code
  const [referralCode, setReferralCode] = useState('');
  const [referralStatus, setReferralStatus] = useState(''); // '', 'validating', 'valid', 'invalid'
  const [referralDiscount, setReferralDiscount] = useState(0);

  const scheduleSlots = useMemo(() => getAvailableScheduleSlots(), []);
  const selectedPaymentOption = PAYMENT_OPTIONS.find((option) => option.key === paymentMethod) || PAYMENT_OPTIONS[0];
  const serviceBranch = restaurantLocation?.label || 'Main branch';
  const contactName = customerInfo.name || profile?.full_name || '';
  const contactPhone = customerInfo.phone || profile?.phone || '';
  const deliveryAddress = customerInfo.address || detectedLocation?.fullAddress || '';
  const hasDeliveryCoordinates = hasCoordinates(customerInfo);
  const hasConfirmedDeliveryPin = Boolean(customerInfo.locationConfirmed) && hasDeliveryCoordinates;
  const canProceedFromLocation = orderType === 'pickup' || hasConfirmedDeliveryPin;
  const locationAccuracyLabel = formatAccuracyMeters(customerInfo.locationAccuracy ?? detectedLocation?.accuracy);

  useRoutePrefetch(['/cart', '/menu', '/order', '/track']);

  useEffect(() => {
    preloadPaymentClient();
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    fetch('/api/loyalty', { headers: { Authorization: `Bearer ${accessToken}` } })
      .then((res) => res.json())
      .then((data) => setLoyaltyBalance(data.balance || 0))
      .catch(() => {});
  }, [accessToken]);

  const handleApplyLoyalty = () => {
    // 100 points = GHS 10; only redeem in full units of 100
    const units = Math.floor(loyaltyBalance / 100);
    const points = units * 100;
    const discount = units * 10;
    setLoyaltyToRedeem(points);
    setLoyaltyDiscount(discount);
  };

  const handleRemoveLoyalty = () => {
    setLoyaltyToRedeem(0);
    setLoyaltyDiscount(0);
  };

  const handleValidateReferral = async () => {
    if (!referralCode.trim()) return;
    setReferralStatus('validating');
    try {
      const res = await fetch('/api/referral', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: referralCode.trim(), action: 'validate' }),
      });
      const data = await res.json();
      if (data.valid) {
        setReferralStatus('valid');
        setReferralDiscount(data.discount || 0);
      } else {
        setReferralStatus('invalid');
        setReferralDiscount(0);
      }
    } catch {
      setReferralStatus('invalid');
    }
  };

  useEffect(() => {
    if (!customerInfo.name && profile?.full_name) {
      setCustomerInfo((current) => ({ ...current, name: profile.full_name }));
    }

    if (!customerInfo.phone && profile?.phone) {
      setCustomerInfo((current) => ({ ...current, phone: profile.phone }));
    }
  }, [customerInfo.name, customerInfo.phone, profile?.full_name, profile?.phone, setCustomerInfo]);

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
    }, 300);

    return () => window.clearTimeout(timeoutId);
  }, [customerInfo.address, orderType]);

  if (authLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-6">
        <div className="h-8 w-8 spinner" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-surface-100">
          <svg className="h-7 w-7 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z" />
          </svg>
        </div>
        <h2 className="text-xl font-bold tracking-tight text-ink-900">Nothing to checkout</h2>
        <p className="mt-1 text-base text-ink-500">Add items from the menu first</p>
        <Link href="/menu" className="btn-green mt-6">Browse menu</Link>
      </div>
    );
  }

  // Guest checkout: show sign-in prompt but allow continuing as guest

  const handleSuggestionSelect = (suggestion) => {
    updateCustomerAddress(suggestion.fullAddress || suggestion.label, {
      latitude: suggestion.latitude,
      longitude: suggestion.longitude,
    }, {
      source: 'search_suggestion',
    });
    setAddressSuggestions([]);
    setAddressSearchError('');
    setLocationStatus('Address found. Confirm the exact pin on the map to continue.');
    setIsMapPickerOpen(true);
  };

  const handleUseCurrentLocation = async () => {
    setIsLocating(true);
    setAddressSearchError('');
    setLocationStatus('Finding your location...');

    try {
      const location = await detectCurrentLocationAddress({
        targetAccuracy: 50,
        minimumAcceptedAccuracy: 200,
        timeoutMs: 15000,
        onProgress: ({ accuracy }) => {
          setLocationStatus(accuracy <= 50 ? 'Finalizing...' : `Improving accuracy (${accuracy}m)...`);
        },
      });

      setDetectedLocation(location);
      updateCustomerAddress(location.fullAddress || location.label, {
        latitude: location.latitude,
        longitude: location.longitude,
      }, {
        source: 'current_location',
        accuracy: location.accuracy,
      });
      setAddressSuggestions([]);
      setLocationStatus('Location found. Confirm the exact pin on the map to continue.');
      setIsMapPickerOpen(true);
    } catch (error) {
      setAddressSearchError(error.message || 'Could not detect your address.');
      setLocationStatus('');
    } finally {
      setIsLocating(false);
    }
  };

  const handleContinueToPayment = () => {
    if (!canProceedFromLocation) {
      setErrors({ address: 'Confirm the exact delivery pin on the map before continuing.' });
      return;
    }

    setErrors({});
    setStep('payment');
  };

  const validateBeforePayment = () => {
    const nextErrors = {};

    if (!contactName.trim()) {
      nextErrors.name = 'Required';
    }

    if (!contactPhone.trim()) {
      nextErrors.phone = 'Required';
    } else if (!GHANA_PHONE_REGEX.test(contactPhone.replace(/\s/g, ''))) {
      nextErrors.phone = 'Enter a valid Ghana number such as 0241234567';
    }

    if (orderType === 'delivery' && !customerInfo.address.trim()) {
      nextErrors.address = 'Delivery address is required';
    } else if (orderType === 'delivery' && !hasConfirmedDeliveryPin) {
      nextErrors.address = 'Confirm the exact delivery pin on the map before placing the order';
    }

    if (!selectedPaymentOption?.enabled) {
      nextErrors.paymentMethod = 'Choose an available payment method';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handlePlaceOrder = async () => {
    if (!validateBeforePayment()) {
      return;
    }

    setIsProcessing(true);
    setPaymentError('');

    try {
      const normalizedPhone = contactPhone.replace(/\s/g, '');
      const paymentReference = generateReference();
      const savedAddressLabel = savedAddresses.find((address) => address.id === selectedAddressId)?.label || '';
      const scheduleLabel = schedule.type === 'slot' && schedule.slot
        ? formatScheduleLabel(schedule.slot)
        : 'ASAP';

      const totalDiscount = loyaltyDiscount + referralDiscount;
      const finalTotal = Math.max(0, total - totalDiscount);

      const discountNotes = [];
      if (loyaltyDiscount > 0) discountNotes.push(`Loyalty: -GHS ${loyaltyDiscount} (${loyaltyToRedeem} pts)`);
      if (referralDiscount > 0) discountNotes.push(`Referral: -GHS ${referralDiscount} (${referralCode})`);

      const order = await createOrder({
        id: draftOrderId || undefined,
        items,
        total: finalTotal,
        customerName: contactName.trim(),
        customerPhone: normalizedPhone,
        deliveryAddress: orderType === 'delivery' ? customerInfo.address.trim() : null,
        notes: [customerInfo.notes.trim(), ...discountNotes].filter(Boolean).join(' | '),
        customerLocation: orderType === 'delivery' && hasDeliveryCoordinates
          ? {
              latitude: customerInfo.latitude,
              longitude: customerInfo.longitude,
              confirmed: hasConfirmedDeliveryPin,
              source: customerInfo.locationSource || '',
              accuracy: customerInfo.locationAccuracy,
            }
          : null,
        paymentReference,
        paymentMethod,
        packaging: packaging.type,
        packagingCost,
        packagingQuantity,
        deliveryFee: orderType === 'delivery' ? deliveryFee : 0,
        orderType: orderType === 'pickup' ? 'in-person' : 'online',
        scheduleLabel,
        zoneName: orderType === 'delivery' ? deliveryZone.name : 'Pickup',
        addressLabel: savedAddressLabel,
      }, accessToken);

      setDraftOrderId(order.id);

      // Apply loyalty point redemption and award new points
      if (accessToken) {
        if (loyaltyToRedeem > 0) {
          await fetch('/api/loyalty', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
            body: JSON.stringify({ action: 'redeem', pointsToRedeem: loyaltyToRedeem }),
          }).catch(() => {});
        }
        // Award points for this order (after payment succeeds — handled in onSuccess)
      }

      // Apply referral discount (award bonus points to referrer)
      if (referralStatus === 'valid' && referralCode) {
        fetch('/api/referral', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: referralCode, action: 'apply' }),
        }).catch(() => {});
      }

      await initiatePayment({
        email: user?.email || `${normalizedPhone}@customer.komiskenkey.com`,
        amount: finalTotal,
        reference: paymentReference,
        phone: normalizedPhone,
        channels: selectedPaymentOption.channels,
        metadata: {
          orderId: order.id,
          customerName: contactName.trim(),
          address: customerInfo.address.trim(),
        },
        onSuccess: async (transaction) => {
          try {
            const response = await fetch(`/api/paystack/verify?reference=${transaction.reference}`);
            const data = await response.json();

            if (data.success) {
              await confirmOrderPayment(
                order.id,
                transaction.reference,
                data.amount,
                accessToken,
                paymentMethod,
              );
            }
          } catch {
            // The order page and webhook can reconcile payment if verification is delayed.
          }

          // Award loyalty points for this order
          if (accessToken) {
            fetch('/api/loyalty', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
              body: JSON.stringify({ action: 'award', orderTotal: finalTotal }),
            }).catch(() => {});
          }

          clearCart();
          setDraftOrderId(null);
          router.push(`/order?id=${order.id}&ref=${transaction.reference}`);
        },
        onCancel: () => {
          setPaymentError('Payment cancelled. Your order is still saved, so you can try again.');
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
    <div className="mx-auto max-w-6xl px-4 py-6 pb-36 sm:px-6 lg:pb-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-400">Checkout</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-900">
            {step === 'location' ? 'Confirm your location' : 'Finish your order'}
          </h1>
        </div>
        <Link href="/cart" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
          Back to cart
        </Link>
      </div>

      {step === 'location' && (
        <div className="mx-auto max-w-3xl rounded-[36px] bg-white p-4 shadow-card sm:p-6">
          <div className="mb-5 flex justify-center">
            <span className="block h-2 w-16 rounded-full bg-ink-200" />
          </div>

          <div className="text-center">
            <OrderTypeToggle orderType={orderType} onChange={setOrderType} />
            <p className="mt-3 text-lg font-semibold text-ink-900">
              {orderType === 'delivery' ? 'Delivery selected' : 'Pickup selected'}
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-ink-400">
                {orderType === 'delivery' ? 'Your delivery location' : 'Pickup branch'}
              </p>
              <p className="mt-1 text-xl font-semibold text-ink-900">
                {orderType === 'delivery'
                  ? deliveryAddress || 'Choose your delivery address'
                  : restaurantLocation?.fullAddress || serviceBranch}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-medium text-ink-400">Service branch</p>
              <p className="mt-1 text-xl font-bold text-ink-900">{serviceBranch}</p>
            </div>
          </div>

          {orderType === 'delivery' && (
            <>
              <div className="mt-6 flex gap-3">
                <div className="flex-1">
                  <input
                    type="text"
                    value={customerInfo.address}
                    onChange={(event) => {
                      setLocationStatus('');
                      updateCustomerAddress(event.target.value);
                    }}
                    placeholder="Search preferred location"
                    className="input-field !h-16 !rounded-full !border !border-ink-200/80 !bg-white !px-6 !text-lg !shadow-none"
                    autoComplete="street-address"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsMapPickerOpen(true)}
                  className="flex h-16 w-16 items-center justify-center rounded-full border border-ink-200/80 bg-white text-ink-700 transition-colors hover:bg-surface-50"
                  aria-label="Pick on map"
                >
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 20.25h6m-7.5-3.375l-.664-1.328A6.75 6.75 0 016.125 12.5h11.75a6.75 6.75 0 01-.711 3.047l-.664 1.328M7.5 8.75a4.5 4.5 0 119 0c0 1.59-.75 3.087-2.025 4.025L12 14.5l-2.475-1.725A4.927 4.927 0 017.5 8.75z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9.25a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" />
                  </svg>
                </button>
              </div>

              <div className={`mt-4 rounded-[24px] border p-4 ${
                hasConfirmedDeliveryPin
                  ? 'border-brand-200 bg-brand-50/60'
                  : 'border-amber-200 bg-amber-50'
              }`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink-900">
                      {hasConfirmedDeliveryPin ? 'Exact pin confirmed' : 'Exact pin required'}
                    </p>
                    <p className="mt-1 text-sm text-ink-600">
                      {hasConfirmedDeliveryPin
                        ? 'Your delivery fee and rider route will use the confirmed map pin.'
                        : 'Search or detect the address first, then confirm the exact gate or entrance on the map.'}
                    </p>
                    {(customerInfo.locationSource || locationAccuracyLabel) && (
                      <p className="mt-2 text-xs text-ink-500">
                        {customerInfo.locationSource
                          ? `Source: ${customerInfo.locationSource.replace(/_/g, ' ')}`
                          : 'Source ready'}
                        {locationAccuracyLabel ? ` • GPS accuracy: ${locationAccuracyLabel}` : ''}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMapPickerOpen(true)}
                    className={`rounded-full px-4 py-2 text-sm font-semibold ${
                      hasConfirmedDeliveryPin ? 'border border-brand-200 bg-white text-brand-600' : 'bg-brand-500 text-white'
                    }`}
                  >
                    {hasConfirmedDeliveryPin ? 'Adjust pin' : 'Confirm pin'}
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={isLocating}
                  className="font-semibold text-brand-600 transition-colors hover:text-brand-700 disabled:opacity-60"
                >
                  {isLocating ? 'Locating...' : 'Use current location'}
                </button>
                {locationStatus && <span className="text-ink-500">{locationStatus}</span>}
                {addressSearchError && <span className="text-brand-600">{addressSearchError}</span>}
                {errors.address && <span className="text-brand-600">{errors.address}</span>}
              </div>

              {(isSearchingAddress || addressSuggestions.length > 0 || savedAddresses.length > 0) && (
                <div className="mt-5 rounded-[24px] border border-ink-200/70 bg-surface-50 p-4">
                  {isSearchingAddress && (
                    <p className="text-sm text-ink-500">Searching for a location above...</p>
                  )}

                  {!isSearchingAddress && addressSuggestions.length > 0 && (
                    <div className="space-y-2">
                      {addressSuggestions.map((suggestion) => (
                        <button
                          key={suggestion.id}
                          type="button"
                          onClick={() => handleSuggestionSelect(suggestion)}
                          className="w-full rounded-2xl bg-white px-4 py-3 text-left shadow-sm transition-colors hover:bg-brand-50"
                        >
                          <p className="text-sm font-semibold text-ink-900">{suggestion.label}</p>
                          <p className="mt-1 text-xs text-ink-500">{suggestion.fullAddress}</p>
                        </button>
                      ))}
                    </div>
                  )}

                  {!isSearchingAddress && addressSuggestions.length === 0 && customerInfo.address.trim().length < 3 && (
                    <p className="text-center text-sm text-ink-400">Search for a location above</p>
                  )}

                  {savedAddresses.length > 0 && (
                    <div className="mt-4 border-t border-ink-200 pt-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-400">Saved places</p>
                      <div className="mt-3 space-y-2">
                        {savedAddresses.slice(0, 3).map((address) => (
                          <button
                            key={address.id}
                            type="button"
                            onClick={() => applySavedAddress(address.id)}
                            className={`w-full rounded-2xl px-4 py-3 text-left ${
                              selectedAddressId === address.id ? 'bg-brand-50 ring-2 ring-brand-200' : 'bg-white'
                            }`}
                          >
                            <p className="text-sm font-semibold text-ink-900">{address.label}</p>
                            <p className="mt-1 text-xs text-ink-500">{address.address}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          <button
            type="button"
            onClick={handleContinueToPayment}
            className="mt-8 hidden w-full rounded-full bg-brand-500 px-6 py-5 text-lg font-bold text-white transition-colors hover:bg-brand-600 lg:block"
          >
            {orderType === 'delivery' ? 'Confirm location' : 'Continue to payment'}
          </button>
        </div>
      )}

      {step === 'payment' && !isAuthenticated && (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="font-semibold">Checking out as a guest.</span>{' '}
          <Link href="/auth/login" className="font-semibold text-brand-600 underline hover:text-brand-700">
            Sign in
          </Link>{' '}
          to track your order easily and earn loyalty points.
        </div>
      )}

      {step === 'payment' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            <CheckoutCard
              title="Choose payment method"
              description="Select how you want Paystack to open."
              icon={(
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25V7.5A2.25 2.25 0 0018.75 5.25h-13.5A2.25 2.25 0 003 7.5v9A2.25 2.25 0 005.25 18.75h13.5A2.25 2.25 0 0021 16.5v-.75M3 9.75h18" />
                </svg>
              )}
            >
              <div className="space-y-1">
                {PAYMENT_OPTIONS.map((option) => (
                  <PaymentMethodOption
                    key={option.key}
                    option={option}
                    selected={paymentMethod === option.key}
                    onSelect={setPaymentMethod}
                  />
                ))}
              </div>
              {errors.paymentMethod && <p className="mt-3 text-sm text-brand-600">{errors.paymentMethod}</p>}
            </CheckoutCard>
            <CheckoutCard
              title={orderType === 'delivery' ? 'Delivery' : 'Pickup'}
              description={orderType === 'delivery' ? 'You can edit the location chosen.' : 'Collect from the selected branch.'}
              icon={(
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 11.25a2.25 2.25 0 100-4.5 2.25 2.25 0 000 4.5z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s6.75-6.375 6.75-11.25a6.75 6.75 0 10-13.5 0C5.25 14.625 12 21 12 21z" />
                </svg>
              )}
              action={(
                <button
                  type="button"
                  onClick={() => setStep('location')}
                  className="text-sm font-semibold text-brand-600 transition-colors hover:text-brand-700"
                >
                  Edit
                </button>
              )}
            >
              <p className="text-lg font-semibold text-ink-900">
                {orderType === 'delivery' ? customerInfo.address || 'No delivery address selected' : restaurantLocation?.fullAddress || serviceBranch}
              </p>
              <p className="mt-4 text-base text-ink-700">{serviceBranch}</p>
              {orderType === 'delivery' && (
                <>
                  <p className="mt-2 text-sm text-ink-500">
                    {isResolvingDeliveryQuote ? 'Refreshing delivery quote...' : deliveryZone.eta || deliveryZone.name}
                  </p>
                  <p className={`mt-2 text-sm font-medium ${hasConfirmedDeliveryPin ? 'text-brand-600' : 'text-amber-700'}`}>
                    {hasConfirmedDeliveryPin ? 'Exact map pin confirmed' : 'Exact map pin still needs confirmation'}
                  </p>
                </>
              )}
            </CheckoutCard>

            <CheckoutCard
              title="Schedule order"
              description="Pre-order your meals to skip the queue."
              icon={(
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              )}
            >
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSchedule({ type: 'asap', slot: '' })}
                    className={`rounded-full px-5 py-2.5 text-sm font-semibold ${
                      schedule.type === 'asap' ? 'bg-brand-500 text-white' : 'bg-surface-100 text-ink-700'
                    }`}
                  >
                    ASAP
                  </button>
                  <button
                    type="button"
                    onClick={() => setSchedule({ type: 'slot', slot: schedule.slot || scheduleSlots[0]?.value || '' })}
                    className={`rounded-full px-5 py-2.5 text-sm font-semibold ${
                      schedule.type === 'slot' ? 'bg-brand-500 text-white' : 'bg-surface-100 text-ink-700'
                    }`}
                  >
                    Pickup time
                  </button>
                </div>

                {schedule.type === 'slot' && (
                  <select
                    value={schedule.slot}
                    onChange={(event) => setSchedule({ type: 'slot', slot: event.target.value })}
                    className="input-field"
                  >
                    {scheduleSlots.map((slot) => (
                      <option key={slot.value} value={slot.value}>{slot.label}</option>
                    ))}
                  </select>
                )}
              </div>
            </CheckoutCard>

            <CheckoutCard
              title="Packaging"
              description={`Choose how your ${totalItems} item${totalItems !== 1 ? 's' : ''} should be packaged.`}
              icon={(
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z" />
                </svg>
              )}
            >
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {packagingOptions.map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => setPackaging({
                        type: option.key,
                        applyTo: option.key === 'paper' ? 'all' : 'all',
                        quantity: totalItems,
                      })}
                      className={`rounded-full px-5 py-2.5 text-sm font-semibold ${
                        packaging.type === option.key ? 'bg-brand-500 text-white' : 'bg-surface-100 text-ink-700'
                      }`}
                    >
                      {option.label} {option.unitPrice > 0 ? `(GHS ${option.unitPrice} each)` : '(Free)'}
                    </button>
                  ))}
                </div>

                {packaging.type === 'paper' && (
                  <div className="rounded-2xl border border-ink-200/70 bg-surface-50 p-4 space-y-3">
                    <p className="text-sm font-medium text-ink-700">Apply paper bags to:</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPackaging({ applyTo: 'all', quantity: totalItems })}
                        className={`rounded-full px-4 py-2 text-sm font-semibold ${
                          packaging.applyTo === 'all' ? 'bg-brand-500 text-white' : 'bg-white text-ink-700 border border-ink-200'
                        }`}
                      >
                        All items ({totalItems})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPackaging({ applyTo: 'some', quantity: Math.min(packaging.quantity || 1, totalItems) })}
                        className={`rounded-full px-4 py-2 text-sm font-semibold ${
                          packaging.applyTo === 'some' ? 'bg-brand-500 text-white' : 'bg-white text-ink-700 border border-ink-200'
                        }`}
                      >
                        Some items
                      </button>
                    </div>

                    {packaging.applyTo === 'some' && (
                      <div className="flex items-center gap-3">
                        <label className="text-sm font-medium text-ink-600">Number of paper bags:</label>
                        <div className="flex items-center gap-1 rounded-2xl bg-white border border-ink-200 p-1">
                          <button
                            type="button"
                            onClick={() => setPackaging((prev) => ({ ...prev, quantity: Math.max(1, (prev.quantity || 1) - 1) }))}
                            className="flex h-9 w-9 items-center justify-center rounded-xl text-lg font-medium text-ink-900 transition-colors hover:bg-surface-50"
                          >
                            -
                          </button>
                          <span className="w-8 text-center text-base font-semibold tabular-nums text-ink-900">
                            {packaging.quantity || 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPackaging((prev) => ({ ...prev, quantity: Math.min(totalItems, (prev.quantity || 1) + 1) }))}
                            className="flex h-9 w-9 items-center justify-center rounded-xl text-lg font-medium text-ink-900 transition-colors hover:bg-surface-50"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )}

                    <p className="text-sm text-ink-500">
                      {packagingQuantity} paper bag{packagingQuantity !== 1 ? 's' : ''} = {formatPrice(packagingCost)}
                    </p>
                  </div>
                )}
              </div>
            </CheckoutCard>

            <CheckoutCard
              title="Contact details"
              description="We use this to reach you if we need to confirm the order."
              icon={(
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                </svg>
              )}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.18em] text-ink-400">Name</label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(event) => setCustomerInfo((current) => ({ ...current, name: event.target.value }))}
                    className={errors.name ? 'input-field-error' : 'input-field'}
                    placeholder="Full name"
                  />
                  {errors.name && <p className="mt-1 text-xs text-brand-600">{errors.name}</p>}
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.18em] text-ink-400">Phone</label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(event) => setCustomerInfo((current) => ({ ...current, phone: event.target.value }))}
                    className={errors.phone ? 'input-field-error' : 'input-field'}
                    placeholder="0241234567"
                  />
                  {errors.phone && <p className="mt-1 text-xs text-brand-600">{errors.phone}</p>}
                </div>
              </div>
            </CheckoutCard>
          </div>

          <div className="space-y-5">
            <CheckoutCard
              title="Leave a note"
              description="A salesperson may get in touch to verify the details of your note."
              icon={(
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.651-1.652a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                </svg>
              )}
            >
              <textarea
                value={customerInfo.notes}
                onChange={(event) => setCustomerInfo((current) => ({ ...current, notes: event.target.value }))}
                placeholder="Type..."
                rows={8}
                className="input-field min-h-[220px] resize-none !rounded-[26px] !border !border-ink-200/80 !bg-white !shadow-none"
              />
            </CheckoutCard>

            {/* Loyalty Points Card */}
            {isAuthenticated && loyaltyBalance >= 100 && (
              <CheckoutCard
                title="Loyalty Points"
                description={`You have ${loyaltyBalance} points — worth GHS ${Math.floor(loyaltyBalance / 100) * 10} off.`}
                icon={(
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                  </svg>
                )}
              >
                {loyaltyToRedeem > 0 ? (
                  <div className="flex items-center justify-between rounded-2xl bg-brand-50 px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-brand-700">{loyaltyToRedeem} points redeemed</p>
                      <p className="text-sm text-brand-600">-{formatPrice(loyaltyDiscount)} discount applied</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveLoyalty}
                      className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleApplyLoyalty}
                    className="btn-outline w-full"
                  >
                    Redeem {Math.floor(loyaltyBalance / 100) * 100} points for GHS {Math.floor(loyaltyBalance / 100) * 10} off
                  </button>
                )}
              </CheckoutCard>
            )}

            {/* Referral Code Card */}
            <CheckoutCard
              title="Referral Code"
              description="Have a friend's referral code? Enter it for a discount."
              icon={(
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />
                </svg>
              )}
            >
              {referralStatus === 'valid' ? (
                <div className="flex items-center justify-between rounded-2xl bg-brand-50 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-brand-700">Code &ldquo;{referralCode}&rdquo; applied!</p>
                    <p className="text-sm text-brand-600">-{formatPrice(referralDiscount)} discount</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setReferralCode(''); setReferralStatus(''); setReferralDiscount(0); }}
                    className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={referralCode}
                    onChange={(e) => { setReferralCode(e.target.value.toUpperCase()); setReferralStatus(''); setReferralDiscount(0); }}
                    placeholder="Enter code (e.g. ABC123XY)"
                    className="input-field flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleValidateReferral}
                    disabled={!referralCode.trim() || referralStatus === 'validating'}
                    className="btn-outline shrink-0"
                  >
                    {referralStatus === 'validating' ? '...' : 'Apply'}
                  </button>
                </div>
              )}
              {referralStatus === 'invalid' && (
                <p className="mt-2 text-sm text-brand-600">Invalid referral code. Please check and try again.</p>
              )}
            </CheckoutCard>

            <CheckoutCard
              title="Order summary"
              description={`${totalItems} item${totalItems !== 1 ? 's' : ''} in your cart.`}
              icon={(
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 4.5h16.5M6 8.25h12M6 12h12m-12 3.75h7.5" />
                </svg>
              )}
            >
              <div className="space-y-4 text-lg">
                <div className="flex items-center justify-between">
                  <span className="text-ink-600">SubTotal</span>
                  <span className="font-semibold text-ink-900">{formatPrice(subtotal)}</span>
                </div>
                {orderType === 'delivery' && (
                  <div className="flex items-center justify-between border-t border-ink-100 pt-4">
                    <span className="text-ink-600">Delivery Fee</span>
                    <span className="font-semibold text-ink-900">
                      {deliveryZone.source === 'pending' ? 'Pending' : formatPrice(deliveryFee)}
                    </span>
                  </div>
                )}
                {packagingCost > 0 && (
                  <div className="flex items-center justify-between border-t border-ink-100 pt-4">
                    <span className="text-ink-600">Packaging ({packagingQuantity} paper bag{packagingQuantity !== 1 ? 's' : ''})</span>
                    <span className="font-semibold text-ink-900">{formatPrice(packagingCost)}</span>
                  </div>
                )}
                {loyaltyDiscount > 0 && (
                  <div className="flex items-center justify-between border-t border-ink-100 pt-4">
                    <span className="text-brand-600">Loyalty Discount</span>
                    <span className="font-semibold text-brand-600">-{formatPrice(loyaltyDiscount)}</span>
                  </div>
                )}
                {referralDiscount > 0 && (
                  <div className="flex items-center justify-between border-t border-ink-100 pt-4">
                    <span className="text-brand-600">Referral Discount</span>
                    <span className="font-semibold text-brand-600">-{formatPrice(referralDiscount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-ink-100 pt-4 text-2xl">
                  <span className="font-bold text-ink-900">Total</span>
                  <span className="font-bold text-ink-900">{formatPrice(Math.max(0, total - loyaltyDiscount - referralDiscount))}</span>
                </div>
              </div>

              {paymentError && <div className="alert-error mt-4">{paymentError}</div>}

              <button
                type="button"
                onClick={handlePlaceOrder}
                disabled={isProcessing}
                className="mt-6 hidden w-full rounded-full bg-brand-500 px-6 py-5 text-xl font-bold text-white transition-colors hover:bg-brand-600 disabled:opacity-60 lg:block"
              >
                {isProcessing ? 'Opening Paystack...' : 'Place Order'}
              </button>
            </CheckoutCard>
          </div>
        </div>
      )}

      {step === 'location' && (
        <StickyCheckoutBar
          step={step}
          total={total}
          isProcessing={false}
          actionLabel={orderType === 'delivery' ? 'Confirm location' : 'Continue'}
          onAction={handleContinueToPayment}
        />
      )}

      {step === 'payment' && (
        <StickyCheckoutBar
          step={step}
          total={total}
          isProcessing={isProcessing}
          actionLabel="Place order"
          onAction={handlePlaceOrder}
        />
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
            }, {
              confirmed: true,
              source: 'map_pin',
            });
            setDetectedLocation(location);
            setAddressSuggestions([]);
            setAddressSearchError('');
            setLocationStatus('Exact pin confirmed');
            setIsMapPickerOpen(false);
          }}
        />
      )}
    </div>
  );
}
