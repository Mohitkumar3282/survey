import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { assetUrl } from '../../services/api';
import { useFetch, useNow, useSocketEvent } from '../../hooks';
import { agentState } from '../../utils/status';
import { AGENT_STATES, GPS_NOTICE } from '../../utils/constants';
import { fmtAgo, fmtCoords, fmtDistance } from '../../utils/format';
import { Async, EmptyState, PageHeader, Section } from '../../components/common/ui';
import { Filter, FilterBar } from '../../components/common/DataTable';
import { Facts } from '../../components/common/SurveyDetails';
import MapView from '../../components/common/MapView';
import RouteHistory from '../../components/admin/RouteHistory';

const Dot = ({ state }) => <span className="inline-block size-3 shrink-0 rounded-full" style={{ background: AGENT_STATES[state].color }} aria-hidden />;

function AgentPanel({ agent }) {
  const detail = useFetch(`/locations/${agent.agentId}/current`);
  const now = useNow(1000);
  useEffect(() => {
    const t = setInterval(detail.reload, 30000);
    return () => clearInterval(t);
  }, [detail.reload]);

  return (
    <Section title={agent.name}>
      <div className="mb-3 flex items-center gap-3">
        {agent.photoUrl
          ? <img src={assetUrl(agent.photoUrl)} alt="" className="size-14 rounded-full object-cover" />
          : <span className="grid size-14 place-items-center rounded-full bg-blue-100 text-xl font-bold text-primary">{agent.name[0]}</span>}
        <p className="flex items-center gap-2 text-sm font-semibold"><Dot state={agent.state} />{AGENT_STATES[agent.state].label}</p>
      </div>
      <Facts items={[
        ['Agent ID', agent.code], ['Assigned area', agent.areas.map((a) => a.name)], ['Duty status', agent.dutyStatus === 'on' ? 'On duty' : 'Off duty'],
        ['Coordinates', fmtCoords(agent.position)], ['Approximate address', detail.data?.address || 'Not available'],
        ['Last updated', agent.lastSeen ? fmtAgo(agent.lastSeen, now) : 'Never'], ['GPS accuracy', agent.accuracy == null ? null : `±${Math.round(agent.accuracy)} m`],
        ["Today's surveys", detail.data?.surveysToday], ['Distance today (estimate)', fmtDistance(detail.data?.distance)],
      ]} />
      <Link to={`/admin/agents/${agent.agentId}`} className="btn-primary mt-4 w-full">View agent details</Link>
    </Section>
  );
}

