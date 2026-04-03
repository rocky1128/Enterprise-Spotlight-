'use client';

import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { detectDeliveryZone, getDeliveryQuote } from '../lib/delivery';
import { getRestaurantLocation } from '../lib/geocoding';
import { getAvailableScheduleSlots, getOrderingAvailability } from '../lib/scheduling';

const CartContext = createContext();

const CART_STORAGE_KEY = 'komis_cart';
const CHECKOUT_STORAGE_KEY = 'komis_checkout';
const PREFERENCES_STORAGE_KEY = 'komis_preferences';

function createStorageKey(baseKey, userId) {
  return `${baseKey}_${userId || 'guest'}`;
}

function hasCoordinates(location = {}) {
  return location.latitude !== undefined
    && location.longitude !== undefined
    && location.latitude !== null
    && location.longitude !== null
    && `${location.latitude}` !== ''
    && `${location.longitude}` !== '';
}

const defaultCustomerInfo = {
  name: '',
  phone: '',
  address: '',
  latitude: '',
  longitude: '',
  locationConfirmed: false,
  locationSource: '',
  locationAccuracy: null,
  notes: '',
};

const PACKAGING_OPTIONS = [
  { key: 'rubber', label: 'Rubber Bag', unitPrice: 0 },
  { key: 'paper', label: 'Paper Bag', unitPrice: 5 },
];

const defaultPackaging = {
  type: 'rubber',
  quantity: 1,
};

const defaultSchedule = {
  type: 'asap',
  slot: '',
};

const defaultDetectedLocation = null;

