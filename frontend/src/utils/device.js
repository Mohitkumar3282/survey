export const GEO_ERRORS = {
  1: 'Location permission denied. Allow location access for this site in your browser settings.',
  2: 'GPS unavailable. Check that location is turned on for this device.',
  3: 'Timed out waiting for GPS. Move to open sky and try again.',
};

const toFix = ({ coords, timestamp }) => ({
  lat: coords.latitude,
  lng: coords.longitude,
  accuracy: Math.round(coords.accuracy),
  speed: coords.speed >= 0 ? coords.speed : null,
  heading: coords.heading >= 0 ? coords.heading : null,
  timestamp: Math.round(timestamp),
});

// A reading from the last few seconds is accepted so that a phone standing still is not kept waiting.
const options = { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 };

function assertSupported() {
  if (!window.isSecureContext || !navigator.geolocation) {
    throw new Error('Location needs HTTPS (or localhost) and a browser with GPS support.');
  }
}

/** One fresh reading from the device. */
export function getFix() {
  return new Promise((resolve, reject) => {
    assertSupported();
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(toFix(pos)),
      (err) => reject(Object.assign(new Error(GEO_ERRORS[err.code] || err.message), { geoCode: err.code })),
      options,
    );
  });
}

export function watchFix(onFix, onError) {
  try {
    assertSupported();
  } catch (err) {
    onError(err.message);
    return () => {};
  }
  const id = navigator.geolocation.watchPosition(
    (pos) => onFix(toFix(pos)),
    (err) => onError(GEO_ERRORS[err.code] || err.message),
    options,
  );
  return () => navigator.geolocation.clearWatch(id);
}

/** Downscale camera photos so uploads work on slow mobile networks. */
export async function compressImage(file, maxSide = 1600) {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read that image'))), 'image/jpeg', 0.82));
}
