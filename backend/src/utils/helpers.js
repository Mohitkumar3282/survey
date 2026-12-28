import { TIMEZONE } from './constants.js';

export class ApiError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const ok = (res, data, meta, status = 200) => res.status(status).json({ success: true, data, ...(meta && { meta }) });

export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function paging(query, defaultSort = '-createdAt', allowedSort = ['createdAt']) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const requested = String(query.sort || '');
  const sort = allowedSort.includes(requested.replace(/^-/, '')) ? requested : defaultSort;
  return { page, limit, skip: (page - 1) * limit, sort };
}

export const pageMeta = (page, limit, total) => ({ page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });

const IST_OFFSET = 5.5 * 3600 * 1000;

/** YYYY-MM-DD in India Standard Time. */
export const istDay = (date = new Date()) => new Date(date.getTime() + IST_OFFSET).toISOString().slice(0, 10);
export const startOfDay = (day = istDay()) => new Date(`${day}T00:00:00+05:30`);
export const endOfDay = (day = istDay()) => new Date(`${day}T23:59:59.999+05:30`);
export const startOfMonth = () => startOfDay(`${istDay().slice(0, 7)}-01`);

const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(startOfDay(s).getTime());

export function dateRange({ from, to }) {
  const range = {};
  if (isDay(from)) range.$gte = startOfDay(from);
  if (isDay(to)) range.$lte = endOfDay(to);
  return Object.keys(range).length ? range : null;
}

export const dayExpr = (field, format = '%Y-%m-%d') => ({ $dateToString: { format, date: field, timezone: TIMEZONE } });

export const maskPhone = (p) => (p ? `${'•'.repeat(Math.max(0, p.length - 4))}${p.slice(-4)}` : p);

export function durationToMs(value) {
  const m = /^(\d+)([smhd])$/.exec(value);
  if (!m) throw new Error(`Invalid duration: ${value}`);
  return Number(m[1]) * { s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2]];
}

export const formatIst = (d) => (d ? new Date(d).toLocaleString('en-IN', { timeZone: TIMEZONE, hour12: true }) : '');
