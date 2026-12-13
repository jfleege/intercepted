import assert from 'node:assert/strict';
import test from 'node:test';
import { createHeroInteractions } from '../src/heroInteraction.ts';
import { createBallPlay, SNAP } from '../src/heroPlayerMotion.ts';

const formation = () => [
  [
    { x: 40, y: 4 }, { x: 40, y: 16 }, { x: 40, y: 28 },
    { x: 40, y: 41 }, { x: 33, y: 21 }, { x: 29, y: 27 },
    ...[0, 1, 2, 3, 4].map(i => ({ x: 40, y: 20 + i * 3 })),
  ],
  [
    ...[0, 1, 2, 3, 4].map(i => ({ x: 47.4, y: 20 + i * 3 })),
    { x: 59, y: 23 }, { x: 60, y: 29 }, { x: 49, y: 4 },
    { x: 49, y: 42 }, { x: 78, y: 12 }, { x: 78, y: 35 },
  ],
];

test('presnap and special-team coordinates remain unchanged', () => {
  const points = formation();
  assert.equal(createHeroInteractions({kind: 'pass', target: 0}, points)(SNAP, points), points);
  for (const kind of ['punt', 'field-goal']) {
    const sample = createHeroInteractions({kind, target: 4}, points);
    assert.equal(sample(SNAP + 3, points), points);
  }
});

test('opposing linemen engage with separation instead of walking through each other', () => {
  const start = formation();
  const sample = createHeroInteractions({kind: 'run', target: 4}, start);
  const pair = formation();
  pair[0][6] = {x: 45, y: 19};
  pair[1][0] = {x: 43, y: 21};
  const [offense, defense] = sample(SNAP + 2.7, pair);
  assert.ok(Math.abs(defense[0].x - offense[6].x - 1.2) < 1e-8);
  assert.ok(offense[6].y > pair[0][6].y);
  assert.ok(defense[0].y < pair[1][0].y);
  assert.deepEqual(pair[0][6], {x: 45, y: 19}, 'the authored track remains untouched');
  assert.equal(offense[4], pair[0][4], 'the ball carrier keeps the authored position');
});

test('coverage shades the receiver who breaks across its lane, with a bounded adjustment', () => {
  const start = formation();
  const sample = createHeroInteractions({kind: 'pass', target: 0}, start);
  const points = formation();
  points[1][7] = {x: 58, y: 5};
  points[0][0] = {x: 63, y: 15};
  assert.equal(sample(SNAP + .2, points)[1][7], points[1][7], 'no instant reaction');
  const defender = sample(SNAP + 2, points)[1][7];
  assert.ok(defender.y > points[1][7].y, 'shades toward the receiver');
  assert.ok(defender.y - points[1][7].y <= 2.2);
  points[0][0] = {x: 63, y: 1};
  assert.ok(sample(SNAP + 2, points)[1][7].y < points[1][7].y, 'follows the opposite cut');
});

test('interception and fumble targets stay aligned with the ball after possession changes', () => {
  for (const {kind, target, recovery, collector} of [
    {kind: 'interception', target: 9, collector: 9},
    {kind: 'fumble', target: 4, recovery: 5, collector: 5},
  ]) {
    const points = formation();
    const tracks = points.map(team => team.map(p => ({positionAt: () => p})));
    const sample = createHeroInteractions({kind, target, recovery}, points);
    const adjusted = sample(SNAP + 5, points);
    assert.equal(adjusted[1][collector], points[1][collector]);
    const ball = createBallPlay(tracks[0], tracks[1], kind, target, recovery).sample(SNAP + 5);
    assert.deepEqual(ball.carrier, [1, collector]);
    assert.deepEqual(ball.position, {x: adjusted[1][collector].x + .26, y: adjusted[1][collector].y + .14});
  }
});
