export const DELIVERY_ZONES = [
  {
    id: 'east-legon',
    name: 'East Legon',
    fee: 15,
    eta: '25-35 min',
    keywords: ['east legon', 'american house', 'shiashie', 'adjiringanor'],
  },
  {
    id: 'airport-osu',
    name: 'Airport / Osu',
    fee: 20,
    eta: '30-40 min',
    keywords: ['airport', 'osu', 'labone', 'cantonments', 'ridge'],
  },
  {
    id: 'madina-adenta',
    name: 'Madina / Adenta',
    fee: 25,
    eta: '35-50 min',
    keywords: ['madina', 'adenta', 'upsa', 'atomic', 'legon', 'okponglo'],
  },
  {
    id: 'spintex-tema-station',
    name: 'Spintex / Tema Station',
    fee: 30,
    eta: '40-55 min',
    keywords: ['spintex', 'tema station', 'teshie', 'nungua'],
  },
  {
    id: 'greater-accra',
    name: 'Greater Accra',
    fee: 35,
    eta: '45-60 min',
    keywords: [],
  },
];

// Base fee of GHS 10 + GHS 2.50 per km, capped by band
export const DELIVERY_BASE_FEE = 10;
export const DELIVERY_PER_KM_RATE = 2.5;

export const DELIVERY_DISTANCE_BANDS = [
  { maxKm: 3, fee: 15, eta: '25-35 min' },
  { maxKm: 6, fee: 20, eta: '30-40 min' },
  { maxKm: 9, fee: 25, eta: '35-50 min' },
  { maxKm: 12, fee: 30, eta: '40-55 min' },
  { maxKm: 18, fee: 35, eta: '45-60 min' },
  { maxKm: 20, fee: 40, eta: '50-70 min' },
];

export const MAX_DELIVERY_DISTANCE_KM = 20;

const DEFAULT_ZONE = DELIVERY_ZONES[DELIVERY_ZONES.length - 1];

export function normalizeAddress(value = '') {
  return value.trim().toLowerCase();
}

export function getZoneById(zoneId) {
  return DELIVERY_ZONES.find((zone) => zone.id === zoneId) || DEFAULT_ZONE;
}

export function detectDeliveryZone(address = '') {
  const normalized = normalizeAddress(address);

  if (!normalized) {
    return DEFAULT_ZONE;
  }

  return DELIVERY_ZONES.find((zone) => zone.keywords.some((keyword) => normalized.includes(keyword))) || DEFAULT_ZONE;
}

function toRadians(value) {
  return (value * Math.PI) / 180;
}

export function calculateDistanceKm(from, to) {
  const fromLatitude = Number(from?.latitude);
  const fromLongitude = Number(from?.longitude);
  const toLatitude = Number(to?.latitude);
  const toLongitude = Number(to?.longitude);

  if ([fromLatitude, fromLongitude, toLatitude, toLongitude].some((value) => Number.isNaN(value))) {
    return null;
  }

  const earthRadiusKm = 6371;
  const deltaLatitude = toRadians(toLatitude - fromLatitude);
  const deltaLongitude = toRadians(toLongitude - fromLongitude);
  const latitudeOne = toRadians(fromLatitude);
  const latitudeTwo = toRadians(toLatitude);

  const a = (
    Math.sin(deltaLatitude / 2) ** 2
    + Math.cos(latitudeOne) * Math.cos(latitudeTwo) * Math.sin(deltaLongitude / 2) ** 2
  );

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getDeliveryBand(distanceKm) {
  return DELIVERY_DISTANCE_BANDS.find((band) => distanceKm <= band.maxKm) || DELIVERY_DISTANCE_BANDS[DELIVERY_DISTANCE_BANDS.length - 1];
}

function createPickupQuote() {
  return {
    fee: 0,
    eta: '',
    label: 'Pickup',
    distanceKm: 0,
    durationMinutes: 0,
    source: 'pickup',
    method: 'pickup',
    confidence: 'confirmed',
    deliveryAvailable: true,
    restrictionReason: null,
    restrictionMessage: '',
  };
}

function createPendingDeliveryQuote() {
  return {
    fee: 0,
    eta: '',
    label: 'Add delivery address',
    distanceKm: null,
    durationMinutes: null,
    source: 'pending',
    method: 'pending',
    confidence: 'pending',
    deliveryAvailable: null,
    restrictionReason: null,
    restrictionMessage: '',
  };
}

function createOutOfRangeQuote(distanceKm, options = {}) {
  const durationMinutes = Number(options.durationMinutes);
  const method = options.method || 'straight_line';
  const isRouteQuote = method === 'route';

  return {
    fee: 0,
    eta: '',
    label: isRouteQuote ? `${distanceKm.toFixed(1)} km route` : `${distanceKm.toFixed(1)} km away`,
    distanceKm,
    durationMinutes: Number.isFinite(durationMinutes) ? durationMinutes : null,
    source: isRouteQuote ? 'route' : 'distance',
    method,
    confidence: isRouteQuote ? 'confirmed' : 'estimate',
    deliveryAvailable: false,
    restrictionReason: 'distance_limit',
    restrictionMessage: `Delivery is only available within ${MAX_DELIVERY_DISTANCE_KM} km of the restaurant. Please choose pickup instead.`,
  };
}

function roundUpToNearestFive(value) {
  return Math.ceil(value / 5) * 5;
}

function buildEtaWindow(durationMinutes, fallbackEta) {
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    return fallbackEta;
  }

  const adjustedMinutes = Math.max(20, Math.round(durationMinutes * 1.2));
  const start = roundUpToNearestFive(Math.max(15, adjustedMinutes - 5));
  const end = roundUpToNearestFive(Math.max(start + 5, adjustedMinutes + 5));

  return `${start}-${end} min`;
}

