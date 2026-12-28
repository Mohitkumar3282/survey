import { useFetch, useFilters, useSocketEvent } from '../../hooks';
import { PageHeader } from '../../components/common/ui';
import { Filter, FilterBar } from '../../components/common/DataTable';
import AttendanceTable from '../../components/common/AttendanceTable';

export default function Attendance() {
  const [filters, setFilter] = useFilters({ month: '' });
  const state = useFetch('/attendance/my', filters);
  useSocketEvent('agent:duty:start', state.reload);
  useSocketEvent('agent:duty:end', state.reload);

  return (
    <>
      <PageHeader title="Attendance" subtitle="Check-in and check-out history" />
      <FilterBar><Filter label="Month" type="month" value={filters.month} onChange={(v) => setFilter('month', v)} /></FilterBar>
      <AttendanceTable state={state} filters={filters} setFilter={setFilter} />
    </>
  );
}
