import assert from 'node:assert/strict';
import test from 'node:test';
import { createArtworkCache } from '../src/heroArtwork.ts';
import { plays } from '../src/heroPlays.ts';
import { createBallPlay, PUNT_ARRIVAL, SNAP } from '../src/heroPlayerMotion.ts';

test('playbook varies field position and keeps eleven players per side', () => {
  assert.ok(new Set(plays.map(play => play.line)).size >= 7);
  assert.ok(plays.every(play => play.paths.length === 11 && play.defense.length === 11));
  for (const kind of ['punt', 'field-goal', 'interception', 'fumble']) {
    assert.equal(plays.filter(play => play.kind === kind).length, 1);
  }
});

test('punt and turnovers transfer possession; the field goal clears and leaves the scene', () => {
  const offense = Array.from({length:11}, (_, i) => ({positionAt: time => ({x: 30 + i + time, y: 26})}));
  const defense = Array.from({length:11}, (_, i) => ({positionAt: time => ({x: 50 + i - time, y: 31})}));
  const punt = createBallPlay(offense, defense, 'punt', 10);
  assert.ok(punt.sample(PUNT_ARRIVAL - 1).height > 8);
  assert.deepEqual(punt.sample(PUNT_ARRIVAL + .3).carrier, [1, 10]);
  assert.deepEqual(createBallPlay(offense, defense, 'interception', 9).sample(7).carrier, [1, 9]);
  const fumble = createBallPlay(offense, defense, 'fumble', 4, 5);
  assert.equal(fumble.sample(SNAP + 3.7).carrier, undefined);
  assert.deepEqual(fumble.sample(SNAP + 4.5).carrier, [1, 5]);
  const fieldGoal = createBallPlay(offense, defense, 'field-goal', 5);
  assert.ok(fieldGoal.sample(SNAP + 2).height > 6);
  assert.equal(fieldGoal.sample(7).visible, false);
});

test('artwork cache shares pending decode and bounds retained entries', async () => {
  const calls = [];
  const load = createArtworkCache(async url => { calls.push(url); return url; }, 2);
  assert.equal(load('one'), load('one'));
  await load('two');
  await load('three');
  await load('one');
  assert.deepEqual(calls, ['one','two','three','one']);
});
