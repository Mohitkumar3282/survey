import { useState } from 'react';
import { MapPin, Pencil, Plus, Power } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../services/api';
import { useDebounce, useFetch, useFilters } from '../../hooks';
import { Badge, Confirm, Meter, PageHeader, Section } from '../../components/common/ui';
import DataTable, { Filter, FilterBar } from '../../components/common/DataTable';
import MapView from '../../components/common/MapView';
import AreaForm from '../../components/admin/AreaForm';

export default function Areas() {
  const [filters, setFilter] = useFilters({ search: '', status: '', sort: '-createdAt' });
  const state = useFetch('/areas', { ...filters, search: useDebounce(filters.search) });
  const [editing, setEditing] = useState(null);
  const [closing, setClosing] = useState(null);
  const [focus, setFocus] = useState(null);

  const columns = [
    { key: 'name', header: 'Area', sort: 'name', render: (a) => <span><span className="font-semibold">{a.name}</span><br /><span className="text-xs text-slate-500">{a.areaId}{a.market ? ` · ${a.market}` : ''}</span></span> },
    { key: 'city', header: 'City', sort: 'city', render: (a) => `${a.city}, ${a.state}` },
    { key: 'agents', header: 'Agents', render: (a) => a.assignedAgents.map((x) => x.name).join(', ') || '—' },
    { key: 'fence', header: 'Geofence', render: (a) => (a.polygon.length ? `Polygon (${a.polygon.length})` : `${a.radius} m radius`) },
    { key: 'progress', header: 'Progress this month', render: (a) => (
      <div className="min-w-44">
        {a.monthlyTarget
          ? <Meter label={`${a.progress.month} / ${a.monthlyTarget}`} value={a.progress.completion} />
          : <span className="text-sm">{a.progress.month} surveys</span>}
        <p className="text-xs text-slate-500">Today {a.progress.today}{a.dailyTarget ? ` / ${a.dailyTarget}` : ''} · total {a.progress.total}</p>
      </div>
    ) },
    { key: 'priority', header: 'Priority', sort: 'priority', render: (a) => <Badge tone={{ high: 'red', medium: 'amber', low: 'grey' }[a.priority]}>{a.priority}</Badge> },
    { key: 'status', header: 'Status', render: (a) => <Badge tone={a.status === 'active' ? 'green' : 'grey'}>{a.status}</Badge> },
    { key: 'actions', header: 'Actions', render: (a) => (
      <div className="flex gap-1">
        <button type="button" className="btn-secondary !px-2.5" aria-label={`Show ${a.name} on map`} title="Show on map" onClick={() => setFocus(a)}><MapPin className="size-4" /></button>
        <button type="button" className="btn-secondary !px-2.5" aria-label={`Edit ${a.name}`} title="Edit and assign agents" onClick={() => setEditing(a)}><Pencil className="size-4" /></button>
        {a.status !== 'inactive' && <button type="button" className="btn-secondary !px-2.5 !text-danger" aria-label={`Deactivate ${a.name}`} title="Deactivate" onClick={() => setClosing(a)}><Power className="size-4" /></button>}
      </div>
    ) },
  ];

  return (
    <>
      <PageHeader title="Area Management" subtitle="Survey areas, geofences, agents and targets">
        <button type="button" className="btn-primary" onClick={() => setEditing({})}><Plus className="size-4" />Create area</button>
      </PageHeader>
      <FilterBar search={filters.search} onSearch={(v) => setFilter('search', v)} placeholder="Area name, ID, city or market">
        <Filter label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} options={[['', 'All'], ['active', 'Active'], ['inactive', 'Inactive'], ['completed', 'Completed']]} />
      </FilterBar>
      <DataTable columns={columns} state={state} filters={filters} setFilter={setFilter} empty="No survey areas yet" />
      {state.data?.length > 0 && (
        <Section title={focus ? focus.name : 'Areas on map'} className="mt-4" actions={focus && <button type="button" className="btn-secondary" onClick={() => setFocus(null)}>Show all</button>}>
          <MapView areas={focus ? [focus] : state.data} fitKey={focus?._id || `all-${state.data.length}`} className="h-96" />
        </Section>
      )}
      {editing && <AreaForm area={editing._id ? editing : null} onClose={() => setEditing(null)} onSaved={state.reload} />}
      {closing && (
        <Confirm title={`Deactivate ${closing.name}?`} danger confirmLabel="Deactivate" message="Survey history is kept. You can reactivate the area by editing it."
          onClose={() => setClosing(null)}
          onConfirm={async () => {
            try {
              await api.delete(`/areas/${closing._id}`);
              toast.success('Area deactivated');
              state.reload();
            } catch (err) {
              toast.error(errorMessage(err));
              return false;
            }
          }} />
      )}
    </>
  );
}
