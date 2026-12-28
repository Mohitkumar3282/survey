import { useState } from 'react';
import toast from 'react-hot-toast';
import { download, errorMessage } from '../../services/api';
import { useFetch, useFilters } from '../../hooks';
import { Async, Check, EmptyState, Meter, PageHeader, Section, Stat, Tabs } from '../../components/common/ui';
import { BarCard, STATUS_SERIES } from '../../components/admin/charts';
import SurveyFilters from '../../components/admin/SurveyFilters';
import { STATUS_LABELS } from '../../utils/constants';
import { fmtDuration } from '../../utils/format';

const Table = ({ head, rows }) => (rows.length ? (
  <div className="overflow-x-auto">
    <table className="w-full">
      <thead className="border-b border-slate-200"><tr>{head.map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="td">{c}</td>)}</tr>)}</tbody>
    </table>
  </div>
) : <EmptyState title="No data for these filters" />);

function SurveyReport({ filters, view }) {
  const state = useFetch('/reports/surveys', filters);
  return (
    <Async state={state} rows={6}>
      {(r) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
            {[['Surveys', r.summary.total], ['Approved', r.summary.approved], ['Pending', r.summary.pending], ['Rejected', r.summary.rejected],
              ['Correction', r.summary.correction], ['Suspicious', r.summary.suspicious]].map(([l, v]) => <Stat key={l} label={l} value={v} />)}
          </div>
          {view === 'surveys' && (
            <div className="grid gap-4 lg:grid-cols-2">
              <BarCard title="Daily surveys" data={r.daily} />
              <BarCard title="Weekly surveys" data={r.weekly} />
              <BarCard title="Monthly surveys" data={r.monthly} />
              <BarCard title="Area-wise surveys" data={r.area} horizontal />
              <BarCard title="Category-wise businesses" data={r.category} horizontal />
              <BarCard title="Verification status" horizontal data={r.status.map((s) => ({ ...s, name: STATUS_LABELS[s.name] || s.name }))} />
            </div>
          )}
          {view === 'suppliers' && (
            <div className="grid gap-4 lg:grid-cols-2">
              <BarCard title="Suppliers by city" data={r.suppliers} horizontal unit="Suppliers" />
              <BarCard title="Suppliers by source type" data={r.supplierSource} horizontal unit="Suppliers" />
            </div>
          )}
          {view === 'suspicious' && (
            <div className="grid gap-4 lg:grid-cols-2">
              <BarCard title="Risk level" data={r.risk} />
              <BarCard title="Checks triggered" horizontal unit="Times" data={r.flags.map((f) => ({ ...f, name: f.name.replaceAll('_', ' ').toLowerCase() }))} />
            </div>
          )}
        </div>
      )}
    </Async>
  );
}

function AgentReport({ filters, view }) {
  const state = useFetch('/reports/agents', { from: filters.from, to: filters.to });
  return (
    <Async state={state}>
      {(r) => (view === 'agents' ? (
        <div className="space-y-4">
          <BarCard title="Surveys by agent" horizontal series={STATUS_SERIES} data={r.performance.slice(0, 15)} />
          <Section title="Agent performance">
            <Table head={['Agent', 'ID', 'Total', 'Approved', 'Pending', 'Rejected', 'Suspicious']}
              rows={r.performance.map((p) => [p.name, p.agentId, p.total, p.approved, p.pending, p.rejected, p.suspicious])} />
          </Section>
        </div>
      ) : (
        <Section title="Target completion (today and this month)">
          <Table head={['Agent', 'Today', 'This month']} rows={r.targets.map((t) => [t.name,
            <div key="d" className="min-w-40"><Meter label={`${t.today} / ${t.dailyTarget}`} value={t.dailyPct} /></div>,
            <div key="m" className="min-w-40"><Meter label={`${t.month} / ${t.monthlyTarget}`} value={t.monthlyPct} /></div>])} />
        </Section>
      ))}
    </Async>
  );
}

function AttendanceReport({ filters }) {
  const state = useFetch('/reports/attendance', { from: filters.from, to: filters.to });
  return (
    <Async state={state}>
      {(rows) => <Section title="Attendance summary"><Table head={['Agent', 'Days present', 'Duty sessions', 'Working time']} rows={rows.map((r) => [r.name, r.days, r.sessions, fmtDuration(r.minutes)])} /></Section>}
    </Async>
  );
}

const TABS = [['surveys', 'Surveys'], ['agents', 'Agent performance'], ['targets', 'Targets'], ['suppliers', 'Suppliers'], ['suspicious', 'Suspicious'], ['attendance', 'Attendance']];
const EXPORT_TYPE = { surveys: 'surveys', agents: 'agents', targets: 'agents', suppliers: 'suppliers', suspicious: 'suspicious', attendance: 'attendance' };

export default function Reports() {
  const [tab, setTab] = useState('surveys');
  const [filters, setFilter] = useFilters({ from: '', to: '' });
  const [contacts, setContacts] = useState(false);
  const [busy, setBusy] = useState(false);
  const { page: _page, ...query } = filters;

  async function exportIt(format) {
    setBusy(true);
    try {
      await download({ ...query, type: EXPORT_TYPE[tab], format, ...(contacts && { includeContacts: true }) });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Reports and Analytics" subtitle="Calculated from the database for the filters below">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => exportIt('csv')}>Export CSV</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => exportIt('xlsx')}>Export Excel</button>
        <button type="button" className="btn-secondary" onClick={() => window.print()}>Print</button>
      </PageHeader>
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {['surveys', 'suppliers', 'suspicious'].includes(tab)
        ? <SurveyFilters filters={filters} setFilter={setFilter} search={false} />
        : <SurveyDates filters={filters} setFilter={setFilter} />}
      <div className="no-print mb-4 max-w-md">
        <Check label="Include full contact numbers in exports (recorded in the audit log)" checked={contacts} onChange={(e) => setContacts(e.target.checked)} />
      </div>
      {['surveys', 'suppliers', 'suspicious'].includes(tab) && <SurveyReport filters={query} view={tab} />}
      {['agents', 'targets'].includes(tab) && <AgentReport filters={query} view={tab} />}
      {tab === 'attendance' && <AttendanceReport filters={query} />}
    </>
  );
}

function SurveyDates({ filters, setFilter }) {
  return (
    <div className="no-print card mb-4 flex flex-wrap gap-3">
      {['from', 'to'].map((k) => (
        <label key={k} className="text-sm font-medium capitalize">{k}
          <input type="date" className="input mt-1" value={filters[k]} onChange={(e) => setFilter(k, e.target.value)} />
        </label>
      ))}
    </div>
  );
}
