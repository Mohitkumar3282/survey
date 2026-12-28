import { fmtCoords, fmtDate, fmtDuration, fmtTime } from '../../utils/format';
import { Badge } from './ui';
import DataTable from './DataTable';

const mapLink = (p) => (p ? (
  <a className="text-primary" href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`} target="_blank" rel="noreferrer">{fmtCoords(p)}</a>
) : '—');

export default function AttendanceTable({ state, filters, setFilter, showAgent }) {
  const columns = [
    { key: 'date', header: 'Date', render: (a) => fmtDate(a.checkIn) },
    ...(showAgent ? [{ key: 'agent', header: 'Agent', render: (a) => a.agent?.name }] : []),
    { key: 'checkIn', header: 'Check in', render: (a) => fmtTime(a.checkIn) },
    { key: 'checkOut', header: 'Check out', render: (a) => (a.dutyStatus === 'on' ? <Badge tone="green">On duty</Badge> : <>{fmtTime(a.checkOut)}{a.autoClosed && <span className="block text-xs text-slate-500">auto-closed</span>}</>) },
    { key: 'duration', header: 'Duration', render: (a) => (a.dutyStatus === 'on' ? '—' : fmtDuration(a.workingMinutes)) },
    { key: 'in', header: 'Check-in location', render: (a) => mapLink(a.checkInLocation) },
    { key: 'out', header: 'Check-out location', render: (a) => mapLink(a.checkOutLocation) },
  ];
  return <DataTable columns={columns} state={state} filters={filters} setFilter={setFilter} empty="No duty sessions" />;
}
