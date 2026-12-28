import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Send, Smartphone, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { errorMessage } from '../../services/api';
import { deleteLocalDraft, listLocalDrafts } from '../../services/drafts';
import { submitDraft } from '../../services/surveySync';
import { useDebounce, useFetch, useFilters, useSocketEvent } from '../../hooks';
import { Async, Confirm, EmptyState, PageHeader, Section, StatusBadge } from '../../components/common/ui';
import { Filter, FilterBar, Pagination } from '../../components/common/DataTable';
import { STATUS_LABELS } from '../../utils/constants';
import { fmtDateTime } from '../../utils/format';
import { selectOnline } from '../../store';

export default function MySurveys() {
  const userId = useSelector((s) => s.auth.user._id);
  const online = useSelector(selectOnline);
  const [params] = useSearchParams();
  const [filters, setFilter] = useFilters({ search: '', status: params.get('status') || '' });
  const state = useFetch('/surveys/my', { ...filters, search: useDebounce(filters.search) });
  const [local, setLocal] = useState([]);
  const [sending, setSending] = useState('');
  const [discard, setDiscard] = useState(null);
  useSocketEvent('survey:verified', state.reload);

  const loadLocal = useCallback(() => listLocalDrafts(userId).then((d) => setLocal(d.sort((a, b) => b.savedAt - a.savedAt))), [userId]);
  useEffect(() => { loadLocal(); }, [loadLocal]);

  async function submit(draft) {
    setSending(draft.clientRequestId);
    try {
      const survey = await submitDraft(draft.clientRequestId);
      await deleteLocalDraft(draft.clientRequestId);
      toast.success(`${survey.surveyId} submitted`);
      state.reload();
    } catch (err) {
      toast.error(err.geoCode ? err.message : errorMessage(err), { duration: 7000 });
    } finally {
      setSending('');
      loadLocal();
    }
  }

  const localIds = new Set(local.map((d) => d.clientRequestId));

  return (
    <>
      <PageHeader title="My Surveys" />
      {local.length > 0 && (
        <Section title={`On this device (${local.length})`} className="mb-4">
          <ul className="divide-y divide-slate-100">
            {local.map((d) => (
              <li key={d.clientRequestId} className="flex items-center gap-2 py-2">
                <Smartphone className="size-5 shrink-0 text-slate-400" aria-hidden />
                <Link to={`/agent/survey/${d.clientRequestId}`} className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-primary">{d.data.business?.name || 'Untitled draft'}</span>
                  <span className="text-xs text-slate-500">{d.queued ? 'Waiting to be submitted' : 'Unfinished'} · {fmtDateTime(d.savedAt)}</span>
                </Link>
                {d.queued && <button type="button" className="btn-success" disabled={!online || Boolean(sending)} onClick={() => submit(d)}><Send className="size-4" />{sending === d.clientRequestId ? 'Sending…' : 'Submit'}</button>}
                <button type="button" className="btn-secondary !px-2.5 !text-danger" aria-label="Delete from this device" onClick={() => setDiscard(d)}><Trash2 className="size-4" /></button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500">Submitting takes a fresh GPS fix, so submit while you are still at the shop where possible.</p>
        </Section>
      )}

      <FilterBar search={filters.search} onSearch={(v) => setFilter('search', v)} placeholder="Business, owner or survey ID">
        <Filter label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} options={[['', 'All'], ...Object.entries(STATUS_LABELS)]} />
      </FilterBar>
      <Async state={state}>
        {(items) => {
          const rows = items.filter((s) => !localIds.has(s.clientRequestId));
          return (
            <div className="space-y-2">
              {rows.map((s) => (
                <Link key={s._id} to={`/agent/surveys/${s._id}`} className="card block">
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-semibold">{s.business?.name || 'Untitled draft'}</span>
                    <StatusBadge status={s.status} />
                  </span>
                  <span className="text-xs text-slate-500">{s.surveyId} · {s.business?.category || 'No category'} · {fmtDateTime(s.submittedAt || s.createdAt)}</span>
                  {s.adminRemarks && <span className="mt-1 block text-sm text-amber-800">{s.adminRemarks}</span>}
                </Link>
              ))}
              {!rows.length && <div className="card"><EmptyState title="No surveys found" /></div>}
              <Pagination meta={state.meta} onPage={(p) => setFilter('page', p)} />
            </div>
          );
        }}
      </Async>
      {discard && (
        <Confirm title="Delete from this device?" danger confirmLabel="Delete" message="Answers and photos that have not reached the server will be lost."
          onClose={() => setDiscard(null)} onConfirm={async () => { await deleteLocalDraft(discard.clientRequestId); await loadLocal(); }} />
      )}
    </>
  );
}
