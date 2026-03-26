'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { formatPrice } from '../../lib/menu-data';
import { createOrder, confirmOrderPayment } from '../../lib/orders';
import { initiatePayment, generateReference } from '../../lib/paystack';
import Link from 'next/link';

export default function CheckoutPage() {
  const router = useRouter();
  const { items, subtotal, deliveryFee, total, totalItems, customerInfo, setCustomerInfo, clearCart } = useCart();
  const { isAuthenticated, profile, user } = useAuth();
  const [step, setStep] = useState('info');
  const [errors, setErrors] = useState({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [packaging, setPackaging] = useState('rubber');

  const packagingFee = packaging === 'paper' ? 5 : 0;
  const grandTotal = total + packagingFee;

  // Pre-fill from auth profile
  const name = customerInfo.name || profile?.full_name || '';
  const phone = customerInfo.phone || profile?.phone || '';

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
    const errs = {};
    if (!name.trim()) errs.name = 'Required';
    if (!phone.trim()) errs.phone = 'Required';
    else if (!/^0[235]\d{8}$/.test(phone.replace(/\s/g, ''))) errs.phone = 'Invalid Ghana number';
    if (!customerInfo.address.trim()) errs.address = 'Required';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleContinue = () => {
    if (validate()) setStep('review');
  };

  const handlePay = async () => {
    setIsProcessing(true);
    setPaymentError('');

    try {
      const reference = generateReference();

      // Create order in DB
      const order = await createOrder({
        items,
        total: grandTotal,
        customerName: name.trim(),
        customerPhone: phone.replace(/\s/g, ''),
        deliveryAddress: customerInfo.address.trim(),
        notes: customerInfo.notes.trim(),
        paymentReference: reference,
        packaging,
      });

      // Initiate Paystack V2 payment
      await initiatePayment({
        email: user?.email || `${phone.replace(/\s/g, '')}@customer.komiskenkey.com`,
        amount: grandTotal,
        reference,
        phone: phone.replace(/\s/g, ''),
        metadata: {
          orderId: order.id,
          customerName: name,
          address: customerInfo.address,
        },
        onSuccess: async (transaction) => {
          try {
            // Verify server-side
            const res = await fetch(`/api/paystack/verify?reference=${transaction.reference}`);
            const data = await res.json();

            if (data.success) {
              await confirmOrderPayment(order.id, transaction.reference);
            }
          } catch {
            // Webhook will handle it as backup
          }
          clearCart();
          router.push(`/order?id=${order.id}&ref=${transaction.reference}`);
        },
        onCancel: () => {
          setPaymentError('Payment cancelled. Your order is saved — you can retry.');
          setIsProcessing(false);
        },
        onError: (err) => {
          setPaymentError(err?.message || 'Payment failed. Please try again.');
          setIsProcessing(false);
        },
      });
    } catch (err) {
      setPaymentError(err.message || 'Something went wrong');
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      {/* Back + Title */}
      <div className="flex items-center gap-3 mb-6">
        <Link href="/cart" className="w-8 h-8 rounded-full bg-[#F5F5F5] flex items-center justify-center hover:bg-[#EEEEEE] transition-colors">
          <svg className="w-4 h-4 text-[#1A1A2E]" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
        </Link>
        <h1 className="text-lg font-bold text-[#1A1A2E]">Checkout</h1>
      </div>

      {/* Step 1: Delivery Info */}
      {step === 'info' && (
        <div className="space-y-4">
          <div className="card p-4 space-y-3">
            <h2 className="font-semibold text-[#1A1A2E] text-sm">Delivery details</h2>

            <div>
              <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-1">Name</label>
              <input
                type="text"
                value={name}
                onChange={e => setCustomerInfo(p => ({ ...p, name: e.target.value }))}
                placeholder="Full name"
                className={errors.name ? 'input-field-error' : 'input-field'}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-1">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={e => setCustomerInfo(p => ({ ...p, phone: e.target.value }))}
                placeholder="024 123 4567"
                className={errors.phone ? 'input-field-error' : 'input-field'}
              />
              {errors.phone && <p className="text-xs text-[#FF3B30] mt-1">{errors.phone}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-1">Delivery Address</label>
              <input
                type="text"
                value={customerInfo.address}
                onChange={e => setCustomerInfo(p => ({ ...p, address: e.target.value }))}
                placeholder="e.g. Hall 7, KNUST"
                className={errors.address ? 'input-field-error' : 'input-field'}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-1">Notes (optional)</label>
              <textarea
                value={customerInfo.notes}
                onChange={e => setCustomerInfo(p => ({ ...p, notes: e.target.value }))}
                placeholder="Special instructions..."
                rows={2}
                className="input-field resize-none"
              />
            </div>
          </div>

          {/* Packaging */}
          <div className="card p-4">
            <h3 className="font-semibold text-[#1A1A2E] text-sm mb-3">Packaging</h3>
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'rubber', label: 'Standard', sub: 'Free' },
                { key: 'paper', label: 'Paper bag', sub: '+GH₵ 5' },
              ].map(opt => (
                <button
                  key={opt.key}
                  onClick={() => setPackaging(opt.key)}
                  className={`p-3 rounded-xl border-2 text-center transition-all ${
                    packaging === opt.key
                      ? 'border-[#34C759] bg-[#E8F9ED]'
                      : 'border-[#EEEEEE] hover:border-[#D5D5D5]'
                  }`}
                >
                  <span className="text-sm font-medium text-[#1A1A2E] block">{opt.label}</span>
                  <span className="text-xs text-[#8E8E93]">{opt.sub}</span>
                </button>
              ))}
            </div>
          </div>

          <button onClick={handleContinue} className="btn-green w-full">Continue</button>
        </div>
      )}

      {/* Step 2: Review & Pay */}
      {step === 'review' && (
        <div className="space-y-4">
          {paymentError && (
            <div className="px-4 py-3 bg-red-50 border border-red-100 rounded-xl text-sm text-[#FF3B30] font-medium">
              {paymentError}
            </div>
          )}

          <div className="card p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-[#1A1A2E] text-sm">Delivery</h3>
              <button onClick={() => setStep('info')} className="text-xs text-[#34C759] font-semibold">Edit</button>
            </div>
            <div className="text-sm text-[#8E8E93] space-y-0.5">
              <p className="font-medium text-[#1A1A2E]">{name}</p>
              <p>{phone}</p>
              <p>{customerInfo.address}</p>
            </div>
          </div>

          <div className="card p-4">
            <h3 className="font-semibold text-[#1A1A2E] text-sm mb-2">Items ({totalItems})</h3>
            <div className="space-y-1.5">
              {items.map(item => (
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
              <div className="flex justify-between text-sm">
                <span className="text-[#8E8E93]">Delivery</span>
                <span className="text-[#1A1A2E]">{formatPrice(deliveryFee)}</span>
              </div>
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
            Secured by Paystack. MoMo, Visa, Mastercard accepted.
          </p>
        </div>
      )}
    </div>
  );
}
