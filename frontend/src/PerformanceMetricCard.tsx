import type { WeeklyMetric } from './performanceWeeks';

const signed = (value: number, digits: number) =>
  `${value < 0 ? '−' : value > 0 ? '+' : ''}${Math.abs(value).toFixed(digits)}`;

type WeeklyTrend = {
  points: WeeklyMetric[];
  caption: string;
  kind: 'bars' | 'line';
  direction: 'higher' | 'lower';
  digits: number;
  percent?: boolean;
  deltaUnit?: string;
};

export type MetricCardProps = {
  title: string;
  value: string;
  context: string;
  samples?: string;
  trend?: WeeklyTrend;
};

function MetricChart({ trend }: { trend: WeeklyTrend }) {
  const { points, kind, percent, digits, caption } = trend;
  const bottom = 57;
  const max = Math.max(...points.map(point => point.value), 0.001) * 1.12;
  const marks = points.map((point, index) => ({
    ...point,
    x: (index + 0.5) * (180 / points.length),
    y: bottom - (point.value / max) * (bottom - 5),
  }));
  const coordinates = marks.map(mark => `${mark.x},${mark.y}`).join(' ');
  const label = (point: WeeklyMetric) =>
    `Week ${point.week}: ${(point.value * (percent ? 100 : 1)).toFixed(digits)}${percent ? '%' : ''}, ${point.samples} graded`;
  const barWidth = Math.min(26, 100 / points.length);

  return (
    <figure className="ph-metric-chart">
      <svg viewBox="0 0 180 75" role="img" aria-label={`${caption}. ${points.map(label).join('. ')}`}>
        {[6, 23, 40, bottom].map(y => <line key={y} x1="0" y1={y} x2="180" y2={y} />)}
        {kind === 'line' && marks.length > 1 && <>
          <polygon points={`${marks[0].x},${bottom} ${coordinates} ${marks.at(-1)?.x},${bottom}`} />
          <polyline points={coordinates} />
        </>}
        {marks.map((mark, index) => (
          <g key={mark.week} className={index === marks.length - 1 ? 'ph-chart-latest' : undefined}>
            <title>{label(mark)}</title>
            {kind === 'bars'
              ? <rect x={mark.x - barWidth / 2} y={mark.y} width={barWidth} height={bottom - mark.y} rx="2" />
              : <circle cx={mark.x} cy={mark.y} r={index === marks.length - 1 ? 3.5 : 2.5} />}
            <text x={mark.x} y="71" textAnchor="middle">W{mark.week}</text>
          </g>
        ))}
      </svg>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

export default function PerformanceMetricCard({ title, value, context, samples, trend }: MetricCardProps) {
  const latest = trend?.points.at(-1);
  const previous = trend?.points.at(-2);
  const change = trend && latest && previous
    ? Number(((latest.value - previous.value) * (trend.percent ? 100 : 1)).toFixed(trend.digits))
    : null;
  const tone = change == null || change === 0 ? '' :
    (trend?.direction === 'higher' ? change > 0 : change < 0) ? 'ph-positive' : 'ph-negative';

  return (
    <section className="ph-panel ph-kpi">
      <header className="ph-card-header">
        <h2>{title}</h2>
        {trend && <span>{trend.direction === 'higher' ? 'Higher is better' : 'Lower is better'}</span>}
      </header>
      <div className={`ph-kpi-main${trend?.points.length ? ' ph-kpi-with-chart' : ''}`}>
        <div>
          <strong>{value}</strong>
          <p>{context}</p>
        </div>
        {!!trend?.points.length && <MetricChart trend={trend} />}
      </div>
      {(samples || trend) && <footer className="ph-kpi-foot">
        {samples && <span>{samples}</span>}
        {trend && (
          change != null && latest && previous
            ? <span className={tone} aria-label={`${signed(change, trend.digits)} ${trend.deltaUnit ?? ''}, Week ${latest.week} versus Week ${previous.week}${tone ? tone === 'ph-positive' ? ', improved' : ', worsened' : ''}`}>
                {signed(change, trend.digits)}{trend.deltaUnit ? ` ${trend.deltaUnit}` : ''} · W{latest.week} vs W{previous.week}
              </span>
            : <span>{latest ? 'One completed week with grades' : 'Awaiting completed weeks'}</span>
        )}
      </footer>}
    </section>
  );
}
