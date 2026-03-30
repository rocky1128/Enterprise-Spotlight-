import { reverseGeocodeLocation } from './geocoding';

function buildLocationError(error) {
  if (!error) {
    return 'We could not read your current location.';
  }

  if (error.code === 1 || error.code === error.PERMISSION_DENIED) {
    return 'Please allow location access to continue.';
  }

  if (error.code === 3 || error.code === error.TIMEOUT) {
    return 'We could not confirm a precise location yet. Try again or choose on map.';
  }

  return 'We could not read your current location.';
}

export function detectBestCurrentPosition(options = {}) {
  const {
    targetAccuracy = 20,
    timeoutMs = 25000,
    minimumAcceptedAccuracy = 50,
    onProgress,
  } = options;

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.reject(new Error('Location is not available on this device.'));
  }

  return new Promise((resolve, reject) => {
    let watchId = null;
    let timeoutId = null;
    let bestPosition = null;

    const cleanup = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }

      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };

    const finish = (position) => {
      cleanup();
      resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: Math.round(position.coords.accuracy),
      });
    };

    const fail = (error) => {
      cleanup();

      if (bestPosition && bestPosition.coords.accuracy <= minimumAcceptedAccuracy) {
        finish(bestPosition);
        return;
      }

      reject(new Error(buildLocationError(error)));
    };

    watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (!bestPosition || position.coords.accuracy < bestPosition.coords.accuracy) {
          bestPosition = position;

          if (onProgress) {
            onProgress({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracy: Math.round(position.coords.accuracy),
            });
          }
        }

        if (position.coords.accuracy <= targetAccuracy) {
          finish(position);
        }
      },
      (error) => {
        // Only fail immediately on permission denied; for timeouts, let the
        // wrapper timeout handle it since watchPosition may fire again.
        if (error.code === 1) {
          fail(error);
        }
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 5000,
      },
    );

    timeoutId = window.setTimeout(() => {
      if (bestPosition) {
        finish(bestPosition);
      } else {
        fail({ code: 3 });
      }
    }, timeoutMs);
  });
}

export async function detectCurrentLocationAddress(options = {}) {
  const position = await detectBestCurrentPosition(options);
  const location = await reverseGeocodeLocation(position.latitude, position.longitude);

  return {
    ...location,
    accuracy: position.accuracy,
  };
}