export function CartProvider({ children }) {
  const { user, accessToken } = useAuth();
  const [items, setItems] = useState([]);
  const [orderType, setOrderType] = useState('delivery');
  const [customerInfo, setCustomerInfo] = useState(defaultCustomerInfo);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [favoriteItems, setFavoriteItems] = useState([]);
  const [savedMeals, setSavedMeals] = useState([]);
  const [detectedLocation, setDetectedLocationState] = useState(defaultDetectedLocation);
  const [restaurantLocation, setRestaurantLocation] = useState(null);
  const [routeDeliveryQuote, setRouteDeliveryQuote] = useState(null);
  const [deliveryRoute, setDeliveryRoute] = useState(null);
  const [isResolvingDeliveryQuote, setIsResolvingDeliveryQuote] = useState(false);
  const [schedule, setSchedule] = useState(defaultSchedule);
  const [packaging, setPackagingState] = useState(defaultPackaging);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const userId = user?.id || 'guest';

  useEffect(() => {
    try {
      const savedCart = localStorage.getItem(createStorageKey(CART_STORAGE_KEY, userId));
      const savedCheckout = localStorage.getItem(createStorageKey(CHECKOUT_STORAGE_KEY, userId));
      const savedPreferences = localStorage.getItem(createStorageKey(PREFERENCES_STORAGE_KEY, userId));

      setItems(savedCart ? JSON.parse(savedCart) : []);

      if (savedCheckout) {
        const parsedCheckout = JSON.parse(savedCheckout);
        setOrderType(parsedCheckout.orderType || 'delivery');
        setCustomerInfo(parsedCheckout.customerInfo || defaultCustomerInfo);
        setSelectedAddressId(parsedCheckout.selectedAddressId || null);
        setSchedule(parsedCheckout.schedule || defaultSchedule);
        setPackagingState(parsedCheckout.packaging || defaultPackaging);
      } else {
        setOrderType('delivery');
        setCustomerInfo(defaultCustomerInfo);
        setSelectedAddressId(null);
        setSchedule(defaultSchedule);
        setPackagingState(defaultPackaging);
      }

      if (savedPreferences) {
        const parsedPreferences = JSON.parse(savedPreferences);
        setFavoriteItems(parsedPreferences.favoriteItems || []);
        setSavedMeals(parsedPreferences.savedMeals || []);
        setSavedAddresses(parsedPreferences.savedAddresses || []);
        setDetectedLocation(parsedPreferences.detectedLocation || defaultDetectedLocation);
      } else {
        setFavoriteItems([]);
        setSavedMeals([]);
        setSavedAddresses([]);
        setDetectedLocation(defaultDetectedLocation);
      }
    } catch {
      setItems([]);
      setOrderType('delivery');
      setCustomerInfo(defaultCustomerInfo);
      setSelectedAddressId(null);
      setFavoriteItems([]);
      setSavedMeals([]);
      setSavedAddresses([]);
      setDetectedLocation(defaultDetectedLocation);
      setSchedule(defaultSchedule);
      setPackagingState(defaultPackaging);
    } finally {
      setHydrated(true);
    }
  }, [userId]);

  useEffect(() => {
    let isMounted = true;

    getRestaurantLocation().then((location) => {
      if (isMounted && location) {
        setRestaurantLocation(location);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!accessToken) return undefined;
    let isMounted = true;

    fetch('/api/saved-addresses', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isMounted && data?.addresses) {
          setSavedAddresses(data.addresses);
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [accessToken]);

  useEffect(() => {
    setRouteDeliveryQuote(null);
    setDeliveryRoute(null);

    if (orderType !== 'delivery' || !customerInfo.latitude || !customerInfo.longitude) {
      setIsResolvingDeliveryQuote(false);
      return undefined;
    }

    let isMounted = true;
    setIsResolvingDeliveryQuote(true);

    fetch('/api/delivery-quote', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        orderType,
        address: customerInfo.address,
        customerLocation: {
          latitude: customerInfo.latitude,
          longitude: customerInfo.longitude,
        },
      }),
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error('Could not resolve delivery route');
        }

        const data = await response.json();

        if (isMounted) {
          if (data?.quote?.source === 'route') {
            setRouteDeliveryQuote(data.quote);
          }

          setDeliveryRoute(data?.route || null);
        }
      })
      .catch(() => {
        if (isMounted) {
          setRouteDeliveryQuote(null);
          setDeliveryRoute(null);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsResolvingDeliveryQuote(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [orderType, customerInfo.address, customerInfo.latitude, customerInfo.longitude]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(createStorageKey(CART_STORAGE_KEY, userId), JSON.stringify(items));
  }, [hydrated, items, userId]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(createStorageKey(CHECKOUT_STORAGE_KEY, userId), JSON.stringify({
      orderType,
      customerInfo,
      selectedAddressId,
      schedule,
      packaging,
    }));
  }, [hydrated, orderType, customerInfo, selectedAddressId, schedule, packaging, userId]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(createStorageKey(PREFERENCES_STORAGE_KEY, userId), JSON.stringify({
      favoriteItems,
      savedMeals,
      savedAddresses,
      detectedLocation,
    }));
  }, [hydrated, favoriteItems, savedMeals, savedAddresses, detectedLocation, userId]);

  const addItem = useCallback((item) => {
    setItems((previousItems) => {
      const existing = previousItems.find((currentItem) => currentItem.name === item.name);

      if (existing) {
        return previousItems.map((currentItem) => (
          currentItem.name === item.name
            ? { ...currentItem, quantity: currentItem.quantity + 1 }
            : currentItem
        ));
      }

      return [...previousItems, { ...item, quantity: 1 }];
    });
  }, []);

  const addItems = useCallback((nextItems) => {
    setItems((previousItems) => {
      const merged = [...previousItems];

      nextItems.forEach((nextItem) => {
        const existingIndex = merged.findIndex((currentItem) => currentItem.name === nextItem.name);

        if (existingIndex >= 0) {
          merged[existingIndex] = {
            ...merged[existingIndex],
            quantity: merged[existingIndex].quantity + nextItem.quantity,
          };
        } else {
          merged.push({ ...nextItem });
        }
      });

      return merged;
    });
  }, []);

  const removeItem = useCallback((name) => {
    setItems((previousItems) => previousItems.filter((item) => item.name !== name));
  }, []);

  const updateQuantity = useCallback((name, quantity) => {
    if (quantity <= 0) {
      setItems((previousItems) => previousItems.filter((item) => item.name !== name));
      return;
    }

    setItems((previousItems) => previousItems.map((item) => (
      item.name === name ? { ...item, quantity } : item
    )));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    localStorage.removeItem(createStorageKey(CART_STORAGE_KEY, userId));
  }, [userId]);

  const toggleFavorite = useCallback((itemName) => {
    setFavoriteItems((previousItems) => (
      previousItems.includes(itemName)
        ? previousItems.filter((name) => name !== itemName)
        : [...previousItems, itemName]
    ));
  }, []);

  const saveCurrentCartAsMeal = useCallback((name) => {
    const trimmedName = name.trim();

    if (!trimmedName || items.length === 0) {
      return null;
    }

    const meal = {
      id: `${Date.now()}`,
      name: trimmedName,
      items: items.map((item) => ({ ...item })),
      total: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
      createdAt: new Date().toISOString(),
    };

    setSavedMeals((previousMeals) => [meal, ...previousMeals.filter((currentMeal) => currentMeal.name !== trimmedName)].slice(0, 8));
    return meal;
  }, [items]);

  const removeSavedMeal = useCallback((mealId) => {
    setSavedMeals((previousMeals) => previousMeals.filter((meal) => meal.id !== mealId));
  }, []);

  const applySavedMeal = useCallback((meal) => {
    if (!meal?.items?.length) return;
    addItems(meal.items);
  }, [addItems]);

  const saveAddress = useCallback(async ({ label, address, latitude = '', longitude = '' }) => {
    const trimmedLabel = label.trim();
    const trimmedAddress = address.trim();

    if (!trimmedLabel || !trimmedAddress) {
      return null;
    }

    const zone = detectDeliveryZone(trimmedAddress);

    if (accessToken) {
      const response = await fetch('/api/saved-addresses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          label: trimmedLabel,
          address: trimmedAddress,
          latitude,
          longitude,
          zoneId: zone.id,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Could not save address');
      }

      const nextAddress = data.address;
      setSelectedAddressId(nextAddress.id);
      setCustomerInfo((currentInfo) => ({
        ...currentInfo,
        address: trimmedAddress,
        latitude,
        longitude,
        locationConfirmed: hasCoordinates({ latitude, longitude }),
        locationSource: hasCoordinates({ latitude, longitude }) ? 'saved_address' : '',
        locationAccuracy: null,
      }));
      setSavedAddresses((previousAddresses) => [nextAddress, ...previousAddresses].slice(0, 3));
      return nextAddress;
    }

    const nextAddress = {
      id: `${Date.now()}`,
      label: trimmedLabel,
      address: trimmedAddress,
      latitude,
      longitude,
      zoneId: zone.id,
    };

    setSelectedAddressId(nextAddress.id);
    setCustomerInfo((currentInfo) => ({
      ...currentInfo,
      address: trimmedAddress,
      latitude,
      longitude,
      locationConfirmed: hasCoordinates({ latitude, longitude }),
      locationSource: hasCoordinates({ latitude, longitude }) ? 'saved_address' : '',
      locationAccuracy: null,
    }));
    setSavedAddresses((previousAddresses) => [nextAddress, ...previousAddresses].slice(0, 6));
    return nextAddress;
  }, [accessToken]);

  const removeSavedAddress = useCallback((addressId) => {
    setSavedAddresses((previousAddresses) => previousAddresses.filter((address) => address.id !== addressId));
    setSelectedAddressId((currentId) => (currentId === addressId ? null : currentId));

    if (accessToken) {
      fetch(`/api/saved-addresses?id=${encodeURIComponent(addressId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      }).catch(() => {});
    }
  }, [accessToken]);

  const applySavedAddress = useCallback((addressId) => {
    const nextAddress = savedAddresses.find((address) => address.id === addressId);

    if (!nextAddress) return;

    const confirmed = hasCoordinates(nextAddress);

    setSelectedAddressId(nextAddress.id);
    setCustomerInfo((currentInfo) => ({
      ...currentInfo,
      address: nextAddress.address,
      latitude: nextAddress.latitude || '',
      longitude: nextAddress.longitude || '',
      locationConfirmed: confirmed,
      locationSource: confirmed ? 'saved_address' : '',
      locationAccuracy: null,
    }));
  }, [savedAddresses]);

  const updateCustomerAddress = useCallback((address, location = {}, options = {}) => {
    const hasExactCoordinates = hasCoordinates(location);

    setSelectedAddressId(null);
    setCustomerInfo((currentInfo) => ({
      ...currentInfo,
      address,
      latitude: location.latitude || '',
      longitude: location.longitude || '',
      locationConfirmed: Boolean(options.confirmed) && hasExactCoordinates,
      locationSource: hasExactCoordinates ? (options.source || '') : '',
      locationAccuracy: Number.isFinite(Number(options.accuracy)) ? Number(options.accuracy) : null,
    }));
  }, []);

  const setDetectedLocation = useCallback((location) => {
    if (!location?.fullAddress && !location?.label) {
      setDetectedLocationState(defaultDetectedLocation);
      return;
    }

    setDetectedLocationState({
      label: location.label || location.fullAddress,
      fullAddress: location.fullAddress || location.label,
      latitude: location.latitude || '',
      longitude: location.longitude || '',
      accuracy: location.accuracy ?? null,
    });
  }, []);

  const useDetectedLocationAsAddress = useCallback(() => {
    if (!detectedLocation?.fullAddress) {
      return;
    }

    setSelectedAddressId(null);
    setCustomerInfo((currentInfo) => ({
      ...currentInfo,
      address: detectedLocation.fullAddress,
      latitude: detectedLocation.latitude || '',
      longitude: detectedLocation.longitude || '',
      locationConfirmed: false,
      locationSource: hasCoordinates(detectedLocation) ? 'current_location' : '',
      locationAccuracy: detectedLocation.accuracy ?? null,
    }));
  }, [detectedLocation]);

  const clearDetectedLocation = useCallback(() => {
    setDetectedLocationState(defaultDetectedLocation);
  }, []);

  const setPackaging = useCallback((update) => {
    setPackagingState((current) => {
      const next = typeof update === 'function' ? update(current) : { ...current, ...update };
      return next;
    });
  }, []);

  const selectedAddress = savedAddresses.find((address) => address.id === selectedAddressId) || null;
  const customerLocation = customerInfo.latitude && customerInfo.longitude
    ? { latitude: customerInfo.latitude, longitude: customerInfo.longitude }
    : null;
  const orderingAvailability = getOrderingAvailability();
  const scheduleSlots = getAvailableScheduleSlots();
  const defaultScheduleSlot = scheduleSlots[0]?.value || '';
  const baseDeliveryQuote = getDeliveryQuote({
    orderType,
    address: customerInfo.address,
    customerLocation,
    restaurantLocation,
  });
  const deliveryQuote = routeDeliveryQuote || baseDeliveryQuote;
  const deliveryZone = {
    name: deliveryQuote.label,
    eta: deliveryQuote.eta,
    source: deliveryQuote.source,
    distanceKm: deliveryQuote.distanceKm,
    confidence: deliveryQuote.confidence,
    method: deliveryQuote.method,
    deliveryAvailable: deliveryQuote.deliveryAvailable,
    restrictionReason: deliveryQuote.restrictionReason,
    restrictionMessage: deliveryQuote.restrictionMessage,
  };
  const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const deliveryFee = deliveryQuote.fee;
  const packagingOption = PACKAGING_OPTIONS.find((opt) => opt.key === packaging.type) || PACKAGING_OPTIONS[0];
  const packagingQuantity = 1;
  const packagingCost = packagingOption.unitPrice;
  const total = subtotal + deliveryFee + packagingCost;

  useEffect(() => {
    if (!hydrated || !defaultScheduleSlot) return;

    if (orderingAvailability.requiresScheduling && (schedule.type !== 'slot' || !schedule.slot)) {
      setSchedule({ type: 'slot', slot: schedule.slot || defaultScheduleSlot });
      return;
    }

    // If scheduling is no longer required (restaurant is now open) but the type was
    // auto-forced to 'slot' while it was closed, reset back to ASAP.
    if (!orderingAvailability.requiresScheduling && schedule.type === 'slot') {
      const slotIsPast = schedule.slot && new Date(schedule.slot) < new Date();
      if (slotIsPast) {
        setSchedule({ type: 'asap', slot: '' });
        return;
      }
    }

    if (schedule.type === 'slot' && !schedule.slot) {
      setSchedule((currentSchedule) => ({ ...currentSchedule, slot: defaultScheduleSlot }));
    }
  }, [defaultScheduleSlot, hydrated, orderingAvailability.requiresScheduling, schedule.slot, schedule.type]);

  useEffect(() => {
    if (orderType === 'delivery' && deliveryQuote.deliveryAvailable === false) {
      setOrderType('pickup');
    }
  }, [deliveryQuote.deliveryAvailable, orderType]);

  return (
    <CartContext.Provider value={{
      items,
      addItem,
      addItems,
      removeItem,
      updateQuantity,
      clearCart,
      totalItems,
      subtotal,
      total,
      deliveryFee,
      orderType,
      setOrderType,
      customerInfo,
      setCustomerInfo,
      updateCustomerAddress,
      savedAddresses,
      saveAddress,
      removeSavedAddress,
      applySavedAddress,
      selectedAddressId,
      selectedAddress,
      restaurantLocation,
      deliveryQuote,
      deliveryRoute,
      isResolvingDeliveryQuote,
      detectedLocation,
      setDetectedLocation,
      useDetectedLocationAsAddress,
      clearDetectedLocation,
      deliveryZone,
      orderingAvailability,
      scheduleSlots,
      schedule,
      setSchedule,
      packaging,
      setPackaging,
      packagingCost,
      packagingQuantity,
      packagingOptions: PACKAGING_OPTIONS,
      favoriteItems,
      toggleFavorite,
      savedMeals,
      saveCurrentCartAsMeal,
      removeSavedMeal,
      applySavedMeal,
      isCartOpen,
      setIsCartOpen,
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
