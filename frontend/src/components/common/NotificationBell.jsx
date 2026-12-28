import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Bell } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../../services/api';
import { setUnread } from '../../store';
import { useSocketEvent } from '../../hooks';

export default function NotificationBell({ to }) {
  const dispatch = useDispatch();
  const unread = useSelector((s) => s.ui.unread);
  const online = useSelector((s) => s.ui.online);

  const refresh = () => api.get('/notifications', { params: { limit: 1, unread: true } })
    .then((r) => dispatch(setUnread(r.data.meta.unread)))
    .catch(() => {});

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (online) refresh(); }, [online]);
  useSocketEvent('notification:new', (n) => {
    toast(`${n.title}: ${n.message}`, { icon: '🔔', id: n._id });
    refresh();
  });
  useSocketEvent('connect', refresh);

  return (
    <Link to={to} aria-label={`Notifications, ${unread} unread`} className="relative grid size-10 place-items-center rounded-lg hover:bg-slate-100">
      <Bell className="size-5" />
      {unread > 0 && (
        <span className="absolute top-0.5 right-0.5 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] leading-4 font-bold text-white">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  );
}
