import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardMoneylines } from '../src/dashboardMoneylines.ts';

test('compares only the four approved sportsbooks and never fills missing odds', () => {
  const dk = {bookmaker:'DraftKings', away_moneyline:-130, home_moneyline:110};
  const result = dashboardMoneylines({...dk, by_book:{
    draftkings:dk,
    fanduel:{away_moneyline:-125,home_moneyline:105},
    betmgm:{away_moneyline:0,home_moneyline:115},
    williamhill_us:{away_moneyline:999,home_moneyline:999},
  }});
  assert.deepEqual(result.rows.map(row => row.book), ['draftkings','fanduel','betmgm','betrivers']);
  assert.equal(result.bestAway,-125);
  assert.equal(result.bestHome,115);
  assert.equal(result.rows[2].away,null);
  assert.equal(result.rows[3].home,null);
});

test('supports older single-book snapshots without implying a comparison', () => {
  const { rows, bestAway, bestHome } = dashboardMoneylines({bookmaker:'DraftKings', away_moneyline:120, home_moneyline:-140});
  assert.equal(rows[0].away,120);
  assert.equal(bestAway,null);
  assert.equal(bestHome,null);
});
