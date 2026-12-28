const opts = { timeZone: 'Asia/Kolkata' };
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { ...opts, dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { ...opts, dateStyle: 'medium' }) : '—');
export const fmtTime = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { ...opts, timeStyle: 'short' }) : '—');
export const today = () => new Date().toLocaleDateString('en-CA', opts);
export const fmtDuration = (minutes = 0) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
export const fmtDistance = (m) => (m == null ? '—' : m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);
export const fmtCoords = (p) => (p ? `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}` : '—');

export function fmtAgo(date, now = Date.now()) {
  if (!date) return 'never';
  const s = Math.max(0, Math.round((now - new Date(date).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export const pointOf = (geo) => (geo?.coordinates ? { lat: geo.coordinates[1], lng: geo.coordinates[0] } : null);

export function tempPassword() {
  const pick = (set, n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => set[x % set.length]).join('');
  return `${pick('ABCDEFGHJKLMNPQRSTUVWXYZ', 3)}${pick('abcdefghijkmnpqrstuvwxyz', 4)}${pick('23456789', 3)}`;
}
