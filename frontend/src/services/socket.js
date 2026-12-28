import { io } from 'socket.io-client';
import { store } from '../store';
import { API_ORIGIN, refreshSession } from './api';

export const socket = io(import.meta.env.VITE_SOCKET_URL || API_ORIGIN, {
  autoConnect: false,
  // Read at each (re)connection so that the newest access token is used.
  auth: (cb) => cb({ token: store.getState().auth.token }),
});

let retry;
/** The server drops sockets when the token expires or the session ends; refresh and reconnect. */
function recover() {
  clearTimeout(retry);
  retry = setTimeout(async () => {
    if (!store.getState().auth.token) return;
    try {
      await refreshSession();
    } catch {
      // The API layer signs out if the session is gone; otherwise try connecting again.
    }
    if (store.getState().auth.token) socket.connect();
  }, 2000);
}
socket.on('disconnect', (reason) => { if (reason === 'io server disconnect') recover(); });
socket.on('connect_error', () => { if (!socket.active) recover(); });
