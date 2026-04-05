function getPaystackSecretKey() {
  const secretKey = process.env.PAYSTACK_SECRET_KEY || '';
  if (!secretKey) {
    throw new Error('Missing PAYSTACK_SECRET_KEY');
  }
  return secretKey;
}

function getMetadataOrderId(metadata = {}) {
  if (!metadata || typeof metadata !== 'object') {
    return '';
  }

  const directOrderId = metadata.order_id || metadata.orderId || '';
  if (directOrderId) {
    return String(directOrderId).trim();
  }

  const customFields = Array.isArray(metadata.custom_fields) ? metadata.custom_fields : [];
  const orderField = customFields.find((field) => (
    field?.variable_name === 'order_id'
    || field?.variable_name === 'orderId'
    || field?.display_name === 'Order ID'
  ));

  return String(orderField?.value || '').trim();
}

function normalizePaystackAmount(amount) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount)) {
    return null;
  }

  return numericAmount / 100;
}

export async function verifyPaystackTransaction(reference) {
  const normalizedReference = String(reference || '').trim();
  if (!normalizedReference) {
    return {
      success: false,
      message: 'Missing reference',
      statusCode: 400,
    };
  }

  const response = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(normalizedReference)}`,
    {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${getPaystackSecretKey()}`,
        'Content-Type': 'application/json',
      },
    },
  );

  let payload = null;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const transaction = payload?.data || null;
  const gatewayStatus = String(transaction?.status || '').toLowerCase();
  const success = Boolean(payload?.status) && gatewayStatus === 'success';

  return {
    success,
    statusCode: response.ok ? 200 : response.status,
    message: transaction?.gateway_response || payload?.message || 'Unable to verify payment',
    status: transaction?.status || '',
    reference: transaction?.reference || normalizedReference,
    amount: normalizePaystackAmount(transaction?.amount),
    currency: transaction?.currency || '',
    channel: transaction?.channel || '',
    paidAt: transaction?.paid_at || null,
    metadata: transaction?.metadata || null,
    orderId: getMetadataOrderId(transaction?.metadata),
    raw: payload,
  };
}
