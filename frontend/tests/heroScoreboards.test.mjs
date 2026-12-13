import assert from 'node:assert/strict';
import test from 'node:test';
import mounts from '../src/stadiumBoardMounts.json' with { type: 'json' };
import sightlines from '../src/stadiumBoardSightlines.json' with { type: 'json' };
import profiles from '../src/stadiumRenderProfiles.json' with { type: 'json' };
import { boardPhase, playBoardCue, renderedScoreboards, scoreboardRim, venueScoreboards } from '../src/heroScoreboards.ts';

test('every rendered home venue has a board and shared stadiums use venue identity', () => {
  for (const {venue} of Object.values(profiles)) {
    if (venue !== 'Mercedes-Benz Stadium') assert.ok(venueScoreboards(venue, 2026).length > 0, venue);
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

test('scoreboard animation uses only audited sections inside the projected face', () => {
  for (const [slug, windows] of Object.entries(sightlines)) {
    const boards = renderedScoreboards(slug);
    assert.equal(boards.length, windows.length, slug);
    assert.equal(new Set(windows.map(([index]) => index)).size, windows.length, slug);
    for (const [index, u, v, width, height] of windows) {
      assert.ok(mounts[slug][index] && width > 0 && height > 0, slug);
      assert.ok(Math.abs(u) + width / 2 <= .5 && Math.abs(v) + height / 2 <= .5, slug);
    }
    for (const board of boards) {
      assert.ok(board.width > 0 && board.height > 0, slug);
      assert.ok(Number.isFinite(board.x) && Number.isFinite(board.y), slug);
      assert.match(board.transform, /^matrix\([- .\d e+]+\)$/);
      const corners = board.face.split(' ').map(pair => pair.split(',').map(Number));
      assert.equal(corners.length, 4, slug);
      for (const [x, y] of corners) assert.ok(x >= 4 && x <= 1138 && y >= 24 && y <= 415, slug);
    }
  }
  assert.ok(renderedScoreboards('metlife').some(b => b.role === 'main'));
  assert.deepEqual(renderedScoreboards('caesars-superdome-original'), []);
});

test('Allegiant has the sourced end-zone board scales and does not animate the off-camera face', () => {
  const mains = mounts.allegiant.filter(b => !b.role);
  assert.deepEqual(mains.map(b => b.id), ['north-far', 'north-near', 'south-main']);
  assert.equal(mains[0].w, mains[1].w);
  assert.equal(mains[0].h, mains[2].h);
  assert.ok(Math.abs(mains[2].w / mains[0].w - 255 / 122) < .001);
  assert.deepEqual(renderedScoreboards('allegiant').filter(b => b.role === 'main').map(b => b.id),
    ['north-far', 'south-main']);
});

test('the Atlanta hero cutaway omits the central display without affecting other hanging boards', () => {
  assert.deepEqual(renderedScoreboards('mercedes-benz'), []);
  assert.deepEqual(venueScoreboards('Mercedes-Benz Stadium', 2026), []);
  for (const slug of ['att', 'sofi', 'bernabeu']) assert.ok(renderedScoreboards(slug).length, slug);
});
