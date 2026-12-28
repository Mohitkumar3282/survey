import { Link } from 'react-router-dom';
import { Flag } from 'lucide-react';
import DataTable from '../common/DataTable';
import { GpsBadge, RiskBadge, StatusBadge } from '../common/ui';
import { fmtDateTime } from '../../utils/format';

export default function SurveyTable({ state, filters, setFilter, hideAgent }) {
  const columns = [
    { key: 'surveyId', header: 'Survey ID', sort: 'surveyId', render: (s) => <Link className="font-semibold whitespace-nowrap text-primary" to={`/admin/surveys/${s._id}`}>{s.surveyId}</Link> },
    { key: 'business', header: 'Business', sort: 'business.name', render: (s) => <span>{s.business?.name} {s.flagged && <Flag className="inline size-3.5 text-danger" aria-label="Flagged" />}</span> },
    { key: 'owner', header: 'Owner / mobile', render: (s) => <span>{s.owner?.name}<br /><span className="text-xs text-slate-500">{s.owner?.mobile}</span></span> },
    { key: 'category', header: 'Category', render: (s) => s.business?.category },
    { key: 'area', header: 'Area', render: (s) => s.area?.name || '—' },
    ...(hideAgent ? [] : [{ key: 'agent', header: 'Agent', render: (s) => s.agent?.name }]),
    { key: 'submittedAt', header: 'Submitted', sort: 'submittedAt', render: (s) => fmtDateTime(s.submittedAt) },
    { key: 'gps', header: 'GPS', render: (s) => <GpsBadge status={s.verification?.gpsStatus} /> },
    { key: 'risk', header: 'Risk', sort: 'riskScore', render: (s) => <RiskBadge level={s.riskLevel} score={s.riskScore} /> },
    { key: 'status', header: 'Status', sort: 'status', render: (s) => <StatusBadge status={s.status} /> },
    { key: 'actions', header: 'Actions', render: (s) => <Link className="btn-secondary" to={`/admin/surveys/${s._id}`}>{s.status === 'pending_verification' ? 'Review' : 'View'}</Link> },
  ];
  return <DataTable columns={columns} state={state} filters={filters} setFilter={setFilter} empty="No surveys found" />;
}
