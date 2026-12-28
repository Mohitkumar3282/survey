import { useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { assetUrl } from '../../services/api';
import { useDebounce, useFetch, useFilters, useSocketEvent } from '../../hooks';
import { Badge, PageHeader } from '../../components/common/ui';
import DataTable, { Filter, FilterBar } from '../../components/common/DataTable';
import AgentForm from '../../components/admin/AgentForm';
import AgentActions, { Credentials } from '../../components/admin/AgentActions';

export default function Agents() {
  const [filters, setFilter] = useFilters({ search: '', status: '', area: '', sort: '-createdAt' });
  const state = useFetch('/agents', { ...filters, search: useDebounce(filters.search) });
  const areas = useFetch('/areas', { limit: 100 });
  const [adding, setAdding] = useState(false);
  const [credentials, setCredentials] = useState(null);
  useSocketEvent('agent:online', state.reload);
  useSocketEvent('agent:offline', state.reload);

  const columns = [
    { key: 'name', header: 'Agent', sort: 'name', render: (a) => (
      <Link to={`/admin/agents/${a._id}`} className="flex items-center gap-3">
        {a.photoUrl ? <img src={assetUrl(a.photoUrl)} alt="" className="size-9 rounded-full object-cover" /> : <span className="grid size-9 place-items-center rounded-full bg-blue-100 font-bold text-primary">{a.name[0]}</span>}
        <span><span className="block font-semibold text-primary">{a.name}</span><span className="text-xs text-slate-500">{a.agentId}</span></span>
      </Link>
    ) },
    { key: 'contact', header: 'Contact', render: (a) => <span>{a.phone}<br /><span className="text-xs text-slate-500">{a.email}</span></span> },
    { key: 'areas', header: 'Areas', render: (a) => a.assignedAreas.map((x) => x.name).join(', ') || '—' },
    { key: 'targets', header: 'Targets (day / month)', render: (a) => `${a.dailyTarget} / ${a.monthlyTarget}` },
    { key: 'totalSurveys', header: 'Surveys' },
    { key: 'status', header: 'Status', sort: 'status', render: (a) => (
      <div className="flex flex-col items-start gap-1">
        <Badge tone={a.status === 'active' ? 'green' : 'grey'}>{a.status}</Badge>
        {a.status === 'active' && <span className="text-xs whitespace-nowrap text-slate-500">{a.online ? 'Online' : 'Offline'} · {a.dutyStatus === 'on' ? 'On duty' : 'Off duty'}</span>}
      </div>
    ) },
    { key: 'actions', header: 'Actions', render: (a) => <AgentActions agent={a} onChanged={state.reload} /> },
  ];

  return (
    <>
      <PageHeader title="Manage Agents" subtitle="Only administrators can create agent accounts">
        <button type="button" className="btn-primary" onClick={() => setAdding(true)}><UserPlus className="size-4" />Add agent</button>
      </PageHeader>
      <FilterBar search={filters.search} onSearch={(v) => setFilter('search', v)} placeholder="Name, email, mobile, agent ID or city">
        <Filter label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} options={[['', 'All'], ['active', 'Active'], ['inactive', 'Inactive']]} />
        <Filter label="Area" value={filters.area} onChange={(v) => setFilter('area', v)} options={[['', 'All areas'], ...(areas.data || []).map((a) => [a._id, a.name])]} />
        <Filter label="Sort by" value={filters.sort} onChange={(v) => setFilter('sort', v)} options={[['-createdAt', 'Newest'], ['name', 'Name A–Z'], ['-lastLogin', 'Recent login']]} />
      </FilterBar>
      <DataTable columns={columns} state={state} filters={filters} setFilter={setFilter} empty="No agents found" />
      {adding && <AgentForm onClose={() => setAdding(false)} onSaved={(_saved, values) => { state.reload(); setCredentials(values); }} />}
      {credentials && <Credentials email={credentials.email} password={credentials.temporaryPassword} onClose={() => setCredentials(null)} />}
    </>
  );
}