export function buildDeliveryQuoteFromDistance(distanceKm, options = {}) {
  if (distanceKm > MAX_DELIVERY_DISTANCE_KM) {
    return createOutOfRangeQuote(distanceKm, options);
  }

  const band = getDeliveryBand(distanceKm);
  const durationMinutes = Number(options.durationMinutes);
  const method = options.method || 'straight_line';
  const isRouteQuote = method === 'route';

  // For route-based quotes use precise per-km calculation, clamped to band range
  let fee;
  if (isRouteQuote) {
    const calculatedFee = Math.round(DELIVERY_BASE_FEE + (distanceKm * DELIVERY_PER_KM_RATE));
    fee = Math.max(DELIVERY_DISTANCE_BANDS[0].fee, Math.min(calculatedFee, band.fee));
  } else {
    fee = band.fee;
  }

  return {
    fee,
    eta: buildEtaWindow(durationMinutes, band.eta),
    label: isRouteQuote ? `${distanceKm.toFixed(1)} km route` : `${distanceKm.toFixed(1)} km away`,
    distanceKm,
    durationMinutes: Number.isFinite(durationMinutes) ? durationMinutes : null,
    source: isRouteQuote ? 'route' : 'distance',
    method,
    confidence: isRouteQuote ? 'confirmed' : 'estimate',
    deliveryAvailable: true,
    restrictionReason: null,
    restrictionMessage: '',
  };
}

export function getFallbackDeliveryQuote(address = '') {
  const normalizedAddress = normalizeAddress(address);

  if (!normalizedAddress) {
    return createPendingDeliveryQuote();
  }

  const zone = detectDeliveryZone(address);

  return {
    fee: zone.fee,
    eta: zone.eta,
    label: zone.name,
    distanceKm: null,
    durationMinutes: null,
    source: 'zone',
    method: 'keyword',
    confidence: 'estimate',
    deliveryAvailable: null,
    restrictionReason: null,
    restrictionMessage: '',
  };
}

export function getDeliveryQuote({ orderType, address, customerLocation, restaurantLocation }) {
  if (orderType !== 'delivery') {
    return createPickupQuote();
  }

  const straightLineKm = calculateDistanceKm(restaurantLocation, customerLocation);

  if (straightLineKm !== null) {
    // Apply 1.3x road-distance adjustment factor for straight-line estimates
    const estimatedRoadKm = straightLineKm * 1.3;
    return buildDeliveryQuoteFromDistance(estimatedRoadKm);
  }

  return getFallbackDeliveryQuote(address);
}

export function getDeliveryQuoteFromRoute({ orderType, address, routeDistanceKm, routeDurationMinutes = null }) {
  if (orderType !== 'delivery') {
    return createPickupQuote();
  }

  const numericDistance = Number(routeDistanceKm);

  if (Number.isFinite(numericDistance) && numericDistance >= 0) {
    return buildDeliveryQuoteFromDistance(numericDistance, {
      durationMinutes: routeDurationMinutes,
      method: 'route',
    });
  }

  return getFallbackDeliveryQuote(address);
}

export function calculateDeliveryFee({ orderType, address, customerLocation, restaurantLocation }) {
  return getDeliveryQuote({ orderType, address, customerLocation, restaurantLocation }).fee;
}
