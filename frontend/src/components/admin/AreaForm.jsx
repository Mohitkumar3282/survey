import { useState } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../services/api';
import { useFetch } from '../../hooks';
import { getFix } from '../../utils/device';
import { pinPattern } from '../../utils/rules';
import { Check, Field, Modal } from '../common/ui';
import MapView from '../common/MapView';

const TEXT = ['name', 'market', 'city', 'district', 'state', 'pinCode', 'priority', 'status', 'instructions'];

export default function AreaForm({ area, onClose, onSaved }) {
  const agents = useFetch('/agents', { limit: 100, status: 'active', sort: 'name' });
  const [agentIds, setAgentIds] = useState(area?.assignedAgents?.map((a) => a._id) || []);
  const [polygon, setPolygon] = useState(area?.polygon || []);
  const [mode, setMode] = useState('center');
  const [fit, setFit] = useState(0);
  const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } = useForm({
    defaultValues: area
      ? {
        ...Object.fromEntries(TEXT.map((f) => [f, area[f] ?? ''])),
        centerLat: area.center?.lat, centerLng: area.center?.lng, radius: area.radius,
        dailyTarget: area.dailyTarget, monthlyTarget: area.monthlyTarget,
        startDate: area.startDate?.slice(0, 10) || '', endDate: area.endDate?.slice(0, 10) || '',
      }
      : { radius: 500, priority: 'medium', status: 'active', dailyTarget: 0, monthlyTarget: 0 },
  });
  const [lat, lng, radius] = watch(['centerLat', 'centerLng', 'radius']);
  const hasCenter = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && lat !== '' && lat != null && lng !== '' && lng != null;
  const center = hasCenter ? { lat: Number(lat), lng: Number(lng) } : null;

  const place = (p) => {
    setValue('centerLat', Number(p.lat.toFixed(6)), { shouldValidate: true });
    setValue('centerLng', Number(p.lng.toFixed(6)), { shouldValidate: true });
  };
  const onMapClick = (p) => (mode === 'center' ? place(p) : setPolygon((list) => [...list, [Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6))]]));

  async function useMyLocation() {
    try {
      place(await getFix());
      setFit((n) => n + 1);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function submit(values) {
    if (polygon.length && polygon.length < 3) return toast.error('A polygon boundary needs at least 3 points');
    const body = { ...values, polygon, assignedAgents: agentIds };
    try {
      if (area) await api.patch(`/areas/${area._id}`, body);
      else await api.post('/areas', body);
      toast.success('Area saved');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  const input = (name, label, rules = {}, props = {}) => (
    <Field label={label} required={Boolean(rules.required)} error={errors[name]} {...props} {...register(name, rules)} />
  );
  const required = { required: 'Required' };
  const number = { ...required, valueAsNumber: true };
  const num = { type: 'number', step: 'any' };

  return (
    <Modal title={area ? `Edit ${area.name}` : 'Create survey area'} onClose={onClose} wide>
      <form onSubmit={handleSubmit(submit)} noValidate className="grid gap-3 sm:grid-cols-2">
        {area && <p className="text-sm text-slate-500 sm:col-span-2">Area ID: <strong>{area.areaId}</strong></p>}
        {input('name', 'Area name', required)}
        {input('market', 'Market name')}
        {input('city', 'City', required)}
        {input('district', 'District')}
        {input('state', 'State', required)}
        {input('pinCode', 'PIN code', { pattern: pinPattern })}

        <div className="space-y-2 sm:col-span-2">
          <p className="label">Geofence: click the map to set the centre, or draw an optional polygon</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={mode === 'center' ? 'btn-primary' : 'btn-secondary'} onClick={() => setMode('center')}>Set centre</button>
            <button type="button" className={mode === 'polygon' ? 'btn-primary' : 'btn-secondary'} onClick={() => setMode('polygon')}>Draw polygon</button>
            <button type="button" className="btn-secondary" onClick={useMyLocation}>Use my location</button>
            {polygon.length > 0 && (
              <>
                <button type="button" className="btn-secondary" onClick={() => setPolygon((p) => p.slice(0, -1))}>Undo point</button>
                <button type="button" className="btn-secondary" onClick={() => setPolygon([])}>Clear polygon</button>
              </>
            )}
          </div>
          <MapView className="h-64" fitKey={`area-${fit}`} onClick={onMapClick}
            markers={[
              ...(center ? [{ id: 'center', position: center, label: 'Centre' }] : []),
              ...polygon.map(([a, b], i) => ({ id: `p${i}`, position: { lat: a, lng: b }, color: '#f59e0b', radius: 5 })),
            ]}
            areas={center ? [{ _id: 'preview', name: 'Boundary', center, radius: Number(radius) || 0, polygon: polygon.length >= 3 ? polygon : [] }] : []} />
          <p className="text-xs text-slate-500">{polygon.length >= 3 ? `Polygon with ${polygon.length} points is used instead of the radius.` : `${polygon.length ? `${polygon.length} polygon point(s). ` : ''}The radius is used.`}</p>
        </div>

        {input('centerLat', 'Centre latitude', number, num)}
        {input('centerLng', 'Centre longitude', number, num)}
        {input('radius', 'Allowed radius (metres)', { ...number, min: { value: 25, message: 'At least 25 m' } }, num)}
        <Field label="Priority" as="select" options={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} {...register('priority')} />
        {input('startDate', 'Start date', {}, { type: 'date' })}
        {input('endDate', 'End date', {}, { type: 'date' })}
        {input('dailyTarget', 'Daily target', number, num)}
        {input('monthlyTarget', 'Monthly target', number, num)}
        <Field label="Area status" as="select" options={[['active', 'Active'], ['inactive', 'Inactive'], ['completed', 'Completed']]} {...register('status')} />
        {input('instructions', 'Instructions for agents', {}, { as: 'textarea', rows: 3, className: 'sm:col-span-2' })}

        <fieldset className="sm:col-span-2">
          <legend className="label">Assigned agents</legend>
          <div className="grid max-h-40 gap-2 overflow-auto sm:grid-cols-2">
            {agents.data?.map((a) => (
              <Check key={a._id} label={`${a.name} (${a.agentId})`} checked={agentIds.includes(a._id)}
                onChange={(e) => setAgentIds((ids) => (e.target.checked ? [...ids, a._id] : ids.filter((id) => id !== a._id)))} />
            ))}
          </div>
          {agents.data && !agents.data.length && <p className="text-sm text-slate-500">No active agents yet.</p>}
        </fieldset>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={isSubmitting}>Save area</button>
        </div>
      </form>
    </Modal>
  );
}
