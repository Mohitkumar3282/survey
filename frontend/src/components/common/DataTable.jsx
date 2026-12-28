import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { EmptyState, ErrorState, Field, Skeleton } from './ui';

export function Pagination({ meta, onPage }) {
  if (!meta || !meta.total) return null;
  return (
    <div className="no-print flex items-center justify-between gap-2 px-3 py-3 text-sm text-slate-600">
      <span>{meta.total} record{meta.total === 1 ? '' : 's'} · page {meta.page} of {meta.pages}</span>
      <div className="flex gap-2">
        <button type="button" className="btn-secondary" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} aria-label="Previous page"><ChevronLeft className="size-4" /></button>
        <button type="button" className="btn-secondary" disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)} aria-label="Next page"><ChevronRight className="size-4" /></button>
      </div>
    </div>
  );
}

/**
 * columns: { key, header, render?(row), sort? }
 * state: useFetch result; filters/setFilter: useFilters.
 */
export default function DataTable({ columns, state, filters, setFilter, empty }) {
  const rows = state.data || [];
  const sort = filters?.sort || '';
  const toggle = (field) => setFilter('sort', sort === field ? `-${field}` : field);

  if (state.error && !state.data) return <ErrorState message={state.error} onRetry={state.reload} />;
  return (
    <div className="card overflow-hidden p-0">
      {state.loading && !state.data ? <Skeleton rows={6} /> : (
        <div className={`overflow-x-auto ${state.loading ? 'opacity-60' : ''}`}>
          <table className="w-full">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                {columns.map((c) => (
                  <th key={c.key} scope="col" className="th" aria-sort={sort.replace('-', '') === c.sort ? (sort.startsWith('-') ? 'descending' : 'ascending') : undefined}>
                    {c.sort ? (
                      <button type="button" className="inline-flex cursor-pointer items-center gap-1 uppercase" onClick={() => toggle(c.sort)}>
                        {c.header}
                        {sort === c.sort && <ArrowUp className="size-3" />}
                        {sort === `-${c.sort}` && <ArrowDown className="size-3" />}
                      </button>
                    ) : c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row._id} className="hover:bg-slate-50">
                  {columns.map((c) => <td key={c.key} className="td">{c.render ? c.render(row) : row[c.key] ?? '—'}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!state.loading && !rows.length && <EmptyState title={empty || 'No records found'}>Try changing the filters.</EmptyState>}
      <Pagination meta={state.meta} onPage={(p) => setFilter('page', p)} />
    </div>
  );
}

export function FilterBar({ children, search, onSearch, placeholder = 'Search…' }) {
  return (
    <div className="no-print card mb-4 flex flex-wrap items-end gap-3">
      {onSearch && (
        <label className="relative min-w-52 flex-1">
          <span className="sr-only">Search</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input type="search" className="input !pl-9" placeholder={placeholder} value={search} onChange={(e) => onSearch(e.target.value)} />
        </label>
      )}
      {children}
    </div>
  );
}

export const Filter = ({ label, value, onChange, options, type }) => (
  <Field label={label} className="min-w-36" as={options ? 'select' : 'input'} type={type} options={options} value={value || ''} onChange={(e) => onChange(e.target.value)} />
);
