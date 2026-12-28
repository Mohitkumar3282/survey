import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../services/api';
import { useFetch } from '../../hooks';
import { Async, Confirm, Field, Modal, PageHeader, StatusBadge } from '../../components/common/ui';
import SurveyDetails, { Timeline, VerificationPanel } from '../../components/common/SurveyDetails';

const ACTIONS = [
  { key: 'approve', label: 'Approve', style: 'btn-success', from: ['pending_verification', 'submitted'] },
  { key: 'reject', label: 'Reject', style: 'btn-danger', reason: true, from: ['pending_verification', 'submitted', 'correction_required'] },
  { key: 'request_correction', label: 'Request correction', style: 'btn-secondary', reason: true, from: ['pending_verification', 'approved', 'rejected'] },
  { key: 'reopen', label: 'Reopen', style: 'btn-secondary', reason: true, from: ['approved', 'rejected'] },
];

function DuplicateDialog({ survey, onClose, onConfirm }) {
  const [search, setSearch] = useState(survey.owner?.mobile || '');
  const matches = useFetch('/surveys', { search, limit: 10 });
  const [original, setOriginal] = useState('');
  const options = (matches.data || []).filter((s) => s._id !== survey._id);
  return (
    <Modal title="Mark as duplicate" onClose={onClose}>
      <Field label="Find the original survey" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Field label="Original survey" as="select" className="mt-3" value={original} onChange={(e) => setOriginal(e.target.value)}
        options={[['', options.length ? 'Select…' : 'No matches'], ...options.map((s) => [s._id, `${s.surveyId} · ${s.business?.name}`])]} />
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
        <button type="button" className="btn-primary" disabled={!original} onClick={() => onConfirm(original)}>Mark duplicate</button>
      </div>
    </Modal>
  );
}

export default function SurveyDetail() {
  const { id } = useParams();
  const state = useFetch(`/surveys/${id}`);
  const area = useFetch(state.data?.area ? `/areas/${state.data.area._id}` : null);
  const [dialog, setDialog] = useState(null);

  async function act(action, extra = {}) {
    try {
      await api.patch(`/surveys/${id}/verify`, { action, ...extra });
      toast.success('Survey updated');
      await state.reload();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    }
  }

  async function erase(reason) {
    try {
      await api.delete(`/surveys/${id}`, { data: { reason } });
      toast.success('Personal data removed');
      await state.reload();
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    }
  }

  return (
    <Async state={state} rows={8}>
      {(s) => (
        <>
          <Link to="/admin/surveys" className="text-sm font-semibold text-primary">← All surveys</Link>
          <PageHeader title={s.business?.name} subtitle={`${s.surveyId} · ${s.agent?.name} · ${s.area?.name || 'No area'}`}>
            <StatusBadge status={s.status} />
            <button type="button" className="btn-secondary" onClick={() => window.print()}>Print</button>
          </PageHeader>

          <div className="no-print card mb-4 flex flex-wrap gap-2">
            {ACTIONS.filter((a) => a.from.includes(s.status)).map((a) => (
              <button key={a.key} type="button" className={a.style} onClick={() => (a.reason ? setDialog(a) : act(a.key))}>{a.label}</button>
            ))}
            {s.flagged
              ? <button type="button" className="btn-secondary" onClick={() => act('unflag')}>Clear flag</button>
              : <button type="button" className="btn-secondary" onClick={() => setDialog({ key: 'flag', label: 'Flag for manual review' })}>Flag for review</button>}
            {s.duplicateOf
              ? <button type="button" className="btn-secondary" onClick={() => act('not_duplicate')}>Not a duplicate</button>
              : <button type="button" className="btn-secondary" onClick={() => setDialog({ key: 'mark_duplicate' })}>Mark duplicate</button>}
            {!s.anonymisedAt && <button type="button" className="btn-secondary !text-danger" onClick={() => setDialog({ key: 'erase' })}>Remove personal data</button>}
          </div>

          {s.adminRemarks && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm"><strong>Admin remarks:</strong> {s.adminRemarks}</p>}
          {s.duplicateOf && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm">Marked as a duplicate of <Link className="font-semibold text-primary" to={`/admin/surveys/${s.duplicateOf}`}>another survey</Link>.</p>}

          <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
            <div className="space-y-4">
              <VerificationPanel survey={s} />
              <SurveyDetails survey={s} areas={area.data ? [area.data] : []} />
            </div>
            <Timeline entries={s.timeline} />
          </div>

          {dialog?.key === 'mark_duplicate' && (
            <DuplicateDialog survey={s} onClose={() => setDialog(null)} onConfirm={async (duplicateOf) => { if (await act('mark_duplicate', { duplicateOf })) setDialog(null); }} />
          )}
          {dialog?.key === 'erase' && (
            <Confirm title="Remove personal data?" danger askReason confirmLabel="Remove permanently" onClose={() => setDialog(null)} onConfirm={erase}
              message="Owner details, supplier contacts, financial answers and photographs are permanently deleted. This cannot be undone." />
          )}
          {dialog && !['mark_duplicate', 'erase'].includes(dialog.key) && (
            <Confirm title={dialog.label} askReason danger={dialog.key === 'reject'} confirmLabel={dialog.label} onClose={() => setDialog(null)}
              message="The reason is recorded in the audit trail and shared with the agent where relevant."
              onConfirm={(reason) => act(dialog.key, { reason })} />
          )}
        </>
      )}
    </Async>
  );
}
