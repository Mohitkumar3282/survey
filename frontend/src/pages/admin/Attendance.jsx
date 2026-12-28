import toast from 'react-hot-toast';
import { download, errorMessage } from '../../services/api';
import { useFetch, useFilters, useSocketEvent } from '../../hooks';
import { PageHeader } from '../../components/common/ui';
import { Filter, FilterBar } from '../../components/common/DataTable';
import AttendanceTable from '../../components/common/AttendanceTable';
import { today } from '../../utils/format';

export default function Attendance() {
  const [filters, setFilter] = useFilters({ agent: '', date: today(), month: '' });
  const state = useFetch('/attendance', filters);
  const agents = useFetch('/agents', { limit: 100, sort: 'name' });
  useSocketEvent('agent:duty:start', state.reload);
  useSocketEvent('agent:duty:end', state.reload);

  function exportIt(format) {
    const { date, month, agent } = filters;
    const range = date ? { from: date, to: date } : month ? { from: `${month}-01`, to: `${month}-31` } : {};
    download({ type: 'attendance', format, agent, ...range }).catch((err) => toast.error(errorMessage(err)));
  }

  return (
    <>
      <PageHeader title="Attendance" subtitle="GPS-based duty sessions and working hours">
        <button type="button" className="btn-secondary" onClick={() => exportIt('csv')}>Export CSV</button>
        <button type="button" className="btn-secondary" onClick={() => exportIt('xlsx')}>Export Excel</button>
      </PageHeader>
      <FilterBar>
        <Filter label="Agent" value={filters.agent} onChange={(v) => setFilter('agent', v)} options={[['', 'All agents'], ...(agents.data || []).map((a) => [a._id, a.name])]} />
        <Filter label="Day" type="date" value={filters.date} onChange={(v) => { setFilter('date', v); setFilter('month', ''); }} />
        <Filter label="Month" type="month" value={filters.month} onChange={(v) => { setFilter('month', v); setFilter('date', ''); }} />
        <button type="button" className="btn-secondary" onClick={() => { setFilter('date', ''); setFilter('month', ''); }}>All dates</button>
      </FilterBar>
      <AttendanceTable state={state} filters={filters} setFilter={setFilter} showAgent />
    </>
  );
}
