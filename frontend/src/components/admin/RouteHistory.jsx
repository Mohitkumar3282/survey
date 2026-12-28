import { useMemo, useState } from 'react';
import { useFetch } from '../../hooks';
import { fmtDistance, fmtTime, today } from '../../utils/format';
import { Async, EmptyState, Field, Section } from '../common/ui';
import MapView from '../common/MapView';

export default function RouteHistory({ agentId }) {
  const [date, setDate] = useState(today());
  const state = useFetch(`/locations/${agentId}/history`, { date });
  const data = state.data;

  const markers = useMemo(() => {
    if (!data) return [];
    const ends = data.points.length
      ? [['start', data.points[0], '#16a34a', 'First point'], ['end', data.points.at(-1), '#dc2626', 'Last point']]
      : [];
    return [
      ...ends.map(([id, p, color, label]) => ({ id, position: p, color, radius: 7, label: `${label} ${fmtTime(p.at)}` })),
      ...data.surveys.filter((s) => s.position).map((s) => ({ id: s._id, position: s.position, color: '#f59e0b', label: `${s.name} · ${fmtTime(s.submittedAt)}` })),
    ];
  }, [data]);

  return (
    <Section title="Route history" actions={<Field label="Date" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value || today())} />}>
      <Async state={state}>
        {(d) => (d.points.length || d.surveys.length ? (
          <>
            <p className="mb-2 text-sm text-slate-600">{d.points.length} points · estimated distance {fmtDistance(d.distance)} · {d.surveys.length} survey(s)</p>
            <MapView markers={markers} path={d.points} fitKey={`${agentId}-${date}`} className="h-96" />
            <p className="mt-2 text-xs text-slate-500">Green: first point. Red: last point. Amber: survey locations. Gaps mean no updates were received.</p>
          </>
        ) : <EmptyState title="No location records on this date" />)}
      </Async>
    </Section>
  );
}
