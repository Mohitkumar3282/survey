import { configureStore, createSlice } from '@reduxjs/toolkit';

/** The access token lives only in memory. The refresh token is an HTTP-only cookie. */
const auth = createSlice({
  name: 'auth',
  initialState: { status: 'loading', user: null, token: null, offline: false },
  reducers: {
    signedIn: (_s, { payload }) => ({ status: 'ready', user: payload.user, token: payload.accessToken, offline: false }),
    userUpdated: (s, { payload }) => { s.user = payload; },
    /** Cached profile used to keep drafting surveys without a connection. Grants no server access. */
    offlineSession: (_s, { payload }) => ({ status: 'ready', user: payload, token: null, offline: true }),
    signedOut: () => ({ status: 'ready', user: null, token: null, offline: false }),
  },
});

const ui = createSlice({
  name: 'ui',
  initialState: { online: navigator.onLine, unread: 0 },
  reducers: {
    setOnline: (s, { payload }) => { s.online = payload; },
    setUnread: (s, { payload }) => { s.unread = payload; },
  },
});

export const { signedIn, userUpdated, offlineSession, signedOut } = auth.actions;
export const { setOnline, setUnread } = ui.actions;
/** True only when the browser has a network and the server has been reachable. */
export const selectOnline = (s) => s.ui.online && !s.auth.offline;
export const store = configureStore({ reducer: { auth: auth.reducer, ui: ui.reducer } });
