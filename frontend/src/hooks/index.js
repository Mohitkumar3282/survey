import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../services/api';
import { socket } from '../services/socket';

/** GET with loading / error / reload. Older responses never overwrite newer ones. */
export function useFetch(url, params) {
  const [state, setState] = useState({ data: null, meta: null, loading: Boolean(url), error: null });
  const request = useRef(0);
  const key = JSON.stringify(params || {});

  const load = useCallback(async (silent) => {
    if (!url) return;
    const id = ++request.current;
    if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const clean = Object.fromEntries(Object.entries(JSON.parse(key)).filter(([, v]) => v !== '' && v != null));
      const res = await api.get(url, { params: clean });
      if (id === request.current) setState({ data: res.data.data, meta: res.data.meta, loading: false, error: null });
    } catch (err) {
      if (id === request.current) setState((s) => ({ ...s, loading: false, error: errorMessage(err) }));
    }
  }, [url, key]);

  useEffect(() => { load(); }, [load]);
  const reload = useCallback(() => load(true), [load]);
  return { ...state, reload };
}

export function useSocketEvent(event, handler) {
  const ref = useRef(handler);
  useEffect(() => { ref.current = handler; });
  useEffect(() => {
    const listener = (payload) => ref.current(payload);
    socket.on(event, listener);
    return () => { socket.off(event, listener); };
  }, [event]);
}

export function useDebounce(value, ms = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function useNow(ms = 5000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** List filters with pagination; changing any filter returns to page 1. */
export function useFilters(initial) {
  const [filters, setFilters] = useState({ page: 1, ...initial });
  const set = useCallback((name, value) => setFilters((f) => ({ ...f, [name]: value, ...(name !== 'page' && { page: 1 }) })), []);
  return [filters, set];
}
