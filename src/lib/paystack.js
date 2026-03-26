// Paystack V2 integration using @paystack/inline-js

/**
 * Initiate Paystack payment using the V2 API (newTransaction)
 */
export async function initiatePayment({ email, amount, reference, phone, metadata, onSuccess, onCancel, onError }) {
  // Dynamic import to avoid SSR issues
  const PaystackPop = (await import('@paystack/inline-js')).default;
  const popup = new PaystackPop();

  popup.newTransaction({
    key: process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY,
    email: email || 'customer@komiskenkey.com',
    amount: Math.round(amount * 100), // Convert GHS to pesewas
    currency: 'GHS',
    ref: reference,
    channels: ['mobile_money', 'card', 'bank'],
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

/**
 * Generate a unique payment reference
 */
export function generateReference() {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `KOM-${timestamp}-${random}`.toUpperCase();
}