export default function LiveTracking() {
  const state = useFetch('/locations/live');
  const areas = useFetch('/areas', { limit: 100 });
  const [agents, setAgents] = useState([]);
  const [skew, setSkew] = useState(0);
  const [selected, setSelected] = useState(null);
  const [filters, setFilters] = useState({ search: '', area: '', duty: '' });
  const [fit, setFit] = useState(0);
  const now = useNow(5000);

  useEffect(() => {
    if (!state.data) return;
    setAgents(state.data.agents);
    setSkew(state.data.serverTime - Date.now());
  }, [state.data]);

  // Poll as a fallback in case socket events are missed.
  useEffect(() => {
    const t = setInterval(state.reload, 30000);
    return () => clearInterval(t);
  }, [state.reload]);

  const patch = (id, changes) => setAgents((list) => list.map((a) => (a.agentId === id ? { ...a, ...changes } : a)));
  useSocketEvent('admin:location:update', (u) => patch(u.agentId, { position: { lat: u.lat, lng: u.lng }, accuracy: u.accuracy, lastSeen: u.lastSeen, dutyStatus: 'on' }));
  useSocketEvent('agent:duty:start', state.reload);
  useSocketEvent('agent:duty:end', (e) => patch(e.agentId, { dutyStatus: 'off' }));
  useSocketEvent('agent:online', (e) => patch(e.agentId, { connected: true }));
  useSocketEvent('agent:offline', (e) => patch(e.agentId, { connected: false }));
  useSocketEvent('connect', state.reload);

  const thresholds = state.data?.thresholds;
  // Freshness is recomputed as time passes, so a silent agent turns red without any new event.
  const visible = useMemo(() => agents
    .map((a) => ({ ...a, state: thresholds ? agentState(a, thresholds, now + skew) : 'off' }))
    .filter((a) => {
      const q = filters.search.toLowerCase();
      return (!q || `${a.name} ${a.code}`.toLowerCase().includes(q))
        && (!filters.area || a.areas.some((x) => x._id === filters.area))
        && (!filters.duty || a.dutyStatus === filters.duty);
    }), [agents, filters, now, skew, thresholds]);

  const markers = visible.filter((a) => a.position).map((a) => ({
    id: a.agentId, position: a.position, color: AGENT_STATES[a.state].color, radius: selected === a.agentId ? 13 : 9,
    label: `${a.name} · ${fmtAgo(a.lastSeen, now + skew)}`, onClick: () => setSelected(a.agentId),
  }));
  const chosen = visible.find((a) => a.agentId === selected);
  const set = (k) => (v) => setFilters((f) => ({ ...f, [k]: v }));
  const onDutyCount = agents.filter((a) => a.dutyStatus === 'on').length;

  return (
    <>
      <PageHeader title="Live Agent Tracking" subtitle={`${onDutyCount} on duty · updates arrive while the agent's app is open`}>
        <button type="button" className="btn-secondary" onClick={() => { setFilters((f) => ({ ...f, duty: 'on' })); setFit((n) => n + 1); }}>Fit to active agents</button>
        <button type="button" className="btn-secondary" onClick={() => state.reload()}>Refresh</button>
      </PageHeader>
      <FilterBar search={filters.search} onSearch={set('search')} placeholder="Search agent name or ID">
        <Filter label="Area" value={filters.area} onChange={set('area')} options={[['', 'All areas'], ...(areas.data || []).map((a) => [a._id, a.name])]} />
        <Filter label="Duty status" value={filters.duty} onChange={set('duty')} options={[['', 'All'], ['on', 'On duty'], ['off', 'Off duty']]} />
      </FilterBar>

      <Async state={state}>
        {() => (
          <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
            <div>
              <MapView markers={markers} areas={areas.data || []} fitKey={`${fit}-${markers.length > 0}`} className="h-[65vh]" />
              <ul className="card mt-3 flex flex-wrap gap-4 text-sm" aria-label="Map legend">
                {Object.entries(AGENT_STATES).map(([key, v]) => <li key={key} className="flex items-center gap-2"><Dot state={key} />{v.label}</li>)}
                <li className="flex items-center gap-2"><span className="inline-block size-3 rounded-full border-2 border-primary" />Survey area</li>
              </ul>
              <p className="mt-2 text-xs text-slate-500">{GPS_NOTICE}</p>
            </div>
            <div className="space-y-4">
              {chosen && <AgentPanel key={chosen.agentId} agent={chosen} />}
              <Section title={`Agents (${visible.length})`}>
                {visible.length ? (
                  <ul className="max-h-96 divide-y divide-slate-100 overflow-auto">
                    {visible.map((a) => (
                      <li key={a.agentId}>
                        <button type="button" onClick={() => setSelected(a.agentId)} aria-pressed={selected === a.agentId}
                          className={`flex w-full cursor-pointer items-center gap-3 px-2 py-2 text-left hover:bg-slate-50 ${selected === a.agentId ? 'bg-blue-50' : ''}`}>
                          <Dot state={a.state} />
                          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{a.name}</span>
                            <span className="text-xs text-slate-500">{a.code} · {a.position ? fmtAgo(a.lastSeen, now + skew) : 'no location yet'}{a.connected ? ' · connected' : ''}</span></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : <EmptyState title="No agents match" />}
              </Section>
            </div>
          </div>
        )}
      </Async>
      {chosen && <div className="mt-4"><RouteHistory key={chosen.agentId} agentId={chosen.agentId} /></div>}
    </>
  );
}
