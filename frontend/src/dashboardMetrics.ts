import { availableModels, probability } from './predictionModels.ts';
import type { Model, PredictionFields } from './predictionModels.ts';

export type RecordRow = {
  game_id: string; season: number; week: number; game_date: string;
  grade: string; probability?: number;
  home_team?: string; away_team?: string; kickoff?: string | null; status?: string;
};
export type PerformanceFeed = {
  schema_version: number;
  datasets: { verified: Partial<Record<Model, { rows: RecordRow[] }>> };
};
type SameGameCounts = { hit: number; close: number; off: number; pending: number; excluded: number };
type SameGameWeek = SameGameCounts & { season: number; week: number };
export type SameGameRecordFeed = {
  schema_version: number;
  weeks: SameGameWeek[];
};

function sameGameRate({ hit, close, off }: SameGameCounts) {
  const graded = hit + close + off;
  return { graded, rate: graded ? hit / graded : null };
}

export function sameGameRecord(weeks: SameGameWeek[], season: number, throughWeek: number, week: number | null) {
  const available = weeks.filter(row => row.season === season && row.week <= throughWeek).sort((a, b) => a.week - b.week);
  const totals: SameGameCounts = { hit: 0, close: 0, off: 0, pending: 0, excluded: 0 };
  for (const row of available) {
    if (week !== null && week !== row.week) continue;
    for (const key of Object.keys(totals) as (keyof SameGameCounts)[]) totals[key] += row[key];
  }
  const comparisons = available.filter(row => week === null || row.week <= week)
    .flatMap(row => {
      const { rate } = sameGameRate(row);
      return rate === null ? [] : [{ week: row.week, rate }];
    });
  const latest = comparisons.at(-1);
  const prior = comparisons.at(-2);
  const comparison = latest && prior && (week === null || week === latest.week)
    ? { week: latest.week, priorWeek: prior.week, priorRate: prior.rate, delta: latest.rate - prior.rate } : null;
  return { ...totals, ...sameGameRate(totals), available, comparison };
}

// The live dashboard uses only first-saved, verified pregame forecasts.
// Never substitute backtests or a newer model's in-sample results.
export function seasonRecord(rows: RecordRow[], season: number, throughWeek: number) {
  const unique = new Map<string, RecordRow>();
  for (const row of rows) {
    if (row.season === season && row.week <= throughWeek && !unique.has(row.game_id)) unique.set(row.game_id, row);
  }
  const forecasts = [...unique.values()].sort((a, b) => a.game_date.localeCompare(b.game_date) || a.game_id.localeCompare(b.game_id));
  const graded = forecasts.filter(row => row.grade === 'correct' || row.grade === 'incorrect');
  const confidenceBands = [
    { label: '50–<60%', min: .5, max: .6, correct: 0, total: 0 },
    { label: '60–<70%', min: .6, max: .7, correct: 0, total: 0 },
    { label: '70%+', min: .7, max: Infinity, correct: 0, total: 0 },
  ];
  let correct = 0;
  const trend = graded.map((row, i) => {
    if (row.grade === 'correct') correct++;
    const p = row.probability;
    if (typeof p === 'number' && p >= 0 && p <= 1) {
      const confidence = Math.max(p, 1 - p);
      const band = confidenceBands.find(band => confidence >= band.min && confidence < band.max);
      if (band) {
        band.total++;
        if (row.grade === 'correct') band.correct++;
      }
    }
    return correct / (i + 1);
  });
  const weekly = [...new Set(forecasts.map(row => row.week))].sort((a, b) => a - b).map(week => {
    const games = forecasts.filter(row => row.week === week);
    return { week, total: games.length, correct: games.filter(row => row.grade === 'correct').length,
      incorrect: games.filter(row => row.grade === 'incorrect').length };
  });
  const completed = weekly.filter(w => w.correct + w.incorrect > 0);
  const last = completed.at(-1), previous = completed.at(-2);
  const priorRate = previous ? previous.correct / (previous.correct + previous.incorrect) : null;
  const delta = last && priorRate !== null ? last.correct / (last.correct + last.incorrect) - priorRate : null;
  return { total: forecasts.length, correct, incorrect: graded.length - correct, graded: graded.length,
    pending: forecasts.filter(row => row.grade === 'pending').length,
    excluded: forecasts.filter(row => !['correct', 'incorrect', 'pending'].includes(row.grade)).length,
    accuracy: graded.length ? correct / graded.length : null, trend, weekly, delta, confidenceBands,
    latestWeek: last?.week, priorWeek: previous?.week, priorRate,
    form: graded.slice(-14).map(row => ({ gameId: row.game_id, correct: row.grade === 'correct' })) };
}

type Matchup = PredictionFields & { game_id: string; home_team: string; away_team: string };
export function modelAgreement(games: Matchup[]) {
  const models = availableModels(games, true);
  if (models.length < 2) return { models, points: [], unanimous: 0, total: 0, rate: null };
  const points = games.map(game => {
    const homeVotes = models.filter(model => probability(game, model) >= .5).length;
    const votes = Math.max(homeVotes, models.length - homeVotes);
    return { gameId: game.game_id, home: game.home_team, away: game.away_team,
      votes, total: models.length, share: votes / models.length,
      pick: homeVotes * 2 === models.length ? null : homeVotes * 2 > models.length ? game.home_team : game.away_team };
  });
  const unanimous = points.filter(point => point.votes === models.length).length;
  return { models, points, unanimous, total: points.length, rate: points.length ? unanimous / points.length : null };
}
