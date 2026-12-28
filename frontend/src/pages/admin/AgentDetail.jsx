import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { assetUrl } from '../../services/api';
import { useFetch, useFilters } from '../../hooks';
import { Async, Badge, PageHeader, Section, Tabs } from '../../components/common/ui';
import { Facts } from '../../components/common/SurveyDetails';
import AgentActions from '../../components/admin/AgentActions';
import PerformancePanel from '../../components/common/PerformancePanel';
import AttendanceTable from '../../components/common/AttendanceTable';
import RouteHistory from '../../components/admin/RouteHistory';
import SurveyTable from '../../components/admin/SurveyTable';
import { fmtDate, fmtDateTime } from '../../utils/format';

function Surveys({ agentId }) {
  const [filters, setFilter] = useFilters({ sort: '-submittedAt' });
  const state = useFetch('/surveys', { ...filters, agent: agentId });
  return <SurveyTable state={state} filters={filters} setFilter={setFilter} hideAgent />;
}

function AgentAttendance({ agentId }) {
  const [filters, setFilter] = useFilters({});
  const state = useFetch('/attendance', { ...filters, agent: agentId });
  return <AttendanceTable state={state} filters={filters} setFilter={setFilter} />;
}

function Performance({ agentId }) {
  const state = useFetch(`/agents/${agentId}/performance`);
  return <Async state={state}>{(d) => <PerformancePanel data={d} />}</Async>;
}

export default function AgentDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get('tab') || 'profile');
  const state = useFetch(`/agents/${id}`);

  return (
    <Async state={state}>
      {(a) => (
        <>
          <Link to="/admin/agents" className="text-sm font-semibold text-primary">← All agents</Link>
          <PageHeader title={a.name} subtitle={`${a.agentId} · ${a.email}`}>
            <AgentActions agent={a} onChanged={state.reload} showLabels />
          </PageHeader>
          <Tabs value={tab} onChange={setTab} tabs={[['profile', 'Profile'], ['surveys', 'Surveys'], ['performance', 'Performance'], ['attendance', 'Attendance'], ['locations', 'Location history']]} />
          {tab === 'profile' && (
            <Section>
              <div className="mb-4 flex items-center gap-3">
                {a.photoUrl && <img src={assetUrl(a.photoUrl)} alt={a.name} className="size-20 rounded-full object-cover" />}
                <Badge tone={a.status === 'active' ? 'green' : 'grey'}>{a.status}</Badge>
                {a.mustChangePassword && <Badge tone="amber">Temporary password not yet changed</Badge>}
              </div>
              <Facts items={[['Mobile', a.phone], ['Alternate mobile', a.alternatePhone], ['Email', a.email], ['Address', a.address], ['City', a.city], ['State', a.state],
                ['PIN code', a.pinCode], ['Joining date', fmtDate(a.joiningDate)], ['Daily target', a.dailyTarget], ['Monthly target', a.monthlyTarget],
                ['Assigned areas', a.assignedAreas.map((x) => x.name)], ['Last login', fmtDateTime(a.lastLogin)]]} />
            </Section>
          )}
          {tab === 'surveys' && <Surveys agentId={id} />}
          {tab === 'performance' && <Performance agentId={id} />}
          {tab === 'attendance' && <AgentAttendance agentId={id} />}
          {tab === 'locations' && <RouteHistory agentId={id} />}
        </>
      )}
    </Async>
  );
}
