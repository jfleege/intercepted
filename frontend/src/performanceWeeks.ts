type WeeklyForecast = {
  season: number;
  week: number;
  family: string;
  status: string;
  grade?: string | null;
  loss?: number | null;
};

export type WeeklyMetric = { week: number; value: number; samples: number };

export function completedWeekMetrics(
  calendar: WeeklyForecast[],
  forecasts: WeeklyForecast[],
  measure: 'accuracy' | 'loss',
): WeeklyMetric[] {
  const season = Math.max(...forecasts.map(row => row.season).filter(Number.isInteger));
  const weeks = new Map<number, { final: boolean; pending: boolean }>();

  for (const row of calendar) {
    if (row.season !== season || !Number.isInteger(row.week)) continue;
    const week = weeks.get(row.week) ?? { final: false, pending: false };
    week.pending ||= row.status === 'pending';
    week.final ||= row.family === 'winners' && ['graded', 'tie', 'cancelled'].includes(row.status);
    weeks.set(row.week, week);
  }

  const values = new Map<number, { sum: number; samples: number }>();
  for (const row of forecasts) {
    const week = weeks.get(row.week);
    if (row.season !== season || row.status !== 'graded' || !week?.final || week.pending) continue;
    const value = measure === 'accuracy'
      ? row.grade === 'correct' ? 1 : row.grade === 'incorrect' ? 0 : null
      : row.loss;
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const tally = values.get(row.week) ?? { sum: 0, samples: 0 };
    tally.sum += value;
    tally.samples += 1;
    values.set(row.week, tally);
  }

  return [...values]
    .sort(([a], [b]) => a - b)
    .slice(-6)
    .map(([week, { sum, samples }]) => ({ week, value: sum / samples, samples }));
}
