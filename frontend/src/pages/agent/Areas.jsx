import { useFetch } from '../../hooks';
import { useDuty } from '../../hooks/useDuty';
import { Async, Badge, EmptyState, Meter, PageHeader, Section } from '../../components/common/ui';
import { Facts } from '../../components/common/SurveyDetails';
import MapView from '../../components/common/MapView';
import { fmtDate } from '../../utils/format';

export default function Areas() {
  const state = useFetch('/areas/my');
  const { fix } = useDuty();

  return (
    <>
      <PageHeader title="Assigned Areas" />
      <Async state={state}>
        {(areas) => (areas.length ? (
          <div className="space-y-4">
            <MapView className="h-72" areas={areas} fitKey="mine"
              markers={fix ? [{ id: 'me', position: fix, color: '#f59e0b', label: 'You are here' }] : []} />
            {areas.map((a) => (
              <Section key={a._id} title={a.name} actions={<Badge tone={a.priority === 'high' ? 'red' : 'grey'}>{a.priority} priority</Badge>}>
                <Facts items={[['Market', a.market], ['City', a.city], ['PIN code', a.pinCode], ['Dates', `${fmtDate(a.startDate)} to ${fmtDate(a.endDate)}`],
                  ['Daily target', a.dailyTarget], ['Monthly target', a.monthlyTarget], ['Instructions', a.instructions]]} />
                {a.monthlyTarget > 0 && <div className="mt-3"><Meter label="Area progress this month" value={a.progress.completion} detail={`${a.progress.month} / ${a.monthlyTarget}`} /></div>}
                {a.center && <a className="btn-secondary btn-lg mt-3" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${a.center.lat}&mlon=${a.center.lng}#map=16/${a.center.lat}/${a.center.lng}`}>Open in map</a>}
              </Section>
            ))}
          </div>
        ) : <div className="card"><EmptyState title="No areas assigned yet">Your administrator will assign one.</EmptyState></div>)}
      </Async>
    </>
  );
}
