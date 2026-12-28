import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { BadgeCheck, Clock, Flag, MapPin, Play, PlusCircle, Square, Target, XCircle, CheckCircle2, Pencil } from 'lucide-react';
import toast from 'react-hot-toast';
import { errorMessage } from '../../services/api';
import { useFetch, useNow, useSocketEvent } from '../../hooks';
import { useDuty } from '../../hooks/useDuty';
import { Confirm, Meter, Section, Stat } from '../../components/common/ui';
import { fmtAgo, fmtCoords, fmtTime } from '../../utils/format';
import { GPS_NOTICE } from '../../utils/constants';
import { selectOnline } from '../../store';

const Row = ({ label, ok, children }) => (
  <div className="flex items-start justify-between gap-3 py-2 text-sm">
    <span className="text-slate-500">{label}</span>
    <span className={`text-right font-semibold ${ok === false ? 'text-danger' : ok ? 'text-green-700' : ''}`}>{children}</span>
  </div>
);

export default function AgentDashboard() {
  const user = useSelector((s) => s.auth.user);
  const online = useSelector(selectOnline);
  const duty = useDuty();
  const state = useFetch('/dashboard/agent');
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  const now = useNow(5000);
  const data = state.data;
  useSocketEvent('survey:verified', state.reload);

  const reload = state.reload;
  useEffect(() => { reload(); }, [reload, duty.onDuty, online]);

  // Kept for the survey form when there is no connection.
  useEffect(() => {
    if (data?.areas) localStorage.setItem('vc_areas', JSON.stringify(data.areas.map(({ _id, name, city }) => ({ _id, name, city }))));
  }, [data]);

  async function start() {
    setBusy(true);
    try {
      await duty.startDuty();
      toast.success('Duty started. Location sharing is on.');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const gpsGood = duty.fix && duty.fix.accuracy <= duty.config.maxAccuracy;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Namaste, {user.name.split(' ')[0]}</h1>
        <p className="text-sm text-slate-500">{data?.areas?.length ? `Today's area: ${data.areas.map((a) => a.name).join(', ')}` : 'No area assigned yet'}</p>
      </div>

      <Section title="Duty" actions={<span className={`rounded-full px-3 py-1 text-xs font-bold ${duty.onDuty ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}>{duty.onDuty ? 'ON DUTY' : 'OFF DUTY'}</span>}>
        <div className="divide-y divide-slate-100">
          <Row label="GPS" ok={duty.gpsError ? false : gpsGood}>
            {duty.gpsError || (duty.fix ? `${gpsGood ? 'Good' : 'Poor accuracy'} (±${duty.fix.accuracy} m)` : 'Waiting for signal…')}
          </Row>
          <Row label="Internet" ok={online}>{online ? 'Connected' : 'Offline'}</Row>
          {duty.onDuty && <Row label="Live sharing" ok={duty.connected && !duty.sendError}>{duty.sendError || (duty.connected ? `Last sent ${fmtAgo(duty.lastSent, now)}` : 'Reconnecting…')}</Row>}
          <Row label="Current location">{fmtCoords(duty.fix)}</Row>
          {data?.duty && duty.onDuty && <Row label="Checked in">{fmtTime(data.duty.checkIn)}</Row>}
        </div>
        <div className="mt-3">
          {duty.onDuty
            ? <button type="button" className="btn-danger btn-lg" disabled={!online} onClick={() => setEnding(true)}><Square className="size-5" />End Duty</button>
            : <button type="button" className="btn-success btn-lg" disabled={busy || !online} onClick={start}><Play className="size-5" />{busy ? 'Getting location…' : 'Start Duty'}</button>}
        </div>
        <p className="mt-3 text-xs text-slate-500">While you are on duty your location is shared with your administrator. It stops when you end duty. Keep this app open and the screen on. {GPS_NOTICE}</p>
      </Section>

      <Link to="/agent/survey/new" className="btn-primary btn-lg"><PlusCircle className="size-6" />Start New Survey</Link>

      {state.error && !data && <p role="alert" className="card text-sm text-slate-600">{state.error}</p>}
      {data && (
        <>
          <Section title="Today's target"><Meter label={`${data.completed} of ${data.dailyTarget} surveys`} value={data.dailyTarget ? Math.min(100, Math.round((data.completed / data.dailyTarget) * 100)) : 0} /></Section>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Daily target" value={data.dailyTarget} icon={Target} />
            <Stat label="Completed today" value={data.completed} icon={CheckCircle2} />
            <Stat label="Remaining today" value={data.remaining} icon={Flag} />
            <Stat label="Pending review" value={data.pending} icon={Clock} />
            <Stat label="Approved" value={data.approved} icon={BadgeCheck} />
            <Stat label="Rejected" value={data.rejected} icon={XCircle} />
          </div>
          {data.correction > 0 && <Link to="/agent/surveys?status=correction_required" className="card flex items-center gap-2 border-amber-300 bg-amber-50 text-sm font-semibold"><Pencil className="size-5" />{data.correction} survey(s) need correction</Link>}
          <Link to="/agent/areas" className="btn-secondary btn-lg"><MapPin className="size-5" />View assigned areas</Link>
        </>
      )}

      {ending && (
        <Confirm title="End duty?" message="Your check-out time and location are recorded and location sharing stops." confirmLabel="End duty" onClose={() => setEnding(false)}
          onConfirm={async () => {
            try {
              await duty.endDuty();
              toast.success('Duty ended');
            } catch (err) {
              toast.error(errorMessage(err));
              return false;
            }
          }} />
      )}
    </div>
  );
}
