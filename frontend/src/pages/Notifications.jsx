import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../services/api';
import { setUnread } from '../store';
import { useFetch, useFilters, useSocketEvent } from '../hooks';
import { Async, EmptyState, PageHeader } from '../components/common/ui';
import { Pagination } from '../components/common/DataTable';
import { fmtDateTime } from '../utils/format';

export default function Notifications() {
  const [filters, setFilter] = useFilters({ unread: '' });
  const state = useFetch('/notifications', { ...filters, limit: 20 });
  const dispatch = useDispatch();
  const navigate = useNavigate();
  useSocketEvent('notification:new', state.reload);

  const sync = async () => {
    await state.reload();
    const res = await api.get('/notifications', { params: { limit: 1 } });
    dispatch(setUnread(res.data.meta.unread));
  };

  async function open(n) {
    try {
      if (!n.read) {
        await api.patch(`/notifications/${n._id}/read`);
        await sync();
      }
      if (n.link) navigate(n.link);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  const readAll = () => api.patch('/notifications/read-all').then(sync).catch((err) => toast.error(errorMessage(err)));

  return (
    <>
      <PageHeader title="Notifications" subtitle={state.meta ? `${state.meta.unread} unread` : undefined}>
        <button type="button" className="btn-secondary" onClick={() => setFilter('unread', filters.unread ? '' : 'true')}>{filters.unread ? 'Show all' : 'Unread only'}</button>
        <button type="button" className="btn-primary" onClick={readAll} disabled={!state.meta?.unread}>Mark all as read</button>
      </PageHeader>
      <Async state={state}>
        {(items) => (
          <div className="card divide-y divide-slate-100 p-0">
            {items.map((n) => (
              <button key={n._id} type="button" onClick={() => open(n)} className={`block w-full cursor-pointer px-4 py-3 text-left hover:bg-slate-50 ${n.read ? '' : 'bg-blue-50/60'}`}>
                <span className="flex justify-between gap-2">
                  <span className="text-sm font-semibold">{!n.read && <span className="mr-2 inline-block size-2 rounded-full bg-primary" aria-label="Unread" />}{n.title}</span>
                  <time className="text-xs whitespace-nowrap text-slate-500">{fmtDateTime(n.createdAt)}</time>
                </span>
                <span className="text-sm text-slate-600">{n.message}</span>
              </button>
            ))}
            {!items.length && <EmptyState title="No notifications" />}
            <Pagination meta={state.meta} onPage={(p) => setFilter('page', p)} />
          </div>
        )}
      </Async>
    </>
  );
}
