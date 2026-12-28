import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, Inbox, Loader2, X } from 'lucide-react';
import { STATUS_LABELS, GPS_LABELS } from '../../utils/constants';

export function Spinner({ label = 'Loading' }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 p-8 text-sm text-slate-500">
      <Loader2 className="size-5 animate-spin" aria-hidden /> {label}…
    </div>
  );
}

export const Skeleton = ({ rows = 4 }) => (
  <div aria-busy="true" aria-label="Loading" className="space-y-3 p-2">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-200/70" />)}
  </div>
);

export const ErrorState = ({ message, onRetry }) => (
  <div role="alert" className="card flex flex-col items-center gap-3 text-center">
    <AlertCircle className="size-8 text-danger" aria-hidden />
    <p className="text-sm text-slate-700">{message}</p>
    {onRetry && <button type="button" className="btn-secondary" onClick={() => onRetry()}>Try again</button>}
  </div>
);

export const EmptyState = ({ title = 'Nothing here yet', children }) => (
  <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
    <Inbox className="size-8 text-slate-400" aria-hidden />
    <p className="font-semibold text-slate-700">{title}</p>
    <div className="text-sm text-slate-500">{children}</div>
  </div>
);

/** Renders loading, error or content for a useFetch result. */
export function Async({ state, children, rows }) {
  if (state.loading && !state.data) return <Skeleton rows={rows} />;
  if (state.error && !state.data) return <ErrorState message={state.error} onRetry={state.reload} />;
  return state.data ? children(state.data) : null;
}

export const PageHeader = ({ title, subtitle, children }) => (
  <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-xl font-bold sm:text-2xl">{title}</h1>
      {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
    </div>
    <div className="no-print flex flex-wrap items-center gap-2">{children}</div>
  </div>
);

export const Section = ({ title, actions, children, className = '' }) => (
  <section className={`card ${className}`}>
    {(title || actions) && (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        {actions}
      </div>
    )}
    {children}
  </section>
);

export const Stat = ({ label, value, icon: Icon, tone = 'text-primary bg-blue-50' }) => (
  <div className="card flex items-center gap-3">
    {Icon && <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${tone}`}><Icon className="size-5" aria-hidden /></span>}
    <div className="min-w-0">
      <p className="text-2xl leading-tight font-bold">{value ?? '—'}</p>
      <p className="truncate text-xs text-slate-500" title={label}>{label}</p>
    </div>
  </div>
);

const TONES = {
  green: 'bg-green-100 text-green-800', red: 'bg-red-100 text-red-800', amber: 'bg-amber-100 text-amber-900',
  blue: 'bg-blue-100 text-blue-800', grey: 'bg-slate-100 text-slate-700',
};
export const Badge = ({ tone = 'grey', children }) => (
  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}>{children}</span>
);
const STATUS_TONE = { draft: 'grey', submitted: 'blue', pending_verification: 'amber', approved: 'green', rejected: 'red', correction_required: 'amber' };
export const StatusBadge = ({ status }) => <Badge tone={STATUS_TONE[status]}>{STATUS_LABELS[status] || status}</Badge>;
export const RiskBadge = ({ level = 'low', score }) => (
  <Badge tone={{ low: 'green', medium: 'amber', high: 'red' }[level]}>{level} risk{score != null ? ` · ${score}` : ''}</Badge>
);
export const GpsBadge = ({ status = 'pending' }) => (
  <Badge tone={{ verified: 'green', warning: 'amber', failed: 'red', unverified_offline: 'amber' }[status] || 'grey'}>{GPS_LABELS[status]}</Badge>
);

/** Labelled form control. `register` props from react-hook-form are spread straight through. */
export function Field({ label, error, as = 'input', options, className = '', hint, ...props }) {
  const id = useId();
  const Tag = as;
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}{props.required && <span className="text-danger"> *</span>}</label>
      {as === 'select' ? (
        <select id={id} className="input" aria-invalid={Boolean(error)} {...props}>
          {options.map((o) => {
            const [value, text] = Array.isArray(o) ? o : [o, o || 'Select…'];
            return <option key={value} value={value}>{text}</option>;
          })}
        </select>
      ) : (
        <Tag id={id} className="input" aria-invalid={Boolean(error)} {...props} />
      )}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && <p role="alert" className="mt-1 text-xs font-medium text-danger">{error.message || error}</p>}
    </div>
  );
}

export const Check = ({ label, ...props }) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
    <input type="checkbox" className="size-5 shrink-0 accent-primary" {...props} />
    <span>{label}</span>
  </label>
);

export function Modal({ title, onClose, children, wide }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const previous = document.activeElement;
    const dialog = ref.current;
    dialog.showModal();
    const cancel = (e) => { e.preventDefault(); close.current(); };
    dialog.addEventListener('cancel', cancel);
    return () => {
      dialog.removeEventListener('cancel', cancel);
      dialog.close();
      previous?.focus?.();
    };
  }, []);
  return (
    <dialog ref={ref} aria-label={title} className={`m-auto max-h-[90vh] w-[calc(100%-1.5rem)] overflow-auto rounded-xl p-0 shadow-xl backdrop:bg-slate-900/50 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <h2 className="font-semibold">{title}</h2>
        <button type="button" aria-label="Close" className="grid size-9 cursor-pointer place-items-center rounded-lg hover:bg-slate-100" onClick={onClose}><X className="size-5" /></button>
      </div>
      <div className="p-4">{children}</div>
    </dialog>
  );
}

/** Confirmation dialog, optionally asking for a reason. */
export function Confirm({ title, message, confirmLabel = 'Confirm', danger, askReason, reasonRequired = askReason, onConfirm, onClose }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      if ((await onConfirm(reason.trim())) !== false) onClose();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm text-slate-600">{message}</p>
      {askReason && <Field label="Reason" as="textarea" rows={3} className="mt-3" value={reason} required={reasonRequired} onChange={(e) => setReason(e.target.value)} />}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
        <button type="button" className={danger ? 'btn-danger' : 'btn-primary'} disabled={busy || (reasonRequired && !reason.trim())} onClick={run}>
          {busy && <Loader2 className="size-4 animate-spin" />} {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export const Tabs = ({ tabs, value, onChange }) => (
  <div role="tablist" className="no-print mb-4 flex gap-1 overflow-x-auto border-b border-slate-200">
    {tabs.map(([key, label]) => (
      <button key={key} type="button" role="tab" aria-selected={value === key} onClick={() => onChange(key)}
        className={`cursor-pointer border-b-2 px-4 py-2 text-sm font-semibold whitespace-nowrap ${value === key ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
        {label}
      </button>
    ))}
  </div>
);

export const Meter = ({ label, value, detail }) => (
  <div>
    <div className="mb-1 flex justify-between gap-2 text-sm">
      <span className="truncate font-medium">{label}</span>
      <span className="whitespace-nowrap text-slate-500">{detail ?? `${value}%`}</span>
    </div>
    <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-2 overflow-hidden rounded-full bg-blue-100">
      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  </div>
);
