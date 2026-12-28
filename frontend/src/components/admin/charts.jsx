/** Single-series charts use one hue; status colours appear only with a text legend. */
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, Section } from '../common/ui';

const BLUE = '#1d4ed8';
const AXIS = { fontSize: 12, fill: '#64748b' };
export const STATUS_SERIES = [
  { key: 'approved', label: 'Approved', color: '#15803d' },
  { key: 'pending', label: 'Pending', color: '#f59e0b' },
  { key: 'rejected', label: 'Rejected', color: '#dc2626' },
];

/**
 * data: [{ name, count }]; horizontal for long category names; series for stacked status bars.
 * A data table is available under every chart.
 */
export function BarCard({ title, data, horizontal, series, unit = 'Surveys' }) {
  const keys = series || [{ key: 'count', label: unit, color: BLUE }];
  const hasData = data?.some((d) => keys.some((k) => d[k.key]));
  const height = horizontal ? Math.max(160, data.length * 32 + 40) : 240;
  return (
    <Section title={title}>
      {!hasData ? <EmptyState title="No data yet" /> : (
        <>
          <ResponsiveContainer width="100%" height={height}>
            <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ left: 0, right: 8, top: 4 }} barCategoryGap="25%">
              <CartesianGrid stroke="#e2e8f0" vertical={Boolean(horizontal)} horizontal={!horizontal} />
              {horizontal ? (
                <>
                  <XAxis type="number" allowDecimals={false} tick={AXIS} />
                  <YAxis type="category" dataKey="name" width={110} tick={AXIS} />
                </>
              ) : (
                <>
                  <XAxis dataKey="name" tick={AXIS} />
                  <YAxis allowDecimals={false} width={32} tick={AXIS} />
                </>
              )}
              <Tooltip cursor={{ fill: '#f1f5f9' }} />
              {series && <Legend formatter={(v) => <span className="text-xs text-slate-600">{v}</span>} />}
              {keys.map((k) => (
                <Bar key={k.key} dataKey={k.key} name={k.label} fill={k.color} stackId={series ? 's' : undefined} maxBarSize={28}
                  stroke="#fff" strokeWidth={series ? 1 : 0} radius={series ? 0 : horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-slate-500">View as table</summary>
            <table className="mt-2 w-full">
              <thead><tr><th className="th">Name</th>{keys.map((k) => <th key={k.key} className="th">{k.label}</th>)}</tr></thead>
              <tbody>{data.map((d) => <tr key={d.name}><td className="td !py-1">{d.name}</td>{keys.map((k) => <td key={k.key} className="td !py-1">{d[k.key] ?? 0}</td>)}</tr>)}</tbody>
            </table>
          </details>
        </>
      )}
    </Section>
  );
}
