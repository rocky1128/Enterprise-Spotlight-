'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import MenuCard from '../components/MenuCard';
import CategoryFilter from '../components/CategoryFilter';
import SearchBar from '../components/SearchBar';
import LocationMapPicker from '../components/LocationMapPicker';
import { getAllItems, formatPrice } from '../lib/menu-data';
import { useCart } from '../context/CartContext';
import { reverseGeocodeLocation } from '../lib/geocoding';

const TESTIMONIALS = [
  {
    text: 'The kenkey was fresh and perfectly prepared. Delivery was quick and the packaging kept everything warm. Will definitely order again!',
    name: 'Ama Serwaa',
    area: 'East Legon',
  },
  {
    text: 'Best kenkey in Accra hands down. The grilled chicken is always on point. Love that I can order online and pay with MoMo.',
    name: 'Kwame Mensah',
    area: 'Madina',
  },
  {
    text: 'I order for the whole office every Friday. The portions are generous, prices are fair, and it always arrives on time. Highly recommend!',
    name: 'Efya Boateng',
    area: 'Osu',
  },
  {
    text: 'Finally a restaurant that does online ordering properly. The app is easy to use and the food quality is consistently excellent.',
    name: 'Kojo Asante',
    area: 'Airport',
  },
];

function useStoreStatus() {
  const [status, setStatus] = useState({ isOpen: true, message: '' });

  useEffect(() => {
    const check = () => {
      const now = new Date();
      const day = now.getDay();
      const hour = now.getHours();
      const minute = now.getMinutes();
      const time = hour + minute / 60;

      if (day === 0) {
        setStatus({ isOpen: false, message: 'Back Monday at 9:00 AM' });
      } else if (time < 9) {
        setStatus({ isOpen: false, message: 'Back today at 9:00 AM' });
      } else if (time >= 17) {
        if (day === 6) {
          setStatus({ isOpen: false, message: 'Back Monday at 9:00 AM' });
        } else {
          setStatus({ isOpen: false, message: 'Back tomorrow at 9:00 AM' });
        }
      } else {
        const closingIn = 17 - time;
        if (closingIn <= 1) {
          setStatus({ isOpen: true, message: `Closing soon (${Math.round(closingIn * 60)} min)` });
        } else {
          setStatus({ isOpen: true, message: 'Order and pay online' });
        }
      }
    };

    check();
    const interval = setInterval(check, 60000);
    return () => clearInterval(interval);
  }, []);

  return status;
}

