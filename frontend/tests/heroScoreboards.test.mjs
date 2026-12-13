import assert from 'node:assert/strict';
import test from 'node:test';
import profiles from '../src/stadiumRenderProfiles.json' with { type: 'json' };
import { boardPhase, playBoardCue, renderedScoreboards, scoreboardRim, venueScoreboards } from '../src/heroScoreboards.ts';

test('every rendered home venue has a board and shared stadiums use venue identity', () => {
  for (const {venue} of Object.values(profiles)) {
    assert.ok(venueScoreboards(venue, 2026).length > 0, venue);
  }
  assert.equal(venueScoreboards('MetLife Stadium').filter(b => !b.role).length, 4);
  assert.equal(venueScoreboards('Allegiant Stadium').filter(b => !b.role).length, 3);
  assert.equal(venueScoreboards('Raymond James Stadium').filter(b => b.role === 'tower').length, 4);
  assert.equal(scoreboardRim('SoFi Stadium'), 'oval');
  assert.equal(scoreboardRim('Mercedes-Benz Stadium'), 'halo');
  assert.deepEqual(venueScoreboards('Unmapped venue'), []);
  assert.deepEqual(venueScoreboards('constructor'), []);
  assert.deepEqual(venueScoreboards('Nissan Stadium', 2027), []);
});

test('display waits for the actual simulated ball arrival or recovery', () => {
  for (const kind of ['pass', 'interception', 'punt', 'field-goal', 'fumble']) {
    const cue = playBoardCue(kind, 4.24, 5.74);
    assert.ok(cue);
    assert.equal(cue.at, kind === 'fumble' ? 5.74 : 4.24);
    assert.equal(boardPhase(0, 1.55, cue), 'ready');
    assert.equal(boardPhase(cue.at - .01, 1.55, cue), 'play');
    assert.equal(boardPhase(cue.at, 1.55, cue), 'result');
  }
  assert.equal(boardPhase(8, 1.55, playBoardCue('run', 3)), 'play');
  assert.equal(playBoardCue('fumble', 3), undefined);
});

test('rendered cabinets have finite projected text anchors at each home ground', () => {
  for (const slug of Object.keys(profiles)) {
    const boards = renderedScoreboards(slug);
    assert.ok(boards.length, slug);
    for (const board of boards) {
      assert.ok(board.width > 0 && board.height > 0, slug);
      assert.ok(Number.isFinite(board.x) && Number.isFinite(board.y), slug);
      assert.match(board.transform, /^matrix\([-.\d e+]+\)$/);
    }
  }
  assert.equal(renderedScoreboards('metlife').filter(b => b.role === 'main').length, 4);
  assert.equal(renderedScoreboards('allegiant').filter(b => b.role === 'main').length, 3);
  assert.equal(renderedScoreboards('raymond-james').filter(b => b.role === 'tower').length, 4);
});
