import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Store } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, assetUrl, download, errorMessage } from '../../services/api';
import { useDebounce, useFetch, useFilters } from '../../hooks';
import { Async, EmptyState, PageHeader, Section, Tabs } from '../../components/common/ui';
import DataTable, { Filter, Pagination } from '../../components/common/DataTable';
import SurveyFilters from '../../components/admin/SurveyFilters';
import MapView from '../../components/common/MapView';
import { BUSINESS_TYPES } from '../../utils/constants';
import { fmtDate } from '../../utils/format';

const names = (list, fallback = '—') => list?.map((x) => x.name).filter(Boolean).join(', ') || fallback;
const Name = ({ b }) => <Link to={`/admin/surveys/${b._id}`} className="font-semibold text-primary">{b.business.name}</Link>;

const columns = [
  { key: 'business', header: 'Business', sort: 'business.name', render: (b) => <Name b={b} /> },
  { key: 'owner', header: 'Owner / contact', render: (b) => <span>{b.owner?.name}<br /><a className="text-xs text-primary" href={`tel:${b.owner?.mobile}`}>{b.owner?.mobile}</a></span> },
  { key: 'category', header: 'Category / type', render: (b) => <span>{b.business.category}<br /><span className="text-xs text-slate-500">{b.business.types?.join(', ')}</span></span> },
  { key: 'location', header: 'Location', render: (b) => `${b.address?.locality || b.address?.market || ''} ${b.address?.city || ''}` },
  { key: 'products', header: 'Products', render: (b) => names(b.products) },
  { key: 'suppliers', header: 'Suppliers', render: (b) => names(b.suppliers) },
  { key: 'submittedAt', header: 'Surveyed', sort: 'submittedAt', render: (b) => fmtDate(b.submittedAt) },
  { key: 'agent', header: 'Agent', render: (b) => b.agent?.name },
];

function Duplicates() {
  const state = useFetch('/surveys/duplicates');
  async function resolve(id, body, message) {
    try {
      await api.patch(`/surveys/${id}/verify`, body);
      toast.success(message);
      state.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  return (
    <Async state={state}>
      {(groups) => (groups.length ? (
        <div className="space-y-4">
          {groups.map((g, i) => (
            <Section key={i} title={`${g.reason} (${g.count} records)`}>
              <ul className="divide-y divide-slate-100">
                {g.records.map((r, index) => (
                  <li key={r._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span><Link className="font-semibold text-primary" to={`/admin/surveys/${r._id}`}>{r.surveyId}</Link> · {r.business} · {r.owner} · {r.mobile} · {r.pinCode}</span>
                    <span className="flex gap-2">
                      {index > 0 && <button type="button" className="btn-secondary" onClick={() => resolve(r._id, { action: 'mark_duplicate', duplicateOf: g.records[0]._id }, 'Marked as duplicate')}>Duplicate of {g.records[0].surveyId}</button>}
                      <button type="button" className="btn-secondary" onClick={() => resolve(r._id, { action: 'not_duplicate' }, 'Marked as distinct')}>Not a duplicate</button>
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          ))}
        </div>
      ) : <div className="card"><EmptyState title="No possible duplicates to review" /></div>)}
    </Async>
  );
}

export default function Directory() {
  const [view, setView] = useState('list');
  const [filters, setFilter] = useFilters({ search: '', sort: '-submittedAt', businessType: '' });
  const params = { ...filters, search: useDebounce(filters.search), view, limit: view === 'list' ? 10 : 12 };
  const state = useFetch(view === 'duplicates' ? null : '/surveys/directory', params);

  const exportIt = (format) => download({ ...params, type: 'businesses', format, includeContacts: true }).catch((err) => toast.error(errorMessage(err)));

  return (
    <>
      <PageHeader title="Business Directory" subtitle="Approved, non-duplicate survey records">
        <button type="button" className="btn-secondary" onClick={() => exportIt('csv')}>Export CSV</button>
        <button type="button" className="btn-secondary" onClick={() => exportIt('xlsx')}>Export Excel</button>
      </PageHeader>
      <Tabs value={view} onChange={(v) => { setView(v); setFilter('page', 1); }} tabs={[['list', 'List'], ['cards', 'Cards'], ['map', 'Map'], ['duplicates', 'Possible duplicates']]} />
      {view === 'duplicates' ? <Duplicates /> : (
        <>
          <SurveyFilters filters={filters} setFilter={setFilter} status={false}>
            <Filter label="Business type" value={filters.businessType} onChange={(v) => setFilter('businessType', v)} options={[['', 'All types'], ...BUSINESS_TYPES]} />
          </SurveyFilters>
          {view === 'list' && <DataTable columns={columns} state={state} filters={filters} setFilter={setFilter} empty="No approved businesses yet" />}
          {view === 'cards' && (
            <Async state={state}>
              {(items) => (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {items.map((b) => (
                      <article key={b._id} className="card">
                        {b.photoUrl ? <img src={assetUrl(b.photoUrl)} alt={`${b.business.name} shop front`} className="mb-3 h-36 w-full rounded-lg object-cover" />
                          : <div className="mb-3 grid h-36 place-items-center rounded-lg bg-slate-100 text-slate-400"><Store /></div>}
                        <h2><Name b={b} /></h2>
                        <p className="text-sm text-slate-600">{b.business.category} · {b.business.types?.join(', ')}</p>
                        <p className="mt-1 text-sm">{b.owner?.name} · {b.owner?.mobile}</p>
                        <p className="text-sm text-slate-500">{b.address?.fullAddress}</p>
                        <p className="mt-2 text-xs text-slate-500">Products: {names(b.products)}<br />Suppliers: {names(b.suppliers)}<br />Surveyed {fmtDate(b.submittedAt)} by {b.agent?.name}</p>
                      </article>
                    ))}
                  </div>
                  {!items.length && <div className="card"><EmptyState title="No approved businesses yet" /></div>}
                  <Pagination meta={state.meta} onPage={(p) => setFilter('page', p)} />
                </>
              )}
            </Async>
          )}
          {view === 'map' && (
            <Async state={state}>
              {(items) => (
                <MapView className="h-[65vh]" fitKey={`dir-${items.length}`} markers={items.filter((b) => b.position).map((b) => ({
                  id: b._id, position: b.position, label: b.business.name,
                  popup: <div><Name b={b} /><br />{b.business.category}<br />{b.owner?.name} · {b.owner?.mobile}<br />{b.address?.fullAddress}</div>,
                }))} />
              )}
            </Async>
          )}
        </>
      )}
    </>
  );
}
