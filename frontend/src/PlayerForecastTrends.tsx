import { useEffect, useId, useState } from 'react';
import { fetchSnapshot } from './snapshotCache';

const series = [
  { family: 'touchdowns', label: 'Touchdowns', unit: 'Brier', digits: 3 },
  { family: 'yardage', label: 'Yardage', unit: 'yd MAE', digits: 1 },
  { family: 'receptions', label: 'Receptions', unit: 'rec MAE', digits: 2 },
] as const;

type WeekResult = {
  season: number; week: number; family: typeof series[number]['family']; error: number; samples: number;
};

export default function PlayerForecastTrends({ season, throughWeek }: { season: number; throughWeek: number }) {
  const [results, setResults] = useState<WeekResult[] | null>(null);
  const [failed, setFailed] = useState(false);
  const gradientId = useId();
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchSnapshot(`${import.meta.env.BASE_URL}player_forecast_trends.json`, { signal: controller.signal })
      .then(response => response.json())
      .then((feed: { schema_version: number; weeks?: WeekResult[] }) => {
        if (feed.schema_version !== 1 || !Array.isArray(feed.weeks)) throw Error('Unsupported forecast trends');
        if (!controller.signal.aborted) setResults(feed.weeks);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);

  const rows = results?.filter(row => row.season === season && row.week <= throughWeek) ?? [];
  const weeks = [...new Set(rows.map(row => row.week))].sort((a, b) => a - b);
  const first = weeks[0];
  const last = weeks.at(-1);
  const week = selected !== null && weeks.includes(selected) ? selected : null;
  const x = (value: number) => first === last ? 100 : 5 + 190 * (value - first) / ((last ?? first) - first);
  const status = failed ? 'Forecast results unavailable' : !results || !season ? 'Loading verified forecasts…' : 'No graded forecasts yet';

  return <article className="pulse-card pulse-player-trends">
    <div className="pulse-card-top"><h3>Player forecast trends</h3>
      {last !== undefined && <select className="pulse-week-select" aria-label="Player forecast week" value={week ?? ''} onChange={event => setSelected(event.target.value ? Number(event.target.value) : null)}>
        <option value="">Latest by category</option>
        {weeks.map(value => <option key={value} value={value}>Week {value}</option>)}
      </select>}
    </div>
    {last === undefined ? <p className="pulse-support" role="status">{status}</p> : <div className="pulse-ridges">
      <svg viewBox="0 0 200 100" preserveAspectRatio="none" className="pulse-ridge-chart" role="img" aria-label={`Weekly forecast errors, weeks ${first} to ${last}. Each row uses its own scale. Lower is better.`}>
        {week !== null && <line className="pulse-ridge-cursor" x1={x(week)} x2={x(week)} y1="0" y2="97"/>}
        {series.map(({ family, label, unit, digits }, index) => {
          const values = rows.filter(row => row.family === family).sort((a, b) => a.week - b.week);
          const base = 30 + index * 32;
          const max = Math.max(.001, ...values.map(row => row.error));
          const y = (error: number) => base - 24 * error / max;
          const runs: WeekResult[][] = [];
          for (const value of values) {
            const run = runs.at(-1);
            if (run && value.week === run[run.length - 1].week + 1) run.push(value);
            else runs.push([value]);
          }
          return <g key={family} className={`pulse-ridge-${family}`}>
            <defs><linearGradient id={`${gradientId}-${family}`} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--ridge-color)" stopOpacity=".25"/><stop offset="1" stopColor="var(--ridge-color)" stopOpacity="0"/>
            </linearGradient></defs>
            <line x1="5" x2="195" y1={base} y2={base} className="pulse-guide"/>
            {runs.map(run => {
              const line = run.map(row => `${x(row.week)},${y(row.error)}`).join(' ');
              return run.length > 1 && <g key={run[0].week}>
                <polygon points={`${x(run[0].week)},${base} ${line} ${x(run[run.length - 1].week)},${base}`} fill={`url(#${gradientId}-${family})`}/>
                <polyline points={line} className="pulse-ridge-line"/>
              </g>;
            })}
            {values.map(row => <path key={row.week} d={`M${x(row.week)},${y(row.error)}h0`}
              className={`pulse-ridge-point${row.week === (week ?? values.at(-1)?.week) ? ' is-highlighted' : ''}`}>
              <title>{label} · W{row.week} · {row.error.toFixed(digits)} {unit} · {row.samples} graded</title>
            </path>)}
          </g>;
        })}
      </svg>
      <div className="pulse-ridge-values">
        {series.map(({ family, label, unit, digits }) => {
          const result = week === null
            ? rows.filter(row => row.family === family).reduce<WeekResult | undefined>((latest, row) => !latest || row.week > latest.week ? row : latest, undefined)
            : rows.find(row => row.family === family && row.week === week);
          return <div key={family} className={`pulse-ridge-${family}`}>
            <span>{label}</span><b>{result ? `${result.error.toFixed(digits)} ${unit}` : '—'}</b>
            <small>{result ? `W${result.week} · ${result.samples} graded` : 'No grades'}</small>
          </div>;
        })}
      </div>
      <div className="pulse-ridge-weeks"><span>W{first}</span>{first !== last && <span>W{last}</span>}</div>
    </div>}
    <div className="pulse-card-foot"><span>Verified pregame · Lower is better</span><span>Separate scales</span></div>
  </article>;
}
