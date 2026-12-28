import { useState } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { api, assetUrl, errorMessage, uploadImage } from '../../services/api';
import { useFetch } from '../../hooks';
import { compressImage } from '../../utils/device';
import { emailPattern, passwordRules, phonePattern, pinPattern } from '../../utils/rules';
import { tempPassword, today } from '../../utils/format';
import { Check, Field, Modal } from '../common/ui';

const FIELDS = ['name', 'email', 'phone', 'alternatePhone', 'address', 'city', 'state', 'pinCode', 'dailyTarget', 'monthlyTarget'];

export default function AgentForm({ agent, onClose, onSaved }) {
  const areas = useFetch('/areas', { limit: 100 });
  const [areaIds, setAreaIds] = useState(agent?.assignedAreas?.map((a) => a._id) || []);
  const [photo, setPhoto] = useState({ id: agent?.photoId, url: agent?.photoUrl });
  const [uploading, setUploading] = useState(false);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm({
    defaultValues: agent
      ? { ...Object.fromEntries(FIELDS.map((f) => [f, agent[f] ?? ''])), joiningDate: agent.joiningDate?.slice(0, 10) }
      : { dailyTarget: 10, monthlyTarget: 250, status: 'active', joiningDate: today(), temporaryPassword: tempPassword() },
  });

  async function choosePhoto(e) {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const saved = await uploadImage(await compressImage(file, 600));
      setPhoto({ id: saved._id, url: saved.url });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  async function submit(values) {
    const body = { ...values, assignedAreas: areaIds, ...(photo.id && { profilePhoto: photo.id }) };
    try {
      const res = agent ? await api.patch(`/agents/${agent._id}`, body) : await api.post('/agents', body);
      toast.success(agent ? 'Agent updated' : `Agent ${res.data.data.agentId} created`);
      onSaved(res.data.data, agent ? null : values);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  const input = (name, label, rules = {}, props = {}) => (
    <Field label={label} required={Boolean(rules.required)} error={errors[name]} {...props} {...register(name, rules)} />
  );
  const required = { required: 'Required' };

  return (
    <Modal title={agent ? `Edit ${agent.name}` : 'Add new agent'} onClose={onClose} wide>
      <form onSubmit={handleSubmit(submit)} noValidate className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 sm:col-span-2">
          {photo.url ? <img src={assetUrl(photo.url)} alt="Profile" className="size-16 rounded-full object-cover" /> : <span className="size-16 rounded-full bg-slate-200" />}
          <Field label={uploading ? 'Uploading…' : 'Profile photo'} type="file" accept="image/*" onChange={choosePhoto} />
        </div>
        {agent && <p className="text-sm text-slate-500 sm:col-span-2">Agent ID: <strong>{agent.agentId}</strong></p>}
        {input('name', 'Full name', required)}
        {input('email', 'Email address', { ...required, pattern: emailPattern }, { type: 'email' })}
        {input('phone', 'Mobile number', { ...required, pattern: phonePattern }, { inputMode: 'numeric' })}
        {input('alternatePhone', 'Alternate mobile', { pattern: phonePattern }, { inputMode: 'numeric' })}
        {input('address', 'Address', {}, { className: 'sm:col-span-2' })}
        {input('city', 'City')}
        {input('state', 'State')}
        {input('pinCode', 'PIN code', { pattern: pinPattern }, { inputMode: 'numeric' })}
        {input('joiningDate', 'Joining date', {}, { type: 'date' })}
        {input('dailyTarget', 'Daily survey target', { ...required, valueAsNumber: true, min: { value: 0, message: 'Cannot be negative' } }, { type: 'number' })}
        {input('monthlyTarget', 'Monthly survey target', { ...required, valueAsNumber: true, min: { value: 0, message: 'Cannot be negative' } }, { type: 'number' })}
        {!agent && (
          <>
            <div className="flex items-end gap-2">
              {input('temporaryPassword', 'Temporary password', passwordRules, { className: 'flex-1' })}
              <button type="button" className="btn-secondary" onClick={() => setValue('temporaryPassword', tempPassword())}>Generate</button>
            </div>
            <Field label="Account status" as="select" options={[['active', 'Active'], ['inactive', 'Inactive']]} {...register('status')} />
          </>
        )}
        <fieldset className="sm:col-span-2">
          <legend className="label">Assigned areas</legend>
          <div className="grid max-h-48 gap-2 overflow-auto sm:grid-cols-2">
            {areas.data?.map((a) => (
              <Check key={a._id} label={`${a.name}, ${a.city}`} checked={areaIds.includes(a._id)}
                onChange={(e) => setAreaIds((ids) => (e.target.checked ? [...ids, a._id] : ids.filter((id) => id !== a._id)))} />
            ))}
          </div>
          {areas.data && !areas.data.length && <p className="text-sm text-slate-500">No areas yet. Create one under Area Management.</p>}
        </fieldset>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={isSubmitting || uploading}>{agent ? 'Save changes' : 'Create agent'}</button>
        </div>
      </form>
    </Modal>
  );
}
