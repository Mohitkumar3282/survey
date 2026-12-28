import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BadgeCheck, Building2, CalendarDays, ClipboardList, Clock, Map, UserCheck, Users, UserX, Wifi, XCircle } from 'lucide-react';
import { useFetch, useSocketEvent } from '../../hooks';
import { Async, EmptyState, Meter, PageHeader, RiskBadge, Section, Stat, StatusBadge } from '../../components/common/ui';
import { BarCard } from '../../components/admin/charts';
import MapView from '../../components/common/MapView';
import { fmtAgo, fmtDateTime } from '../../utils/format';

const STATS = [
  ['totalAgents', 'Total agents', Users], ['activeAgents', 'Active agents', UserCheck], ['onlineAgents', 'Online agents', Wifi, 'text-green-700 bg-green-50'],
  ['offlineAgents', 'Offline agents', UserX, 'text-slate-600 bg-slate-100'], ['totalSurveys', 'Total surveys', ClipboardList], ['todaySurveys', "Today's surveys", CalendarDays],
  ['pending', 'Pending verification', Clock, 'text-amber-700 bg-amber-50'], ['approved', 'Approved surveys', BadgeCheck, 'text-green-700 bg-green-50'],
  ['rejected', 'Rejected surveys', XCircle, 'text-red-700 bg-red-50'], ['flagged', 'Flagged surveys', AlertTriangle, 'text-amber-700 bg-amber-50'],
  ['totalBusinesses', 'Total businesses', Building2], ['areasCovered', 'Areas covered', Map],
];

export default function Dashboard() {
  const state = useFetch('/dashboard/admin');
  useSocketEvent('survey:submitted', state.reload);
  useSocketEvent('survey:verified', state.reload);
  useSocketEvent('agent:online', state.reload);
  useSocketEvent('agent:offline', state.reload);
  useSocketEvent('agent:duty:start', state.reload);
  useSocketEvent('agent:duty:end', state.reload);

  const markers = useMemo(() => (state.data?.liveMap || []).map((a) => ({
    id: a.agentId, position: a.position, color: '#16a34a', label: `${a.name} · ${fmtAgo(a.lastSeen)}`,
  })), [state.data]);

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Live figures from the survey database">
        <button type="button" className="btn-secondary" onClick={() => state.reload()}>Refresh</button>
      </PageHeader>
      <Async state={state} rows={8}>
        {({ stats, charts, recent, activities }) => (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              {STATS.map(([key, label, icon, tone]) => <Stat key={key} label={label} value={stats[key]} icon={icon} tone={tone} />)}
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <BarCard title="Daily submissions (14 days)" data={charts.daily} />
              <BarCard title="Weekly growth (8 weeks)" data={charts.weekly} />
              <BarCard title="Monthly growth" data={charts.monthly} />
              <BarCard title="Approval and rejection" data={charts.approval} />
              <BarCard title="Business categories" data={charts.category} horizontal />
              <BarCard title="Area-wise surveys" data={charts.area} horizontal />
              <BarCard title="Top agents by survey status" data={charts.performance} horizontal series={[
                { key: 'approved', label: 'Approved', color: '#15803d' }, { key: 'pending', label: 'Pending', color: '#f59e0b' }, { key: 'rejected', label: 'Rejected', color: '#dc2626' },
              ]} />
              <Section title="This month's target completion">
                <p className="mb-3 text-4xl font-extrabold">{charts.targetCompletion}%</p>
                <Meter label="All active agents" value={charts.targetCompletion} />
                <Link to="/admin/reports" className="mt-4 inline-block text-sm font-semibold text-primary">Target report →</Link>
              </Section>
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              <Section title="Recent surveys" className="lg:col-span-2" actions={<Link className="text-sm font-semibold text-primary" to="/admin/surveys">View all</Link>}>
                {recent.length ? (
                  <ul className="divide-y divide-slate-100">
                    {recent.map((s) => (
                      <li key={s._id}>
                        <Link to={`/admin/surveys/${s._id}`} className="flex flex-wrap items-center justify-between gap-2 py-2 hover:bg-slate-50">
                          <span><span className="block text-sm font-semibold">{s.business?.name}</span><span className="text-xs text-slate-500">{s.surveyId} · {s.agent?.name} · {fmtDateTime(s.submittedAt)}</span></span>
                          <span className="flex gap-2"><RiskBadge level={s.riskLevel} /><StatusBadge status={s.status} /></span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : <EmptyState title="No surveys submitted yet" />}
              </Section>
              <Section title="Recent activity">
                {activities.length ? (
                  <ul className="space-y-2 text-sm">
                    {activities.map((a) => <li key={a._id}><p><strong>{a.userName}</strong>: {a.summary || a.action}</p><p className="text-xs text-slate-500">{fmtDateTime(a.createdAt)}</p></li>)}
                  </ul>
                ) : <EmptyState title="No activity yet" />}
              </Section>
            </div>
            <Section title={`On-duty agents (${markers.length})`} actions={<Link className="text-sm font-semibold text-primary" to="/admin/tracking">Open live tracking</Link>}>
              <MapView markers={markers} className="h-72" />
              <p className="mt-2 text-xs text-slate-500">Markers show each agent&apos;s last reported position; hover to see how old it is.</p>
            </Section>
          </div>
        )}
      </Async>
    </>
  );
}