export default function MenuPage() {
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const menuSectionRef = useRef(null);
  const {
    totalItems,
    total,
    favoriteItems,
    savedMeals,
    applySavedMeal,
    setOrderType,
    customerInfo,
    updateCustomerAddress,
    detectedLocation,
    setDetectedLocation,
    restaurantLocation,
  } = useCart();
  const allItems = useMemo(() => getAllItems(), []);
  const storeStatus = useStoreStatus();

  const filtered = useMemo(() => {
    let result = allItems;

    if (category !== 'all') {
      result = result.filter((item) => item.category === category);
    }

    if (search.trim()) {
      const query = search.toLowerCase();
      result = result.filter((item) => (
        item.name.toLowerCase().includes(query) ||
        (item.description && item.description.toLowerCase().includes(query))
      ));
    }

    return result;
  }, [allItems, category, search]);

  const favoriteMenuItems = useMemo(
    () => allItems.filter((item) => favoriteItems.includes(item.name)).slice(0, 4),
    [allItems, favoriteItems],
  );

  const scrollToMenu = () => {
    menuSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleOrderNow = () => {
    setOrderType('delivery');
    scrollToMenu();
  };

  const handleUseCurrentLocation = async () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Location is not available on this device.');
      return;
    }

    setIsLocating(true);
    setLocationError('');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const location = await reverseGeocodeLocation(position.coords.latitude, position.coords.longitude);
          setDetectedLocation(location);
          updateCustomerAddress(location.fullAddress || location.label, {
            latitude: location.latitude,
            longitude: location.longitude,
          });
        } catch (error) {
          setLocationError(error.message || 'We could not detect your location.');
        } finally {
          setIsLocating(false);
        }
      },
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? 'Please allow location access to continue.'
          : 'We could not read your current location.';

        setLocationError(message);
        setIsLocating(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000,
      },
    );
  };

  const activeDeliveryAddress = customerInfo.address || detectedLocation?.fullAddress || '';
  const activeDeliveryLabel = (
    detectedLocation?.fullAddress
    && activeDeliveryAddress
    && detectedLocation.fullAddress === activeDeliveryAddress
  )
    ? detectedLocation.label
    : activeDeliveryAddress;

  return (
    <div className="pb-4">
      {!storeStatus.isOpen && (
        <div className="bg-[#2F313F] text-white">
          <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center justify-center gap-3 text-xs font-medium">
            <svg className="w-3.5 h-3.5 text-[#FF9500]" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-[#FF9500]">We&apos;re currently closed</span>
            <span className="text-white/30">|</span>
            <span className="text-white/70">{storeStatus.message}</span>
            <span className="text-white/30">|</span>
            <span className="text-[#34C759]">Pre-orders welcome</span>
          </div>
        </div>
      )}

      <div className="bg-[#1A1A2E] text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(52,199,89,0.22),_transparent_35%),radial-gradient(circle_at_bottom_left,_rgba(255,149,0,0.18),_transparent_30%)]" />
        <div className="max-w-6xl mx-auto px-4 py-8 md:py-14 relative">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className={`w-2 h-2 rounded-full ${storeStatus.isOpen ? 'bg-[#34C759] animate-pulse' : 'bg-[#FF9500]'}`} />
            <span className={`text-xs font-medium ${storeStatus.isOpen ? 'text-[#34C759]' : 'text-[#FF9500]'}`}>
              {storeStatus.isOpen ? 'Open now' : 'Closed'}
            </span>
            <span className="text-white/20 text-xs mx-1">|</span>
            <span className="text-xs text-[#8E8E93]">{storeStatus.message}</span>
          </div>

          <div className="mb-5 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#8E8E93]">Delivery location</p>
                {activeDeliveryAddress ? (
                  <>
                    <p className="text-sm font-semibold text-white truncate">{activeDeliveryLabel}</p>
                    <p className="text-xs text-white/60 truncate">Using your current delivery address.</p>
                  </>
                ) : (
                  <p className="text-sm text-white/80">Use your current location to fill your delivery address faster.</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={isLocating}
                  className="rounded-xl bg-[#34C759] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2AA84A] disabled:opacity-60"
                >
                  {isLocating ? 'Locating...' : activeDeliveryAddress ? 'Update location' : 'Use my location'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsMapPickerOpen(true)}
                  className="text-sm font-semibold text-white/80 transition-colors hover:text-white"
                >
                  Choose exact spot
                </button>
              </div>
            </div>

            {locationError && (
              <p className="mt-2 text-xs text-[#FFB4AE]">{locationError}</p>
            )}
          </div>

          <div>
            <div>
              <h1 className="text-3xl md:text-5xl font-bold leading-tight text-balance">
                Craving kenkey? We&apos;ve got you covered.
              </h1>
              <p className="mt-3 text-[#B6B8C5] text-sm md:text-base max-w-xl leading-relaxed">
                Order in minutes and enjoy fresh, tasty meals, delivered to you or ready for pickup.
              </p>
              <div className="flex flex-wrap gap-3 mt-6">
                <button onClick={handleOrderNow} className="btn-green">
                  Order Now
                </button>
                <Link href="/track" className="btn-outline !bg-white/10 !border-white/10 !text-white hover:!bg-white/15">
                  Track Order
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {(favoriteMenuItems.length > 0 || savedMeals.length > 0) && (
        <div className="max-w-6xl mx-auto px-4 pt-6">
          <div className="bg-white rounded-[28px] p-5 shadow-sm border border-[#EEF0F2]">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <p className="text-xs font-semibold text-[#34C759] uppercase tracking-[0.2em]">Personalized shortcuts</p>
                <h2 className="text-xl font-bold text-[#1A1A2E] mt-1">Pick up where you left off</h2>
              </div>
              <Link href="/profile" className="text-sm font-semibold text-[#34C759]">Manage in profile</Link>
            </div>

            {savedMeals.length > 0 && (
              <div className="mb-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-[#1A1A2E]">Saved meals</h3>
                  <span className="text-xs text-[#8E8E93]">Restaurant-style reorder shortcuts</span>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  {savedMeals.slice(0, 3).map((meal) => (
                    <div key={meal.id} className="rounded-2xl bg-[#F7F8F9] p-4 border border-[#EEF0F2]">
                      <p className="text-sm font-semibold text-[#1A1A2E]">{meal.name}</p>
                      <p className="text-xs text-[#8E8E93] mt-1 line-clamp-2">
                        {meal.items.map((item) => `${item.quantity}x ${item.name}`).join(', ')}
                      </p>
                      <div className="flex items-center justify-between mt-4">
                        <span className="text-sm font-bold text-[#1A1A2E]">{formatPrice(meal.total)}</span>
                        <button onClick={() => applySavedMeal(meal)} className="btn-green !px-4 !py-2.5 !text-xs">
                          Add meal
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {favoriteMenuItems.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-[#1A1A2E]">Favorite items</h3>
                  <span className="text-xs text-[#8E8E93]">Pinned from the menu for faster ordering</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {favoriteMenuItems.map((item) => (
                    <MenuCard key={item.name} item={item} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div ref={menuSectionRef} className="sticky top-14 z-40 bg-[#F5F5F5] pt-3 pb-2 space-y-2.5">
        <SearchBar value={search} onChange={setSearch} />
        <CategoryFilter active={category} onChange={setCategory} />
      </div>

      <div className="max-w-6xl mx-auto px-4 pt-2 pb-1">
        <p className="text-xs font-medium text-[#8E8E93]">
          {filtered.length} item{filtered.length !== 1 ? 's' : ''}
          {search && ` for "${search}"`}
        </p>
      </div>

      {filtered.length > 0 ? (
        <div className="max-w-6xl mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 px-4 pt-1">
          {filtered.map((item) => (
            <MenuCard key={item.name} item={item} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
          <div className="w-16 h-16 bg-[#F5F5F5] rounded-full flex items-center justify-center mb-3">
            <svg className="w-7 h-7 text-[#8E8E93]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
          </div>
          <h3 className="font-semibold text-[#1A1A2E]">No items found</h3>
          <p className="text-sm text-[#8E8E93] mt-1">Try a different search term</p>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-4 py-12 md:py-16">
        <div className="text-center mb-8">
          <p className="text-xs font-semibold text-[#34C759] uppercase tracking-wider mb-2">What Our Customers Say</p>
          <h2 className="text-xl md:text-3xl font-bold text-[#1A1A2E]">
            Loved by Kenkey<br className="sm:hidden" /> Enthusiasts
          </h2>
          <p className="text-sm text-[#8E8E93] mt-2 max-w-md mx-auto">
            Do not just take our word for it - hear from our happy customers.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {TESTIMONIALS.map((testimonial) => (
            <div key={testimonial.name} className="bg-white rounded-2xl p-5 relative" style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
              <div className="text-[#34C759]/15 text-5xl font-serif absolute top-3 right-4 leading-none select-none">&ldquo;</div>
              <p className="text-[13px] text-[#2F313F] leading-relaxed mb-4 relative z-10">
                {testimonial.text}
              </p>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 bg-[#34C759] rounded-full flex items-center justify-center">
                  <span className="text-white text-xs font-bold">{testimonial.name[0]}</span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#1A1A2E]">{testimonial.name}</p>
                  <p className="text-[11px] text-[#8E8E93]">{testimonial.area}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {totalItems > 0 && (
        <div className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:right-6 md:w-auto z-50">
          <Link
            href="/cart"
            className="flex items-center justify-between bg-[#34C759] text-white px-5 py-3.5 rounded-2xl shadow-lg shadow-[#34C759]/25 hover:bg-[#2AA84A] transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="w-6 h-6 bg-white/20 rounded-lg flex items-center justify-center text-xs font-bold">
                {totalItems}
              </span>
              <span className="font-semibold text-sm">View cart</span>
            </div>
            <span className="font-bold text-sm ml-6">{formatPrice(total)}</span>
          </Link>
        </div>
      )}

      {isMapPickerOpen && (
        <LocationMapPicker
          initialLocation={{
            fullAddress: customerInfo.address,
            latitude: customerInfo.latitude,
            longitude: customerInfo.longitude,
          }}
          restaurantLocation={restaurantLocation}
          onClose={() => setIsMapPickerOpen(false)}
          onConfirm={(location) => {
            setDetectedLocation(location);
            updateCustomerAddress(location.fullAddress || location.label, {
              latitude: location.latitude,
              longitude: location.longitude,
            });
            setLocationError('');
            setIsMapPickerOpen(false);
          }}
        />
      )}
    </div>
  );
}
