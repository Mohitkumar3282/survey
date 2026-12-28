import axios from 'axios';
import { store, signedIn, signedOut } from '../store';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';
export const API_ORIGIN = new URL(API_URL, window.location.origin).origin;

export const api = axios.create({ baseURL: API_URL, withCredentials: true, timeout: 30000 });
const CSRF = { headers: { 'X-Requested-With': 'VyaparConnect' }, withCredentials: true, timeout: 15000 };

api.interceptors.request.use((config) => {
  const { token } = store.getState().auth;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing = null;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Single flight: concurrent 401s share one refresh, because refresh tokens rotate. */
export function refreshSession() {
  refreshing ||= (async () => {
    const attempt = () => axios.post(`${API_URL}/auth/refresh`, {}, CSRF);
    let res;
    try {
      res = await attempt();
    } catch (err) {
      if (err.response?.status !== 409) throw err; // another tab is refreshing
      await wait(800);
      res = await attempt();
    }
    store.dispatch(signedIn(res.data.data));
    return res.data.data;
  })().finally(() => { refreshing = null; });
  return refreshing;
}

api.interceptors.response.use(undefined, async (error) => {
  const { config, response } = error;
  if (!config) throw error;
  if (response?.status === 401 && !config.retried && !config.url.startsWith('/auth/login')) {
    config.retried = true;
    try {
      await refreshSession();
    } catch (refreshError) {
      if (refreshError.response) store.dispatch(signedOut());
      throw refreshError;
    }
    return api(config);
  }
  // Reads are safe to repeat; writes are retried only by features that send an idempotency key.
  if (!response && config.method === 'get' && !config.retried && navigator.onLine) {
    config.retried = true;
    await wait(1000);
    return api(config);
  }
  throw error;
});

export const logoutRequest = () => axios.post(`${API_URL}/auth/logout`, {}, CSRF);

export const errorMessage = (err) =>
  err?.response?.data?.error?.message
  || (err?.request && !err.response ? 'Cannot reach the server. Check your connection.' : err?.message)
  || 'Something went wrong';

/** Server image links are relative to the API origin. */
export const assetUrl = (url) => (url && url.startsWith('/') ? `${API_ORIGIN}${url}` : url);

export async function uploadImage(blob) {
  const form = new FormData();
  form.append('image', blob, 'photo.jpg');
  return (await api.post('/uploads', form, { timeout: 90000 })).data.data;
}

export async function download(params) {
  const res = await api.get('/reports/export', { params, responseType: 'blob', timeout: 120000 });
  const name = /filename="(.+)"/.exec(res.headers['content-disposition'] || '')?.[1] || `${params.type}.${params.format}`;
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(res.data), download: name });
  link.click();
  URL.revokeObjectURL(link.href);
}
