'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import GooglePlacesModal from '../../components/GooglePlacesModal';
import LocationMapPicker from '../../components/LocationMapPicker';
import { formatPrice } from '../../lib/menu-data';
import { createOrder, confirmOrderPayment } from '../../lib/orders';
import { generateReference, initiatePayment, preloadPaymentClient } from '../../lib/paystack';
import { formatScheduleLabel } from '../../lib/scheduling';
import { formatGhanaPhoneForDisplay, isValidGhanaPhone, normalizeGhanaPhone } from '../../lib/ghana-phone';
import { useRoutePrefetch } from '../../hooks/useRoutePrefetch';

const PAYMENT_OPTIONS = [
  { key: 'mobile_money', label: 'Mobile Money', sub: 'MTN, Telecel or AirtelTigo', channels: ['mobile_money'] },
  { key: 'card', label: 'Credit / Debit Card', sub: 'Visa or Mastercard', channels: ['card'] },
];

function SectionCard({ children, className = '' }) {
  return (
    <div className={`bg-white rounded-2xl border border-ink-100 overflow-hidden ${className}`}>
      {children}
    </div>
  );
}

function SectionHeader({ title }) {
  return (
    <div className="px-4 pt-4 pb-2">
      <h2 className="text-sm font-bold uppercase tracking-widest text-ink-400">{title}</h2>
    </div>
  );
}

