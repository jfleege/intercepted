import assert from 'node:assert/strict';
import test from 'node:test';
import { completedWeekMetrics } from '../src/performanceWeeks.ts';

const winner = (week, status = 'graded', grade = 'correct', season = 2026) => ({
  season, week, family: 'winners', status, grade,
});

test('weekly accuracy excludes partial weeks and keeps tied games out of the denominator', () => {
  const rows = [
    winner(2, 'graded', 'incorrect'),
    winner(3),
    winner(2),
    winner(2, 'tie', 'tie'),
    winner(3, 'pending', null),
    winner(1, 'graded', 'correct', 2025),
  ];
  assert.deepEqual(completedWeekMetrics(rows, rows, 'accuracy'), [
    { week: 2, value: 0.5, samples: 2 },
  ]);
});

test('error trends use the selected forecast rows and preserve zero error', () => {
  const calendar = [winner(4), winner(5), winner(6), winner(6, 'pending')];
  const row = (week, loss, status = 'graded') => ({ season: 2026, week, loss, status, family: 'yardage' });
  const forecasts = [
    row(4, 6), row(4, 4), row(4, null, 'missing_stats'),
    row(5, 0), row(5, null), row(6, 16), row(7, 12),
  ];
  assert.deepEqual(completedWeekMetrics(calendar, forecasts, 'loss'), [
    { week: 4, value: 5, samples: 2 },
    { week: 5, value: 0, samples: 1 },
  ]);
  assert.deepEqual(completedWeekMetrics(calendar, [], 'loss'), []);
});
