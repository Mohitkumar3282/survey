import dotenv from 'dotenv';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
if (process.env.NODE_ENV !== 'test') dotenv.config({ path: path.join(root, '.env'), quiet: true });

const isProd = process.env.NODE_ENV === 'production';

function secret(name) {
  const value = process.env[name];
  if (value && value.length >= 32) return value;
  if (isProd) throw new Error(`${name} must be set to at least 32 characters in production`);
  if (process.env.NODE_ENV !== 'test') console.warn(`[env] ${name} missing or short; using a temporary random secret`);
  return crypto.randomBytes(48).toString('hex');
}

const num = (name, fallback) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const env = {
  root,
  isProd,
  isTest: process.env.NODE_ENV === 'test',
  port: num('PORT', 5000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vyapar_connect',
  accessSecret: secret('JWT_ACCESS_SECRET'),
  refreshSecret: secret('JWT_REFRESH_SECRET'),
  accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  frontendUrls: (process.env.FRONTEND_URL || 'http://localhost:5173').split(',').map((s) => s.trim().replace(/\/$/, '')),
  cookieSameSite: process.env.COOKIE_SAMESITE || 'lax',
  trustProxy: Number(process.env.TRUST_PROXY || 0),
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  },
  reverseGeocodeUrl: process.env.REVERSE_GEOCODE_URL || '',
  uploadDir: process.env.UPLOAD_DIR || path.join(root, 'uploads'),
  gpsMaxAccuracy: num('GPS_MAX_ACCURACY_METERS', 100),
  gpsMaxAge: num('GPS_MAX_LOCATION_AGE_SECONDS', 30),
  trackingInterval: num('TRACKING_INTERVAL_SECONDS', 15),
};
