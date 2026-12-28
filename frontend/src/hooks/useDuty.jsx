/** Duty sessions and foreground GPS tracking for agents. */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { api } from '../services/api';
import { socket } from '../services/socket';
import { getFix, watchFix } from '../utils/device';
import { useSocketEvent } from './index';

const DutyContext = createContext(null);
export const useDuty = () => useContext(DutyContext);

const withSentAt = (fix) => ({ ...fix, sentAt: Date.now() });

export function DutyProvider({ children }) {
  const signedIn = useSelector((s) => Boolean(s.auth.token));
  const online = useSelector((s) => s.ui.online);
  const [config, setConfig] = useState({ trackingInterval: 15, maxAccuracy: 100, maxAge: 30 });
  const [onDuty, setOnDuty] = useState(false);
  const [fix, setFix] = useState(null);
  const [gpsError, setGpsError] = useState(null);
  const [lastSent, setLastSent] = useState(null);
  const [sendError, setSendError] = useState(null);
  const [connected, setConnected] = useState(socket.connected);
  const latest = useRef(null);

  useEffect(() => {
    if (!signedIn || !online) return;
    api.get('/locations/config').then(({ data: { data } }) => {
      setConfig(data);
      setOnDuty(data.onDuty);
      setLastSent(data.lastSeen);
    }).catch(() => { /* offline: keep what we know */ });
  }, [signedIn, online]);

  useSocketEvent('agent:duty:start', () => setOnDuty(true));
  useSocketEvent('agent:duty:end', () => setOnDuty(false));
  useSocketEvent('connect', () => setConnected(true));
  useSocketEvent('disconnect', () => setConnected(false));

  const receive = useCallback((next) => {
    latest.current = next;
    setFix(next);
    setGpsError(null);
  }, []);

  // GPS status is always shown; positions are only transmitted while on duty.
  useEffect(() => watchFix(receive, setGpsError), [receive, onDuty]);

  const send = useCallback(async () => {
    if (!socket.connected) {
      setSendError('Not connected. Your location is not reaching the server.');
      return;
    }
    if (document.hidden) return;
    try {
      // watchPosition is silent while the device is still, so take a new reading when the last one is old.
      if (!latest.current || Date.now() - latest.current.timestamp > config.trackingInterval * 1000) receive(await getFix());
      const res = await socket.timeout(8000).emitWithAck('agent:location:update', withSentAt(latest.current));
      if (res.ok) {
        if (res.accepted !== false) setLastSent(new Date().toISOString());
        setSendError(null);
      } else {
        setSendError(res.error);
        if (res.code === 'OFF_DUTY') setOnDuty(false);
      }
    } catch (err) {
      setSendError(err.geoCode ? err.message : 'The server did not acknowledge the last update.');
    }
  }, [config.trackingInterval, receive]);

  useEffect(() => {
    if (!onDuty) return undefined;
    const timer = setInterval(send, config.trackingInterval * 1000);
    const resume = () => { if (!document.hidden) send(); };
    document.addEventListener('visibilitychange', resume);
    socket.on('connect', send);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', resume);
      socket.off('connect', send);
    };
  }, [onDuty, config.trackingInterval, send]);

  const startDuty = useCallback(async () => {
    const current = await getFix();
    receive(current);
    await api.post('/attendance/check-in', withSentAt(current));
    setOnDuty(true);
    setLastSent(new Date().toISOString());
  }, [receive]);

  const endDuty = useCallback(async () => {
    let body = {};
    try {
      body = withSentAt(await getFix());
    } catch {
      // Checking out must work without GPS.
    }
    await api.post('/attendance/check-out', body);
    setOnDuty(false);
  }, []);

  const value = { onDuty, fix, gpsError, lastSent, sendError, connected, config, startDuty, endDuty };
  return <DutyContext.Provider value={value}>{children}</DutyContext.Provider>;
}
