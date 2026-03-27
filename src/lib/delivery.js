export const DELIVERY_ZONES = [
  {
    id: 'east-legon',
    name: 'East Legon',
    fee: 8,
    eta: '25-35 min',
    keywords: ['east legon', 'american house', 'shiashie', 'adjiringanor'],
  },
  {
    id: 'airport-osu',
    name: 'Airport / Osu',
    fee: 10,
    eta: '30-40 min',
    keywords: ['airport', 'osu', 'labone', 'cantonments', 'ridge'],
  },
  {
    id: 'madina-adenta',
    name: 'Madina / Adenta',
    fee: 12,
    eta: '35-50 min',
    keywords: ['madina', 'adenta', 'upsa', 'atomic', 'legon', 'okponglo'],
  },
  {
    id: 'spintex-tema-station',
    name: 'Spintex / Tema Station',
    fee: 14,
    eta: '40-55 min',
    keywords: ['spintex', 'tema station', 'teshie', 'nungua'],
  },
  {
    id: 'greater-accra',
    name: 'Greater Accra',
    fee: 15,
    eta: '45-60 min',
    keywords: [],
  },
];

export const DELIVERY_DISTANCE_BANDS = [
  { maxKm: 3, fee: 8, eta: '25-35 min' },
  { maxKm: 6, fee: 10, eta: '30-40 min' },
  { maxKm: 9, fee: 12, eta: '35-50 min' },
  { maxKm: 12, fee: 14, eta: '40-55 min' },
  { maxKm: Number.POSITIVE_INFINITY, fee: 15, eta: '45-60 min' },
];

export function normalizeAddress(value = '') {
  return value.trim().toLowerCase();
}

export function getZoneById(zoneId) {
  return DELIVERY_ZONES.find((zone) => zone.id === zoneId) || DELIVERY_ZONES[DELIVERY_ZONES.length - 1];
}

export function detectDeliveryZone(address = '') {
  const normalized = normalizeAddress(address);

  if (!normalized) {
    return DELIVERY_ZONES[0];
  }

  return DELIVERY_ZONES.find((zone) => zone.keywords.some((keyword) => normalized.includes(keyword))) || DELIVERY_ZONES[DELIVERY_ZONES.length - 1];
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

export function getFallbackDeliveryQuote(address = '') {
  const zone = detectDeliveryZone(address);

  return {
    fee: zone.fee,
    eta: zone.eta,
    label: zone.name,
    distanceKm: null,
    source: 'zone',
  };
}

export function getDeliveryQuote({ orderType, address, customerLocation, restaurantLocation }) {
  if (orderType !== 'delivery') {
    return {
      fee: 0,
      eta: '',
      label: 'Pickup',
      distanceKm: 0,
      source: 'pickup',
    };
  }

  const distanceKm = calculateDistanceKm(restaurantLocation, customerLocation);

  if (distanceKm !== null) {
    const band = getDeliveryBand(distanceKm);

    return {
      fee: band.fee,
      eta: band.eta,
      label: `${distanceKm.toFixed(1)} km away`,
      distanceKm,
      source: 'distance',
    };
  }

  return getFallbackDeliveryQuote(address);
}

export function calculateDeliveryFee({ orderType, address, customerLocation, restaurantLocation }) {
  return getDeliveryQuote({ orderType, address, customerLocation, restaurantLocation }).fee;
}