export default function CartPage() {
  const router = useRouter();
  const {
    items,
    updateQuantity,
    clearCart,
    subtotal,
    total,
    totalItems,
    deliveryFee,
    orderType,
    setOrderType,
    customerInfo,
    setCustomerInfo,
    updateCustomerAddress,
    deliveryZone,
    isResolvingDeliveryQuote,
    restaurantLocation,
    orderingAvailability,
    scheduleSlots,
    schedule,
    setSchedule,
    packaging,
    setPackaging,
    packagingCost,
    packagingQuantity,
    packagingOptions,
  } = useCart();
  const { isAuthenticated, profile, user, accessToken } = useAuth();
  const { showToast } = useToast();

  const [isPlacesModalOpen, setIsPlacesModalOpen] = useState(false);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const [promoExpanded, setPromoExpanded] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [promoStatus, setPromoStatus] = useState(''); // '' | 'validating' | 'valid' | 'invalid'
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('mobile_money');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [errors, setErrors] = useState({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [draftOrderId, setDraftOrderId] = useState(null);
  const selectedPackagingOption = packagingOptions.find((option) => option.key === packaging.type) || packagingOptions[0];

  useRoutePrefetch(['/menu', '/order', '/track']);

  useEffect(() => {
    preloadPaymentClient();
  }, []);

  useEffect(() => {
    if (!contactName && profile?.full_name) setContactName(profile.full_name);
    if (!contactPhone && profile?.phone) setContactPhone(formatGhanaPhoneForDisplay(profile.phone));
  }, [profile?.full_name, profile?.phone]);

  const totalDiscount = promoDiscount;
  const finalTotal = Math.max(0, subtotal + (orderType === 'delivery' ? deliveryFee : 0) + packagingCost - totalDiscount);
  const deliveryRestricted = deliveryZone.deliveryAvailable === false;
  const scheduleRequired = orderingAvailability.requiresScheduling;
  const scheduleSummary = schedule.type === 'slot' && schedule.slot
    ? formatScheduleLabel(schedule.slot)
    : 'Pick a time';

  const handleApplyPromo = async () => {
    if (!promoCode.trim()) return;
    setPromoStatus('validating');
    try {
      const res = await fetch('/api/referral', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: promoCode.trim(), action: 'validate' }),
      });
      const data = await res.json();
      if (data.valid) {
        setPromoStatus('valid');
        setPromoDiscount(data.discount || 0);
      } else {
        setPromoStatus('invalid');
        setPromoDiscount(0);
      }
    } catch {
      setPromoStatus('invalid');
    }
  };

  const validate = () => {
    const next = {};
    if (!contactName.trim()) next.name = 'Required';
    if (!contactPhone.trim()) next.phone = 'Required';
    else if (!isValidGhanaPhone(contactPhone)) next.phone = 'Enter a valid Ghana number (e.g. 0241234567)';
    if (orderType === 'delivery' && !customerInfo.address.trim()) next.address = 'Add a delivery address';
    else if (orderType === 'delivery' && (!customerInfo.latitude || !customerInfo.longitude)) next.address = 'Select your delivery location so we can confirm coverage';
    else if (orderType === 'delivery' && !customerInfo.locationConfirmed) next.address = 'Confirm your exact delivery pin on the map';
    if (orderType === 'delivery' && deliveryRestricted) next.orderType = deliveryZone.restrictionMessage;
    if (scheduleRequired && schedule.type !== 'slot') next.schedule = orderingAvailability.message;
    else if (schedule.type === 'slot' && !schedule.slot) next.schedule = 'Pick a schedule time to continue';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handlePlaceOrder = async () => {
    if (!validate()) return;
    setIsProcessing(true);
    setPaymentError('');

    try {
      const normalizedPhone = normalizeGhanaPhone(contactPhone);
      const paymentReference = generateReference();
      const scheduleLabel = schedule.type === 'slot' && schedule.slot ? formatScheduleLabel(schedule.slot) : 'ASAP';
      const selectedPaymentOption = PAYMENT_OPTIONS.find((o) => o.key === paymentMethod);

      const orderResult = await createOrder({
        id: draftOrderId || undefined,
        items,
        total: finalTotal,
        customerName: contactName.trim(),
        customerPhone: normalizedPhone,
        deliveryAddress: orderType === 'delivery' ? customerInfo.address.trim() : null,
        notes: deliveryNotes.trim() || undefined,
        customerLocation: orderType === 'delivery' && customerInfo.latitude && customerInfo.longitude
          ? { latitude: customerInfo.latitude, longitude: customerInfo.longitude, confirmed: customerInfo.locationConfirmed, source: customerInfo.locationSource }
          : null,
        paymentReference,
        paymentMethod,
        packaging: packaging.type,
        packagingCost,
        packagingQuantity,
        deliveryFee: orderType === 'delivery' ? deliveryFee : 0,
        orderType: orderType === 'pickup' ? 'in-person' : 'delivery',
        fulfillmentMethod: orderType,
        scheduleType: schedule.type,
        scheduleSlot: schedule.type === 'slot' ? schedule.slot : null,
        scheduleLabel,
        zoneName: orderType === 'delivery' ? deliveryZone.name : 'Pickup',
        deliveryDistanceKm: orderType === 'delivery' ? deliveryZone.distanceKm : null,
      }, accessToken);

      const order = orderResult.order;
      const orderToken = orderResult.orderAccessToken;
      setDraftOrderId(order.id);

      if (promoStatus === 'valid' && promoCode) {
        fetch('/api/referral', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: promoCode, action: 'apply' }),
        }).catch(() => {});
      }

      await initiatePayment({
        email: user?.email || `${normalizedPhone}@customer.komiskenkey.com`,
        amount: finalTotal,
        reference: paymentReference,
        phone: normalizedPhone,
        channels: selectedPaymentOption?.channels || ['mobile_money'],
        metadata: { orderId: order.id, customerName: contactName.trim(), address: customerInfo.address.trim() },
        onSuccess: async (transaction) => {
          try {
            const res = await fetch(`/api/paystack/verify?reference=${transaction.reference}`);
            const data = await res.json();
            if (data.success) {
              await confirmOrderPayment(order.id, transaction.reference, data.amount, {
                accessToken,
                orderAccessToken: orderToken,
                phone: normalizedPhone,
              }, paymentMethod);
            }
          } catch { /* webhook handles fallback */ }
          if (accessToken) {
            fetch('/api/loyalty', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
              body: JSON.stringify({ action: 'award', orderTotal: finalTotal }),
            }).catch(() => {});
          }
          clearCart();
          setDraftOrderId(null);
          const tokenParam = orderToken ? `&token=${encodeURIComponent(orderToken)}` : '';
          router.push(`/order?id=${order.id}&ref=${transaction.reference}${tokenParam}`);
        },
        onCancel: () => {
          setPaymentError('Payment cancelled. Your order is still saved — you can try again.');
          setIsProcessing(false);
        },
        onError: (err) => {
          setPaymentError(err?.message || 'Payment failed. Please try again.');
          setIsProcessing(false);
        },
      });
    } catch (err) {
      setPaymentError(err?.message || 'Something went wrong. Please try again.');
      setIsProcessing(false);
    }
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
    <div className="mx-auto max-w-lg px-4 pb-28 pt-5 sm:px-6 md:pb-12">
      <h1 className="text-2xl font-bold tracking-tight text-ink-900 mb-5">Checkout</h1>

      <div className="space-y-3">

        {/* ── 1. ORDER SUMMARY ── */}
        <SectionCard>
          <SectionHeader title="Your order" />
          <div className="divide-y divide-ink-50">
            {items.map((item) => (
              <div key={item.name} className="flex items-center gap-3 px-4 py-3">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-ink-900 text-sm truncate">{item.name}</p>
                  <p className="text-sm text-ink-500 mt-0.5">{formatPrice(item.price)}</p>
                </div>
                <div className="flex items-center gap-0 rounded-xl bg-surface-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.name, item.quantity - 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-700 font-bold text-lg hover:bg-white transition-colors"
                  >
                    −
                  </button>
                  <span className="w-7 text-center text-sm font-bold text-ink-900 tabular-nums">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.name, item.quantity + 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-700 font-bold text-lg hover:bg-white transition-colors"
                  >
                    +
                  </button>
                </div>
                <span className="text-sm font-semibold text-ink-900 tabular-nums w-16 text-right">
                  {formatPrice(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>
          <div className="px-4 pb-3">
            <Link href="/menu" className="flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700 mt-1">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              Add more items
            </Link>
          </div>
        </SectionCard>

        {/* ── 2. DELIVERY OR PICKUP ── */}
        <SectionCard>
          <SectionHeader title="Delivery or pickup?" />
          <div className="px-4 pb-4 space-y-2">
            {[
              {
                key: 'delivery',
                label: 'Delivery',
                sub: deliveryRestricted
                  ? deliveryZone.restrictionMessage
                  : isResolvingDeliveryQuote
                    ? 'Calculating fee...'
                    : deliveryZone.source === 'pending'
                      ? 'Fee calculated after address'
                      : `${formatPrice(deliveryFee)} · ${deliveryZone.eta || '45–60 min'}`,
                icon: (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
                  </svg>
                ),
              },
              {
                key: 'pickup',
                label: 'Pickup',
                sub: 'Free · 20–25 min',
                icon: (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.016a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 1.189a3 3 0 01-.621 4.72m-13.5 8.65h3.75a.75.75 0 00.75-.75V13.5a.75.75 0 00-.75-.75H6.75a.75.75 0 00-.75.75v3.75c0 .415.336.75.75.75z" />
                  </svg>
                ),
              },
              {
                key: 'schedule',
                label: 'Schedule',
                sub: scheduleRequired ? `Required now · ${scheduleSummary}` : scheduleSummary,
                icon: (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
                  </svg>
                ),
              },
            ].map((opt) => {
              const isActive = opt.key === 'schedule' ? schedule.type === 'slot' : orderType === opt.key;
              const isDisabled = opt.key === 'delivery' && deliveryRestricted;
              return (
                <button
                  key={opt.key}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    if (isDisabled) return;

                    if (opt.key === 'schedule') {
                      setSchedule({ type: 'slot', slot: schedule.slot || scheduleSlots[0]?.value || '' });
                    } else {
                      setOrderType(opt.key);
                      if (scheduleRequired && schedule.type !== 'slot') {
                        setSchedule({ type: 'slot', slot: schedule.slot || scheduleSlots[0]?.value || '' });
                      }
                    }
                  }}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-colors text-left ${
                    isDisabled
                      ? 'cursor-not-allowed border-ink-100 bg-surface-50 text-ink-400 opacity-70'
                      : isActive
                        ? 'border-brand-500 bg-brand-50'
                        : 'border-ink-100 bg-white hover:border-ink-200'
                  }`}
                >
                  <span className={`flex-shrink-0 ${isDisabled ? 'text-ink-300' : isActive ? 'text-brand-500' : 'text-ink-400'}`}>{opt.icon}</span>
                  <span className="flex-1 min-w-0">
                    <span className={`block text-sm font-semibold ${isDisabled ? 'text-ink-500' : isActive ? 'text-brand-700' : 'text-ink-900'}`}>{opt.label}</span>
                    <span className="block text-xs text-ink-500 mt-0.5">{opt.sub}</span>
                  </span>
                  {isActive && (
                    <span className="flex-shrink-0 w-5 h-5 rounded-full bg-brand-500 flex items-center justify-center">
                      <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                      </svg>
                    </span>
                  )}
                </button>
              );
            })}

            {scheduleRequired && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-800">
                {orderingAvailability.message}
              </div>
            )}

            {deliveryRestricted && (
              <div className="rounded-xl border border-ink-200 bg-surface-50 px-3 py-2.5 text-xs font-medium text-ink-700">
                {deliveryZone.restrictionMessage}
              </div>
            )}

            {/* Schedule slot picker */}
            {schedule.type === 'slot' && (
              <>
                <select
                  value={schedule.slot}
                  onChange={(e) => setSchedule({ type: 'slot', slot: e.target.value })}
                  className="w-full mt-1 rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-brand-400"
                >
                  {scheduleSlots.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </>
            )}

            {errors.schedule && <p className="text-xs text-red-500 font-medium">{errors.schedule}</p>}
            {errors.orderType && <p className="text-xs text-red-500 font-medium">{errors.orderType}</p>}
          </div>
        </SectionCard>

        {/* ── 3. DELIVERY ADDRESS ── */}
        {orderType !== 'pickup' && (
          <SectionCard>
            <SectionHeader title="Delivery address" />
            <div className="px-4 pb-4 space-y-3">
              {customerInfo.address ? (
                <div className="rounded-xl bg-surface-50 border border-ink-100 overflow-hidden">
                  <div className="flex items-start justify-between gap-3 p-3">
                    <div className="flex items-start gap-2.5">
                      <svg className="w-4 h-4 text-brand-500 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                      </svg>
                      <p className="text-sm text-ink-800 font-medium leading-snug">{customerInfo.address}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsPlacesModalOpen(true)}
                      className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex-shrink-0"
                    >
                      Change
                    </button>
                  </div>
                  <div className={`px-3 pb-3 text-xs font-semibold ${customerInfo.locationConfirmed ? 'text-brand-600' : 'text-amber-700'}`}>
                    {customerInfo.locationConfirmed ? 'Exact map pin confirmed' : 'Confirm the exact pin on the map before placing the order'}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMapPickerOpen(true)}
                    className="w-full flex items-center gap-2 px-3 py-2 border-t border-ink-100 text-xs font-semibold text-ink-500 hover:bg-surface-100 hover:text-ink-800 transition-colors"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498l4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 00-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0z" />
                    </svg>
                    {customerInfo.locationConfirmed ? 'Adjust pin on map' : 'Confirm pin on map'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsPlacesModalOpen(true)}
                  className="w-full flex items-center gap-3 p-3 rounded-xl border-2 border-dashed border-ink-200 hover:border-brand-400 transition-colors"
                >
                  <svg className="w-5 h-5 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                  <span className="text-sm font-semibold text-ink-500">Add delivery address</span>
                </button>
              )}
              {errors.address && <p className="text-xs text-red-500 font-medium">{errors.address}</p>}
              <textarea
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                placeholder="Gate colour, landmark, or any other notes for the rider…"
                rows={2}
                className="w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm text-ink-900 placeholder-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-400 resize-none"
                maxLength={200}
              />
            </div>
          </SectionCard>
        )}

        {/* ── 4. CONTACT INFO ── */}
        <SectionCard>
          <SectionHeader title="Contact" />
          <div className="px-4 pb-4 space-y-3">
            <div>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Full name"
                className={`w-full rounded-xl border px-3 py-2.5 text-sm text-ink-900 placeholder-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-400 ${errors.name ? 'border-red-400' : 'border-ink-200'}`}
              />
              {errors.name && <p className="mt-1 text-xs text-red-500">{errors.name}</p>}
            </div>
            <div>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Phone number (e.g. 0241234567 or +233241234567)"
                className={`w-full rounded-xl border px-3 py-2.5 text-sm text-ink-900 placeholder-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-400 ${errors.phone ? 'border-red-400' : 'border-ink-200'}`}
              />
              {errors.phone && <p className="mt-1 text-xs text-red-500">{errors.phone}</p>}
            </div>
          </div>
        </SectionCard>

        {/* ── 5. PROMO CODE ── */}
        <SectionCard>
          <SectionHeader title="Packaging" />
          <div className="px-4 pb-4 space-y-2">
            {packagingOptions.map((option) => {
              const isActive = packaging.type === option.key;

              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setPackaging({ type: option.key, quantity: 1 })}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-colors ${
                    isActive ? 'border-brand-500 bg-brand-50' : 'border-ink-100 hover:border-ink-200'
                  }`}
                >
                  <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                    isActive ? 'border-brand-500' : 'border-ink-300'
                  }`}>
                    {isActive && <span className="w-2.5 h-2.5 rounded-full bg-brand-500" />}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-ink-900">{option.label}</span>
                    <span className="block text-xs text-ink-500">{formatPrice(option.unitPrice)}</span>
                  </span>
                </button>
              );
            })}
            <p className="text-xs text-ink-500">Selected: {selectedPackagingOption.label}</p>
          </div>
        </SectionCard>

        <SectionCard>
          <button
            type="button"
            onClick={() => setPromoExpanded((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-4"
          >
            <div className="flex items-center gap-3">
              <svg className="w-5 h-5 text-ink-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 14.25l6-6m4.5-3.493V21.75l-3.75-1.5-3.75 1.5-3.75-1.5-3.75 1.5V4.757c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0c1.1.128 1.907 1.077 1.907 2.185z" />
              </svg>
              <span className="text-sm font-semibold text-ink-900">Promo / Referral code</span>
              {promoStatus === 'valid' && (
                <span className="text-xs font-semibold text-brand-600 bg-brand-50 px-2 py-0.5 rounded-full">
                  −{formatPrice(promoDiscount)}
                </span>
              )}
            </div>
            <svg
              className={`w-4 h-4 text-ink-400 transition-transform ${promoExpanded ? 'rotate-180' : ''}`}
              fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          {promoExpanded && (
            <div className="px-4 pb-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => { setPromoCode(e.target.value); setPromoStatus(''); setPromoDiscount(0); }}
                  placeholder="Enter code"
                  className="flex-1 rounded-xl border border-ink-200 px-3 py-2.5 text-sm text-ink-900 placeholder-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-400"
                />
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  disabled={promoStatus === 'validating' || !promoCode.trim()}
                  className="px-4 py-2.5 rounded-xl bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 disabled:opacity-50 transition-colors"
                >
                  {promoStatus === 'validating' ? '...' : 'Apply'}
                </button>
              </div>
              {promoStatus === 'valid' && <p className="mt-2 text-xs text-brand-600 font-medium">Code applied! {formatPrice(promoDiscount)} off.</p>}
              {promoStatus === 'invalid' && <p className="mt-2 text-xs text-red-500 font-medium">Invalid or expired code.</p>}
            </div>
          )}
        </SectionCard>

        {/* ── 6. PRICING BREAKDOWN ── */}
        <SectionCard>
          <SectionHeader title="Price summary" />
          <div className="px-4 pb-4 space-y-2.5 text-sm">
            <div className="flex justify-between text-ink-600">
              <span>Items ({totalItems})</span>
              <span className="font-medium text-ink-900">{formatPrice(subtotal)}</span>
            </div>
            {promoDiscount > 0 && (
              <div className="flex justify-between text-brand-600">
                <span>Promo discount</span>
                <span className="font-semibold">−{formatPrice(promoDiscount)}</span>
              </div>
            )}
            {orderType !== 'pickup' && (
              <div className="flex justify-between text-ink-600">
                <span>
                  {isResolvingDeliveryQuote ? 'Delivery fee…' : deliveryZone.source === 'pending' ? 'Delivery fee' : `Delivery (${deliveryZone.name})`}
                </span>
                <span className="font-medium text-ink-900">
                  {isResolvingDeliveryQuote ? '—' : deliveryZone.source === 'pending' ? 'TBD' : formatPrice(deliveryFee)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-ink-600">
              <span>Packaging ({selectedPackagingOption.label})</span>
              <span className="font-medium text-ink-900">{formatPrice(packagingCost)}</span>
            </div>
            <div className="border-t border-ink-100 pt-2.5 flex justify-between">
              <span className="text-base font-bold text-ink-900">Total</span>
              <span className="text-base font-bold text-ink-900">{formatPrice(finalTotal)}</span>
            </div>
          </div>
        </SectionCard>

        {/* ── 7. PAYMENT METHOD ── */}
        <SectionCard>
          <SectionHeader title="Payment" />
          <div className="px-4 pb-4 space-y-2">
            {PAYMENT_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setPaymentMethod(opt.key)}
                className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-colors ${
                  paymentMethod === opt.key ? 'border-brand-500 bg-brand-50' : 'border-ink-100 hover:border-ink-200'
                }`}
              >
                <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                  paymentMethod === opt.key ? 'border-brand-500' : 'border-ink-300'
                }`}>
                  {paymentMethod === opt.key && <span className="w-2.5 h-2.5 rounded-full bg-brand-500" />}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink-900">{opt.label}</span>
                  <span className="block text-xs text-ink-500">{opt.sub}</span>
                </span>
              </button>
            ))}
            {paymentError && (
              <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-medium">
                {paymentError}
              </div>
            )}
            <button
              type="button"
              onClick={handlePlaceOrder}
              disabled={isProcessing}
              className="btn-green mt-4 w-full !py-4 !text-base !rounded-2xl flex items-center justify-center gap-2"
            >
              {isProcessing ? (
                <>
                  <div className="w-5 h-5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  Processing payment...
                </>
              ) : (
                `Place Order · ${formatPrice(finalTotal)}`
              )}
            </button>
          </div>
        </SectionCard>

        {/* Sign in prompt for guests */}
        {!isAuthenticated && (
          <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-amber-800">Sign in for loyalty rewards</p>
              <p className="text-xs text-amber-600 mt-0.5">Earn points and track orders easily</p>
            </div>
            <Link href="/auth/login" className="text-sm font-bold text-amber-700 hover:text-amber-800">
              Sign in →
            </Link>
          </div>
        )}
      </div>

      <GooglePlacesModal
        isOpen={isPlacesModalOpen}
        onClose={() => setIsPlacesModalOpen(false)}
        onLocationSelected={(location) => {
          updateCustomerAddress(location.fullAddress || location.label, {
            latitude: location.latitude,
            longitude: location.longitude,
          }, {
            source: location.source || 'address_search',
            accuracy: location.accuracy,
          });
          setIsPlacesModalOpen(false);
          setIsMapPickerOpen(true);
          showToast('Confirm the exact delivery pin on the map.', 'info', 3600);
        }}
      />

      {isMapPickerOpen && (
        <div className="fixed inset-0 z-[300] bg-black/60 flex items-end md:items-center md:justify-center">
          <div className="w-full md:max-w-xl md:rounded-3xl overflow-hidden bg-white shadow-2xl">
            <LocationMapPicker
              initialLocation={{
                latitude: customerInfo.latitude,
                longitude: customerInfo.longitude,
                label: customerInfo.address,
                fullAddress: customerInfo.address,
              }}
              restaurantLocation={restaurantLocation}
              onClose={() => setIsMapPickerOpen(false)}
              onConfirm={(location) => {
                updateCustomerAddress(location.fullAddress || location.label || customerInfo.address, {
                  latitude: location.latitude,
                  longitude: location.longitude,
                }, { confirmed: true, source: 'map_pin' });
                setIsMapPickerOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
