const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in metres between two {lat,lng} points. */
export function haversine(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const toPoint = ({ lat, lng }) => ({ type: 'Point', coordinates: [lng, lat] });
export const fromPoint = (p) => (p?.coordinates?.length === 2 ? { lat: p.coordinates[1], lng: p.coordinates[0] } : null);

/** Ray casting; ring is an array of [lng,lat]. */
export function pointInRing({ lat, lng }, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A polygon boundary, when defined, takes precedence over the radius. */
export function isInsideArea(point, area) {
  const ring = area.boundary?.coordinates?.[0];
  if (ring?.length >= 4) return pointInRing(point, ring);
  const center = fromPoint(area.center);
  return center ? haversine(point, center) <= area.radius : false;
}

/** Total path length in metres, ignoring poor fixes and GPS jitter. */
export function pathDistance(points, maxAccuracy = 100) {
  let total = 0;
  let last = null;
  for (const p of points) {
    if (p.accuracy > maxAccuracy) continue;
    if (!last) { last = p; continue; }
    const d = haversine(last, p);
    if (d < Math.max(10, Math.min(p.accuracy, 30))) continue;
    total += d;
    last = p;
  }
  return Math.round(total);
}
