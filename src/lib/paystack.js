// Paystack V2 integration using @paystack/inline-js

let paystackConstructorPromise = null;

function loadPaystackConstructor() {
  if (!paystackConstructorPromise) {
    paystackConstructorPromise = import('@paystack/inline-js').then((module) => module.default);
  }

  return paystackConstructorPromise;
}

export async function preloadPaymentClient() {
  try {
    await loadPaystackConstructor();
  } catch {
    // Keep this silent so checkout can still render if preload fails.
  }
}

export async function initiatePayment({
  email,
  amount,
  reference,
  phone,
  metadata,
  channels,
  onSuccess,
  onCancel,
  onError,
}) {
  const PaystackPop = await loadPaystackConstructor();
  const popup = new PaystackPop();

  popup.newTransaction({
    key: process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY,
    email: email || 'customer@komiskenkey.com',
    amount: Math.round(amount * 100),
    currency: 'GHS',
    ref: reference,
    channels: Array.isArray(channels) && channels.length > 0 ? channels : ['mobile_money', 'card'],
    metadata: {
      custom_fields: [
        { display_name: 'Customer Name', variable_name: 'customer_name', value: metadata?.customerName || '' },
        { display_name: 'Phone', variable_name: 'phone', value: phone || '' },
        { display_name: 'Delivery Address', variable_name: 'delivery_address', value: metadata?.address || '' },
      ],
      order_id: metadata?.orderId || '',
    },
    onSuccess: (transaction) => {
      if (onSuccess) onSuccess(transaction);
    },
    onCancel: () => {
      if (onCancel) onCancel();
    },
    onError: (error) => {
      console.error('Paystack error:', error);
      if (onError) onError(error);
    },
  });
}

export function generateReference() {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `KOM-${timestamp}-${random}`.toUpperCase();
}
