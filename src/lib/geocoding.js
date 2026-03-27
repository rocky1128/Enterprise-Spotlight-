const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const RESTAURANT_ADDRESS_QUERY = '1st Oleander Street, Onion Ave, Accra, Ghana';
let restaurantLocationPromise = null;

function buildAddressLabel(result) {
  const address = result.address || {};
  const primary = [
    address.house_number && address.road ? `${address.house_number} ${address.road}` : '',
    !address.house_number ? address.road : '',
    address.suburb,
    address.neighbourhood,
    address.city || address.town || address.village,
  ].filter(Boolean);

  return primary.join(', ') || result.display_name;
}

export async function searchAddressSuggestions(query) {
  const trimmedQuery = query.trim();

  if (trimmedQuery.length < 3) {
    return [];
  }

  const params = new URLSearchParams({
    q: trimmedQuery,
    format: 'jsonv2',
    addressdetails: '1',
    limit: '5',
    countrycodes: 'gh',
  });

  const response = await fetch(`${NOMINATIM_BASE_URL}/search?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error('Address lookup failed');
  }

  const results = await response.json();

  return results.map((result) => ({
    id: result.place_id,
    label: buildAddressLabel(result),
    fullAddress: result.display_name,
    latitude: result.lat,
    longitude: result.lon,
  }));
}

export async function reverseGeocodeLocation(latitude, longitude) {
  const params = new URLSearchParams({
    lat: `${latitude}`,
    lon: `${longitude}`,
    format: 'jsonv2',
    addressdetails: '1',
  });

  const response = await fetch(`${NOMINATIM_BASE_URL}/reverse?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error('Could not read your current location');
  }

  const result = await response.json();

  return {
    label: buildAddressLabel(result),
    fullAddress: result.display_name,
    latitude: result.lat,
    longitude: result.lon,
  };
}

export async function getRestaurantLocation() {
  if (!restaurantLocationPromise) {
    restaurantLocationPromise = searchAddressSuggestions(RESTAURANT_ADDRESS_QUERY)
      .then((results) => results[0] || null)
      .catch(() => null);
  }

  return restaurantLocationPromise;
}
