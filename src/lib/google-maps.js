const GOOGLE_MAPS_API_KEY = (
  process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  || process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY
  || ''
).trim();

const GOOGLE_MAPS_SCRIPT_SELECTOR = 'script[data-komis-google-maps="1"],script[src*="maps.googleapis.com/maps/api/js"]';

let googleMapsPromise = null;

export function hasGoogleMapsApiKey() {
  return GOOGLE_MAPS_API_KEY.length > 0;
}

export async function loadGoogleMaps() {
  if (typeof window === 'undefined') {
    throw new Error('Google Maps can only load in the browser.');
  }

  if (window.google?.maps?.importLibrary || window.google?.maps) {
    return window.google.maps;
  }

  if (!hasGoogleMapsApiKey()) {
    throw new Error('Google Maps key not configured.');
  }

  if (!googleMapsPromise) {
    googleMapsPromise = new Promise((resolve, reject) => {
      const resolveWhenReady = () => {
        if (window.google?.maps) {
          resolve(window.google.maps);
          return;
        }

        googleMapsPromise = null;
        reject(new Error('Google Maps did not finish loading.'));
      };

      const failToLoad = () => {
        googleMapsPromise = null;
        reject(new Error('Could not load Google Maps.'));
      };

      const existingScript = document.querySelector(GOOGLE_MAPS_SCRIPT_SELECTOR);
      if (existingScript) {
        if (window.google?.maps) {
          resolve(window.google.maps);
          return;
        }

        existingScript.addEventListener('load', resolveWhenReady, { once: true });
        existingScript.addEventListener('error', failToLoad, { once: true });
        return;
      }

      const script = document.createElement('script');
      const params = new URLSearchParams({
        key: GOOGLE_MAPS_API_KEY,
        v: 'weekly',
        libraries: 'places',
        loading: 'async',
      });

      script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
      script.async = true;
      script.defer = true;
      script.dataset.komisGoogleMaps = '1';
      script.addEventListener('load', resolveWhenReady, { once: true });
      script.addEventListener('error', failToLoad, { once: true });
      document.head.appendChild(script);
    });
  }

  return googleMapsPromise;
}
