import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Card, Skeleton } from './ReportsParts';
import { REASON_META, STATUS_META, TARGET_META, metaOf } from './reportMeta';

const TOOLTIP_STYLE = {
  background: '#1C1C2E',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: 12,
  color: '#F0F0F5',
};
const AXIS = { fontSize: 12, fill: '#9CA3B0' };

const shortDate = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
};

const keyOf = (entry) => entry?.key ?? entry?.payload?.key;

function ChartBox({ loading, empty, summary, height = 240, children }) {
  if (loading) return <Skeleton height={height} />;
  if (empty) return <div className="rp-chart-empty" style={{ height }}>No data for the current filters</div>;
  return (
    <div role="img" aria-label={summary} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
    </div>
  );
}

export default function ReportsCharts({ overview, loading, filters, onFilter }) {
  const data = overview;
  const total = data?.kpis.total ?? 0;
  const empty = !loading && total === 0;

  const timeline = data?.timeline ?? [];
  const reasons = (data?.byReason ?? []).map((r) => ({ ...r, name: metaOf(REASON_META, r.key).label }));
  const nonZeroReasons = reasons.filter((r) => r.count > 0);
  const targets = (data?.byTargetType ?? []).map((r) => ({ ...r, name: metaOf(TARGET_META, r.key).label }));
  const statuses = data?.byStatus ?? [];

  const toggleFilter = (field, current, key) => {
    if (!key) return;
    onFilter({ [field]: current.includes(key) ? current.filter((k) => k !== key) : [...current, key] });
  };

  return (
    <div className="rp-charts">
      <Card
        className="rp-span-2"
        title="Reports over time"
        subtitle="Daily reports, last 30 days"
      >
        <ChartBox
          loading={loading && !data}
          empty={empty}
          summary={`Daily reports over the last 30 days. Peak: ${Math.max(0, ...timeline.map((d) => d.count))} in a day.`}
        >
          <AreaChart data={timeline} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="rpTrend" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FF6B6B" stopOpacity={0.45} />
                <stop offset="100%" stopColor="#FF6B6B" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis dataKey="date" tickFormatter={shortDate} tick={AXIS} interval="preserveStartEnd" minTickGap={32} tickLine={false} axisLine={false} />
            <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={shortDate} formatter={(v) => [v, 'Reports']} />
            <Area type="monotone" dataKey="count" stroke="#FF6B6B" strokeWidth={2} fill="url(#rpTrend)" />
          </AreaChart>
        </ChartBox>
      </Card>

      <Card title="By reason" subtitle="Click a slice to filter">
        <ChartBox
          loading={loading && !data}
          empty={empty}
          summary={`Reports by reason: ${nonZeroReasons.map((r) => `${r.name} ${r.count}`).join(', ')}`}
        >
          <PieChart>
            <Pie
              data={nonZeroReasons}
              dataKey="count"
              nameKey="name"
              innerRadius="55%"
              outerRadius="85%"
              paddingAngle={2}
              stroke="none"
              onClick={(entry) => toggleFilter('reportType', filters.reportType, keyOf(entry))}
              style={{ cursor: 'pointer' }}
            >
              {nonZeroReasons.map((r) => (
                <Cell
                  key={r.key}
                  fill={metaOf(REASON_META, r.key).color}
                  opacity={filters.reportType.length && !filters.reportType.includes(r.key) ? 0.35 : 1}
                />
              ))}
            </Pie>
            <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: '#F0F0F5' }} />
          </PieChart>
        </ChartBox>
        {!empty && data && (
          <ul className="rp-legend">
            {nonZeroReasons.map((r) => (
              <li key={r.key}>
                <i style={{ background: metaOf(REASON_META, r.key).color }} aria-hidden="true" />
                {r.name} <b>{r.count}</b>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="By target" subtitle="Click a bar to filter">
        <ChartBox
          loading={loading && !data}
          empty={empty}
          height={200}
          summary={`Reports by target: ${targets.map((t) => `${t.name} ${t.count}`).join(', ')}`}
        >
          <BarChart data={targets} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={false} />
            <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(255,255,255,0.04)' }} formatter={(v) => [v, 'Reports']} />
            <Bar
              dataKey="count"
              radius={[8, 8, 0, 0]}
              style={{ cursor: 'pointer' }}
              onClick={(entry) => toggleFilter('targetType', filters.targetType, keyOf(entry))}
            >
              {targets.map((t) => (
                <Cell
                  key={t.key}
                  fill={metaOf(TARGET_META, t.key).color}
                  opacity={filters.targetType.length && !filters.targetType.includes(t.key) ? 0.35 : 1}
                />
              ))}
            </Bar>
          </BarChart>
        </ChartBox>
      </Card>

      <Card title="Status pipeline" subtitle="Where reports are in review" className="rp-span-full">
        {loading && !data ? (
          <Skeleton height={64} />
        ) : (
          <>
            <div className="rp-stack" role="img" aria-label={`Status: ${statuses.map((s) => `${s.key} ${s.count}`).join(', ')}`}>
              {total > 0 ? (
                statuses.filter((s) => s.count > 0).map((s) => (
                  <span
                    key={s.key}
                    style={{ flexGrow: s.count, background: metaOf(STATUS_META, s.key).color }}
                    title={`${metaOf(STATUS_META, s.key).label}: ${s.count}`}
                  />
                ))
              ) : (
                <span className="rp-stack-empty" />
              )}
            </div>
            <ul className="rp-legend">
              {statuses.map((s) => (
                <li key={s.key}>
                  <i style={{ background: metaOf(STATUS_META, s.key).color }} aria-hidden="true" />
                  {metaOf(STATUS_META, s.key).label} <b>{s.count}</b>
                  {total > 0 && <small>{Math.round((s.count / total) * 100)}%</small>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
