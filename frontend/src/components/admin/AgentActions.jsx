/** Edit, activate/deactivate and password reset dialogs, shared by the agent list and profile. */
import { useState } from 'react';
import toast from 'react-hot-toast';
import { KeyRound, Pencil, Power } from 'lucide-react';
import { api, errorMessage } from '../../services/api';
import { tempPassword } from '../../utils/format';
import { Confirm, Modal } from '../common/ui';
import AgentForm from './AgentForm';

export function Credentials({ email, password, onClose }) {
  return (
    <Modal title="Sign-in details" onClose={onClose}>
      <p className="mb-3 text-sm text-slate-600">Share these with the agent securely. The password is not shown again, and the agent must change it at first login.</p>
      <dl className="rounded-lg bg-slate-100 p-3 font-mono text-sm">
        <dt className="text-slate-500">Email</dt><dd className="mb-2 break-all">{email}</dd>
        <dt className="text-slate-500">Temporary password</dt><dd>{password}</dd>
      </dl>
      <button type="button" className="btn-primary mt-4 w-full" onClick={onClose}>Done</button>
    </Modal>
  );
}

export default function AgentActions({ agent, onChanged, showLabels }) {
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  const activating = agent.status !== 'active';
  const [password, setPassword] = useState('');

  async function call(fn, message) {
    try {
      await fn();
      toast.success(message);
      onChanged();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    }
  }

  const button = (name, Icon, label, onClick, extra = '') => (
    <button type="button" key={name} className={`btn-secondary ${showLabels ? '' : '!px-2.5'} ${extra}`} title={label} aria-label={`${label} ${agent.name}`} onClick={onClick}>
      <Icon className="size-4" aria-hidden />{showLabels && label}
    </button>
  );

  return (
    <div className="flex gap-1">
      {button('edit', Pencil, 'Edit', () => setDialog('edit'))}
      {button('reset', KeyRound, 'Reset password', () => { setPassword(tempPassword()); setDialog('reset'); })}
      {button('status', Power, activating ? 'Activate' : 'Deactivate', () => setDialog('status'), activating ? '!text-success' : '!text-danger')}

      {dialog === 'edit' && <AgentForm agent={agent} onClose={close} onSaved={onChanged} />}
      {dialog === 'status' && (
        <Confirm title={`${activating ? 'Activate' : 'Deactivate'} ${agent.name}?`} danger={!activating} confirmLabel={activating ? 'Activate' : 'Deactivate'}
          message={activating ? 'The agent will be able to sign in again.' : 'The agent is signed out immediately and cannot log in. Survey history is kept.'}
          onClose={close}
          onConfirm={() => call(() => api.patch(`/agents/${agent._id}/status`, { status: activating ? 'active' : 'inactive' }), 'Status updated')} />
      )}
      {dialog === 'reset' && (
        <Confirm title={`Reset password for ${agent.name}?`} confirmLabel="Reset password" message="All current sessions for this agent will end." onClose={() => setDialog((d) => (d === 'reset' ? null : d))}
          onConfirm={async () => {
            if (await call(() => api.patch(`/agents/${agent._id}/reset-password`, { temporaryPassword: password }), 'Password reset')) setDialog('credentials');
            return false;
          }} />
      )}
      {dialog === 'credentials' && <Credentials email={agent.email} password={password} onClose={close} />}
    </div>
  );
}
