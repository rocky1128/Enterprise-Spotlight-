function buildHeaders(accessToken, includeJson = false) {
  const headers = {};

  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  return headers;
}

async function readJson(response, fallbackMessage) {
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || fallbackMessage);
  }

  return data;
}

function buildOrderQueryParams(options = {}) {
  const searchParams = new URLSearchParams();

  // Prefer secure token over phone
  if (options.orderAccessToken) {
    searchParams.set('token', options.orderAccessToken);
  } else if (options.phone) {
    searchParams.set('phone', options.phone);
  }

  return searchParams;
}

function normalizeConfirmPaymentOptions(accessOrOptions) {
  if (accessOrOptions && typeof accessOrOptions === 'object') {
    return {
      accessToken: accessOrOptions.accessToken || '',
      orderAccessToken: accessOrOptions.orderAccessToken || '',
      phone: accessOrOptions.phone || '',
    };
  }

  return {
    accessToken: accessOrOptions || '',
    orderAccessToken: '',
    phone: '',
  };
}

export async function createOrder(payload, accessToken) {
  const response = await fetch('/api/orders', {
    method: 'POST',
    headers: buildHeaders(accessToken, true),
    body: JSON.stringify(payload),
  });

  const data = await readJson(response, 'Failed to create order');
  return { order: data.order, orderAccessToken: data.orderAccessToken || null };
}

export async function confirmOrderPayment(orderId, paymentReference, paymentAmount = null, accessOrOptions, paymentMethod = null) {
  const options = normalizeConfirmPaymentOptions(accessOrOptions);
  const query = buildOrderQueryParams(options).toString();
  const response = await fetch(`/api/orders/${orderId}/confirm-payment${query ? `?${query}` : ''}`, {
    method: 'POST',
    headers: buildHeaders(options.accessToken, true),
    body: JSON.stringify({
      paymentReference,
      paymentAmount,
      paymentMethod,
    }),
  });

  const data = await readJson(response, 'Failed to confirm payment');
  return data.order;
}

export async function getMyOrders(accessToken) {
  const response = await fetch('/api/orders', {
    headers: buildHeaders(accessToken),
    cache: 'no-store',
  });

  const data = await readJson(response, 'Failed to load orders');
  return data.orders || [];
}

export async function getOrderById(orderId, options = {}) {
  const searchParams = buildOrderQueryParams(options);
  const query = searchParams.toString();
  const response = await fetch(`/api/orders/${orderId}${query ? `?${query}` : ''}`, {
    headers: buildHeaders(options.accessToken),
    cache: 'no-store',
  });

  if (response.status === 404) {
    return null;
  }

  const data = await readJson(response, 'Failed to load order');
  return data.order ?? null;
}

export async function getOrderTracking(orderId, options = {}) {
  const searchParams = buildOrderQueryParams(options);
  const query = searchParams.toString();
  const response = await fetch(`/api/orders/${orderId}/tracking${query ? `?${query}` : ''}`, {
    headers: buildHeaders(options.accessToken),
    cache: 'no-store',
  });

  if (response.status === 404) {
    return null;
  }

  return readJson(response, 'Failed to load live tracking');
}

export async function submitOrderRatings(orderId, payload, options = {}) {
  const searchParams = buildOrderQueryParams(options);
  const query = searchParams.toString();
  const response = await fetch(`/api/orders/${orderId}${query ? `?${query}` : ''}`, {
    method: 'PATCH',
    headers: buildHeaders(options.accessToken, true),
    body: JSON.stringify(payload),
  });

  const data = await readJson(response, 'Failed to save your feedback');
  return data.order ?? null;
}
