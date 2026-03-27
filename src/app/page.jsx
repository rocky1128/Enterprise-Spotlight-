'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import MenuCard from '../components/MenuCard';
import CategoryFilter from '../components/CategoryFilter';
import SearchBar from '../components/SearchBar';
import LocationMapPicker from '../components/LocationMapPicker';
import { getAllItems, formatPrice } from '../lib/menu-data';
import { useCart } from '../context/CartContext';
import { detectCurrentLocationAddress } from '../lib/current-location';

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
    area: 'Airport Residential',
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
  const [locationStatus, setLocationStatus] = useState('');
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
    setIsLocating(true);
    setLocationError('');
    setLocationStatus('Finding your location...');

    try {
      const location = await detectCurrentLocationAddress({
        targetAccuracy: 20,
        minimumAcceptedAccuracy: 50,
        timeoutMs: 25000,
        onProgress: ({ accuracy }) => {
          setLocationStatus(accuracy <= 20 ? 'Finalizing your location...' : 'Improving accuracy...');
        },
      });

      setDetectedLocation(location);
      updateCustomerAddress(location.fullAddress || location.label, {
        latitude: location.latitude,
        longitude: location.longitude,
      });
      setLocationStatus('Location found');
    } catch (error) {
      setLocationError(error.message || 'We could not detect your location.');
      setLocationStatus('');
    } finally {
      setIsLocating(false);
    }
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
      {/* Closed banner */}
      {!storeStatus.isOpen && (
        <div className="bg-ink-800">
          <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center justify-center gap-3 text-xs font-medium">
            <span className="flex items-center gap-1.5 text-amber-400">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Currently closed
            </span>
            <span className="text-white/20">|</span>
            <span className="text-white/60">{storeStatus.message}</span>
            <span className="text-white/20">|</span>
            <span className="text-brand-400">Pre-orders welcome</span>
          </div>
        </div>
      )}

      {/* Hero Section */}
      <div className="bg-ink-900 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(52,199,89,0.15),_transparent_40%),radial-gradient(circle_at_bottom_left,_rgba(245,158,11,0.10),_transparent_35%)]" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 md:py-16 relative">
          {/* Store status */}
          <div className="flex flex-wrap items-center gap-2 mb-5">
            <span className={`w-2 h-2 rounded-full ${storeStatus.isOpen ? 'bg-brand-400 animate-pulse' : 'bg-amber-400'}`} />
            <span className={`text-xs font-semibold ${storeStatus.isOpen ? 'text-brand-400' : 'text-amber-400'}`}>
              {storeStatus.isOpen ? 'Open now' : 'Closed'}
            </span>
            <span className="text-white/15 text-xs">|</span>
            <span className="text-xs text-white/50">{storeStatus.message}</span>
          </div>

          {/* Location widget */}
          <div className="mb-6 rounded-2xl border border-white/[0.08] bg-white/[0.04] backdrop-blur-sm px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="section-label text-[10px] !text-white/40">Delivery location</p>
                {activeDeliveryAddress ? (
                  <>
                    <p className="text-base font-semibold text-white truncate mt-0.5">{activeDeliveryLabel}</p>
                    <p className="text-xs text-white/50 truncate">Using your current delivery address</p>
                  </>
                ) : (
                  <p className="text-sm text-white/70 mt-0.5">Set your location for faster checkout</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={isLocating}
                  className="rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-brand-600 disabled:opacity-60 active:scale-[0.97] shadow-btn-green"
                >
                  {isLocating ? 'Locating...' : activeDeliveryAddress ? 'Update' : 'Use my location'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsMapPickerOpen(true)}
                  className="text-sm font-semibold text-white/70 transition-colors hover:text-white px-2 py-2"
                >
                  Pin on map
                </button>
              </div>
            </div>

            {locationError && (
              <p className="mt-2.5 text-xs text-red-300">{locationError}</p>
            )}
            {!locationError && locationStatus && (
              <p className="mt-2.5 text-xs text-white/60">{locationStatus}</p>
            )}
          </div>

          {/* Hero copy */}
          <h1 className="text-3xl md:text-5xl font-extrabold leading-[1.1] text-balance tracking-tight">
            Craving kenkey?{' '}
            <span className="bg-gradient-to-r from-brand-300 to-brand-400 bg-clip-text text-transparent">
              We&apos;ve got you.
            </span>
          </h1>
          <p className="mt-4 text-white/50 text-base md:text-lg max-w-xl leading-relaxed">
            Order in minutes and enjoy fresh, tasty meals — delivered to you or ready for pickup.
          </p>
          <div className="flex flex-wrap gap-3 mt-7">
            <button onClick={handleOrderNow} className="btn-green !shadow-[0_2px_12px_rgba(52,199,89,0.35)]">
              Order Now
            </button>
            <Link href="/track" className="btn-outline !bg-white/[0.08] !border-white/[0.1] !text-white hover:!bg-white/[0.12] !shadow-none">
              Track Order
            </Link>
          </div>
        </div>
      </div>

      {/* Personalized shortcuts section */}
      {(favoriteMenuItems.length > 0 || savedMeals.length > 0) && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
          <div className="bg-white rounded-3xl p-5 md:p-6 shadow-card border border-ink-200/40">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <p className="section-label">Your shortcuts</p>
                <h2 className="text-xl font-bold text-ink-900 mt-1 tracking-tight">Pick up where you left off</h2>
              </div>
              <Link href="/profile" className="text-sm font-semibold text-brand-600 hover:text-brand-700 transition-colors">
                Manage
              </Link>
            </div>

            {savedMeals.length > 0 && (
              <div className="mb-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-ink-900">Saved meals</h3>
                  <span className="text-xs text-ink-500">Quick reorder</span>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  {savedMeals.slice(0, 3).map((meal) => (
                    <div key={meal.id} className="rounded-2xl bg-surface-50 p-4 border border-ink-200/40">
                      <p className="text-sm font-semibold text-ink-900">{meal.name}</p>
                      <p className="text-xs text-ink-500 mt-1 line-clamp-2">
                        {meal.items.map((item) => `${item.quantity}x ${item.name}`).join(', ')}
                      </p>
                      <div className="flex items-center justify-between mt-4">
                        <span className="text-base font-bold text-ink-900">{formatPrice(meal.total)}</span>
                        <button onClick={() => applySavedMeal(meal)} className="btn-green !px-4 !py-2 !text-xs !rounded-xl">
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
                  <h3 className="text-sm font-bold text-ink-900">Favorites</h3>
                  <span className="text-xs text-ink-500">Pinned for fast ordering</span>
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

      {/* Sticky search & filters */}
      <div ref={menuSectionRef} className="sticky top-[60px] z-40 bg-surface-DEFAULT/95 backdrop-blur-md pt-3 pb-2 space-y-2.5 border-b border-ink-100/50">
        <SearchBar value={search} onChange={setSearch} />
        <CategoryFilter active={category} onChange={setCategory} />
      </div>

      {/* Results count */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-3 pb-1">
        <p className="text-xs font-medium text-ink-500">
          {filtered.length} item{filtered.length !== 1 ? 's' : ''}
          {search && ` for "${search}"`}
        </p>
      </div>

      {/* Menu grid */}
      {filtered.length > 0 ? (
        <div className="max-w-6xl mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 px-4 sm:px-6 pt-1">
          {filtered.map((item) => (
            <MenuCard key={item.name} item={item} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
          <div className="w-14 h-14 bg-surface-100 rounded-2xl flex items-center justify-center mb-3">
            <svg className="w-6 h-6 text-ink-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
          </div>
          <h3 className="font-semibold text-ink-900">No items found</h3>
          <p className="text-sm text-ink-500 mt-1">Try a different search term or category</p>
        </div>
      )}

      {/* Testimonials */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 md:py-20">
        <div className="text-center mb-10">
          <p className="section-label mb-2">What our customers say</p>
          <h2 className="text-2xl md:text-3xl font-bold text-ink-900 tracking-tight">
            Loved by Kenkey Enthusiasts
          </h2>
          <p className="text-base text-ink-500 mt-2 max-w-md mx-auto">
            Don&apos;t just take our word for it.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {TESTIMONIALS.map((testimonial) => (
            <div key={testimonial.name} className="bg-white rounded-2xl p-5 shadow-card border border-ink-200/30 relative">
              <div className="text-brand-200 text-4xl font-serif absolute top-3 right-4 leading-none select-none">&ldquo;</div>
              <div className="flex gap-0.5 mb-3">
                {[1,2,3,4,5].map(star => (
                  <svg key={star} className="w-3.5 h-3.5 text-amber-400" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                ))}
              </div>
              <p className="text-sm text-ink-700 leading-relaxed mb-4 relative z-10">
                {testimonial.text}
              </p>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 bg-gradient-to-br from-brand-400 to-brand-600 rounded-full flex items-center justify-center">
                  <span className="text-white text-xs font-bold">{testimonial.name[0]}</span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-ink-900">{testimonial.name}</p>
                  <p className="text-2xs text-ink-500">{testimonial.area}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Floating cart button */}
      {totalItems > 0 && (
        <div className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:right-6 md:w-auto z-50 animate-slide-up">
          <Link
            href="/cart"
            className="flex items-center justify-between bg-brand-500 text-white px-5 py-3.5 rounded-2xl shadow-float hover:bg-brand-600 transition-all duration-150 active:scale-[0.98]"
          >
            <div className="flex items-center gap-3">
              <span className="w-7 h-7 bg-white/20 rounded-lg flex items-center justify-center text-xs font-bold tabular-nums">
                {totalItems}
              </span>
              <span className="font-semibold text-base">View cart</span>
            </div>
            <span className="font-bold text-base ml-8 tabular-nums">{formatPrice(total)}</span>
          </Link>
        </div>
      )}

      {/* Map picker modal */}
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
