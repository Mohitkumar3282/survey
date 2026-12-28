import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../services/api';
import { useFetch, useSocketEvent } from '../../hooks';
import { Async, Confirm, GpsBadge, PageHeader, StatusBadge } from '../../components/common/ui';
import SurveyDetails, { Timeline } from '../../components/common/SurveyDetails';

export default function SurveyView() {
  const { id } = useParams();
  const state = useFetch(`/surveys/${id}`);
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  useSocketEvent('survey:verified', (e) => { if (e._id === id) state.reload(); });

  return (
    <Async state={state}>
      {(s) => (
        <div className="space-y-4">
          <Link to="/agent/surveys" className="text-sm font-semibold text-primary">← My surveys</Link>
          <PageHeader title={s.business?.name || 'Untitled draft'} subtitle={s.surveyId}>
            <StatusBadge status={s.status} />
            <GpsBadge status={s.verification?.gpsStatus} />
          </PageHeader>
          {s.adminRemarks && <p className="rounded-lg bg-amber-50 p-3 text-sm"><strong>Admin remarks:</strong> {s.adminRemarks}</p>}
          {['draft', 'correction_required'].includes(s.status) && (
            <Link to={`/agent/survey/${s._id}`} className="btn-primary btn-lg">{s.status === 'draft' ? 'Continue survey' : 'Make corrections'}</Link>
          )}
          {s.status === 'draft' && <button type="button" className="btn-secondary w-full !text-danger" onClick={() => setDeleting(true)}>Delete draft</button>}
          <SurveyDetails survey={s} />
          <Timeline entries={s.timeline} />
          {deleting && (
            <Confirm title="Delete this draft?" danger confirmLabel="Delete" message="The draft and its photographs are permanently removed." onClose={() => setDeleting(false)}
              onConfirm={async () => {
                try {
                  await api.delete(`/surveys/${id}`);
                  toast.success('Draft deleted');
                  navigate('/agent/surveys', { replace: true });
                } catch (err) {
                  toast.error(errorMessage(err));
                  return false;
                }
              }} />
          )}
        </div>
      )}
    </Async>
  );
}
