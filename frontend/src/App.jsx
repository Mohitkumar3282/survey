import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { refreshSession } from './services/api';
import { socket } from './services/socket';
import { offlineSession, setOnline, signedOut } from './store';
import AppRoutes from './routes/AppRoutes';
import { Spinner } from './components/common/ui';

export default function App() {
  const dispatch = useDispatch();
  const { status, user, token, offline } = useSelector((s) => s.auth);
  const online = useSelector((s) => s.ui.online);

  // Restore the session from the HTTP-only cookie.
  useEffect(() => {
    refreshSession().catch((err) => {
      const cached = JSON.parse(localStorage.getItem('vc_user') || 'null');
      if (!err.response && cached?.role === 'agent') dispatch(offlineSession(cached));
      else dispatch(signedOut());
    });
  }, [dispatch]);

  useEffect(() => {
    const update = () => dispatch(setOnline(navigator.onLine));
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, [dispatch]);

  // navigator.onLine can be true while the server is unreachable, so keep retrying.
  useEffect(() => {
    if (!offline || !online) return undefined;
    const retry = () => refreshSession().catch((err) => { if (err.response) dispatch(signedOut()); });
    retry();
    const timer = setInterval(retry, 15000);
    return () => clearInterval(timer);
  }, [offline, online, dispatch]);

  // Remember only what the agent app needs to start without a connection.
  useEffect(() => {
    if (user?.role === 'agent') {
      const { _id, name, role, mustChangePassword } = user;
      localStorage.setItem('vc_user', JSON.stringify({ _id, name, role, mustChangePassword }));
    }
  }, [user]);

  const connect = Boolean(token) && !user?.mustChangePassword;
  useEffect(() => {
    if (!connect) return undefined;
    socket.connect();
    return () => socket.disconnect();
  }, [connect]);

  if (status === 'loading') return <Spinner label="Starting Vyapar Connect" />;
  return <AppRoutes />;
}
