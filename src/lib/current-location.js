import { reverseGeocodeLocation } from './geocoding';

function buildLocationError(error) {
  if (!error) {
    return 'We could not read your current location.';
  }

  if (error.code === 1 || error.code === error.PERMISSION_DENIED) {
    return 'Please allow location access in your browser settings to continue.';
  }

  if (error.code === 3 || error.code === error.TIMEOUT) {
    return 'Location request timed out. Try again or use the map to pin your location.';
  }

  return 'We could not read your current location. Try using the map picker instead.';
}

function buildLowAccuracyError(accuracy) {
  if (!Number.isFinite(Number(accuracy))) {
    return 'Your device could not lock onto an accurate location. Try again near a window or use the map picker.';
  }

  return `Your location accuracy stayed around ${Math.round(Number(accuracy))}m. Move to a clearer area and try again, or use the map picker.`;
}

export function detectBestCurrentPosition(options = {}) {
  const {
    targetAccuracy = 35,
    timeoutMs = 20000,
    minimumAcceptedAccuracy = 120,
    maximumAge = 0,
    onProgress,
  } = options;

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.reject(new Error('Location is not available on this device.'));
  }

  return new Promise((resolve, reject) => {
    let watchId = null;
    let timeoutId = null;
    let bestPosition = null;
    let settled = false;

    const cleanup = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }

      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const finish = (position) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: Math.round(position.coords.accuracy),
      });
    };

    const fail = (error) => {
      if (settled) return;
      settled = true;
      cleanup();

      if (bestPosition && bestPosition.coords.accuracy <= minimumAcceptedAccuracy) {
        resolve({
          latitude: bestPosition.coords.latitude,
          longitude: bestPosition.coords.longitude,
          accuracy: Math.round(bestPosition.coords.accuracy),
        });
        return;
      }

      if (bestPosition) {
        reject(new Error(buildLowAccuracyError(bestPosition.coords.accuracy)));
        return;
      }

      reject(new Error(buildLocationError(error)));
    };

    watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (settled) return;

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

        // Accept as soon as accuracy is decent enough
        if (position.coords.accuracy <= targetAccuracy) {
          finish(position);
        }
      },
      (error) => {
        // Only fail immediately on permission denied
        if (error.code === 1) {
          fail(error);
        }
        // For timeout/other errors, let the safety timeout handle it
        // since watchPosition may still fire with a reading
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge,
      },
    );

    // Safety timeout — use whatever we have
    timeoutId = setTimeout(() => {
      if (settled) return;

      if (bestPosition && bestPosition.coords.accuracy <= minimumAcceptedAccuracy) {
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
