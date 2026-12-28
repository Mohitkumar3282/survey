import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../services/api';
import { useDebounce, useFetch, useFilters } from '../../hooks';
import { Async, Field, PageHeader, Section, Tabs } from '../../components/common/ui';
import DataTable, { FilterBar } from '../../components/common/DataTable';
import { fmtDateTime } from '../../utils/format';

const SETTINGS = [
  ['gpsMaxAccuracy', 'Maximum GPS uncertainty (metres)', 5, 5000],
  ['gpsMaxAge', 'Maximum location age (seconds)', 5, 600],
  ['allowedSurveyDistance', 'Allowed survey location difference (metres)', 10, 5000],
  ['trackingInterval', 'Tracking interval (seconds)', 10, 120],
  ['staleAfter', 'Mark connection lost after (seconds)', 30, 3600],
  ['minSurveyInterval', 'Flag surveys submitted closer than (seconds)', 0, 3600],
  ['minSurveyDuration', 'Flag surveys completed faster than (seconds)', 0, 3600],
  ['maxTravelSpeedKmh', 'Maximum realistic travel speed (km/h)', 10, 500],
  ['locationRetentionDays', 'Keep location history for (days)', 1, 1825],
];

function Rules() {
  const state = useFetch('/settings');
  const { register, handleSubmit, reset, formState: { errors, isSubmitting, isDirty } } = useForm();
  useEffect(() => { if (state.data) reset(state.data); }, [state.data, reset]);

  async function save(values) {
    try {
      const res = await api.patch('/settings', Object.fromEntries(SETTINGS.map(([k]) => [k, values[k]])));
      reset(res.data.data);
      toast.success('Settings saved');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <Async state={state}>
      {() => (
        <Section title="GPS, verification and retention rules">
          <form onSubmit={handleSubmit(save)} noValidate className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SETTINGS.map(([key, label, min, max]) => (
              <Field key={key} label={label} type="number" error={errors[key]}
                {...register(key, { valueAsNumber: true, required: 'Required', min: { value: min, message: `Minimum ${min}` }, max: { value: max, message: `Maximum ${max}` } })} />
            ))}
            <div className="sm:col-span-2 lg:col-span-3">
              <p className="mb-3 text-xs text-slate-500">Older location history is deleted automatically. Survey evidence is kept with each survey.</p>
              <button type="submit" className="btn-primary" disabled={!isDirty || isSubmitting}>Save settings</button>
            </div>
          </form>
        </Section>
      )}
    </Async>
  );
}

function AuditLogs() {
  const [filters, setFilter] = useFilters({ search: '' });
  const state = useFetch('/audit-logs', { ...filters, search: useDebounce(filters.search), limit: 20 });
  const columns = [
    { key: 'createdAt', header: 'Time', render: (l) => fmtDateTime(l.createdAt) },
    { key: 'userName', header: 'User' },
    { key: 'action', header: 'Action' },
    { key: 'resourceType', header: 'Resource' },
    { key: 'summary', header: 'Details' },
  ];
  return (
    <>
      <FilterBar search={filters.search} onSearch={(v) => setFilter('search', v)} placeholder="Search action, user or details" />
      <DataTable columns={columns} state={state} filters={filters} setFilter={setFilter} />
    </>
  );
}

export default function Settings() {
  const [tab, setTab] = useState('rules');
  return (
    <>
      <PageHeader title="Settings"><Link to="/change-password" className="btn-secondary">Change password</Link></PageHeader>
      <Tabs tabs={[['rules', 'Verification rules'], ['audit', 'Audit log']]} value={tab} onChange={setTab} />
      {tab === 'rules' ? <Rules /> : <AuditLogs />}
    </>
  );
}
