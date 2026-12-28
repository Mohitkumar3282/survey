import { BadgeCheck, CalendarDays, Clock, ClipboardList, XCircle, Pencil, Timer, Briefcase } from 'lucide-react';
import { fmtDuration } from '../../utils/format';
import { BarCard } from '../admin/charts';
import { Meter, Section, Stat } from './ui';

const pct = (done, target) => (target ? Math.min(100, Math.round((done / target) * 100)) : 0);

export default function PerformancePanel({ data }) {
  return (
    <div className="space-y-4">
      <Section title="Targets">
        <div className="space-y-3">
          <Meter label="Today" value={pct(data.today, data.dailyTarget)} detail={`${data.today} of ${data.dailyTarget}`} />
          <Meter label="This month" value={pct(data.month, data.monthlyTarget)} detail={`${data.month} of ${data.monthlyTarget}`} />
        </div>
      </Section>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Approved" value={data.approved} icon={BadgeCheck} />
        <Stat label="Rejected" value={data.rejected} icon={XCircle} />
        <Stat label="Pending" value={data.pending} icon={Clock} />
        <Stat label="Needs correction" value={data.correction} icon={Pencil} />
        <Stat label="Surveys this month" value={data.month} icon={CalendarDays} />
        <Stat label="Drafts" value={data.draft} icon={ClipboardList} />
        <Stat label="Days worked this month" value={data.daysWorked} icon={Briefcase} />
        <Stat label="Hours this month" value={fmtDuration(data.minutesWorked)} icon={Timer} />
      </div>
      <BarCard title="Submissions in the last 30 days" data={data.daily.map((d) => ({ name: d.date.slice(5), count: d.surveys }))} />
    </div>
  );
}
