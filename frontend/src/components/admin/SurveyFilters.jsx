import { useFetch } from '../../hooks';
import { CATEGORIES, GPS_LABELS, STATUS_LABELS } from '../../utils/constants';
import { Filter, FilterBar } from '../common/DataTable';

/** Filter panel shared by the survey list, directory and reports. */
export default function SurveyFilters({ filters, setFilter, search = true, status = true, children }) {
  const agents = useFetch('/agents', { limit: 100, sort: 'name' });
  const areas = useFetch('/areas', { limit: 100, sort: 'name' });
  const bind = (name) => ({ value: filters[name], onChange: (v) => setFilter(name, v) });
  return (
    <FilterBar search={filters.search} onSearch={search ? (v) => setFilter('search', v) : undefined} placeholder="Survey ID, business, owner, mobile or product">
      {status && <Filter label="Status" {...bind('status')} options={[['', 'All'], ...Object.entries(STATUS_LABELS).filter(([k]) => k !== 'draft')]} />}
      <Filter label="Agent" {...bind('agent')} options={[['', 'All agents'], ...(agents.data || []).map((a) => [a._id, a.name])]} />
      <Filter label="Area" {...bind('area')} options={[['', 'All areas'], ...(areas.data || []).map((a) => [a._id, a.name])]} />
      <Filter label="Category" {...bind('category')} options={[['', 'All categories'], ...CATEGORIES]} />
      <Filter label="GPS check" {...bind('gpsStatus')} options={[['', 'Any'], ...Object.entries(GPS_LABELS)]} />
      <Filter label="From" type="date" {...bind('from')} />
      <Filter label="To" type="date" {...bind('to')} />
      {children}
    </FilterBar>
  );
}
