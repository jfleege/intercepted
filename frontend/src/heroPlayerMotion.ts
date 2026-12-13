import { project } from './heroPerspective.ts';
import type { PlayKind } from './heroPlays';
import { TEAM_COLORS } from './teams.ts';
import { playBoardCue } from './heroScoreboards.ts';

const X_PER_YARD = 584 / 120;
const Y_PER_YARD = 350 / (160 / 3);
const METRES_PER_YARD = .9144;
const UNITS_PER_METRE = X_PER_YARD / METRES_PER_YARD;

export const SNAP = 1.55;
export const QB = 5;
export const CENTER = 8;
export const fraction = (value: number, start: number, end: number) =>
  Math.max(0, Math.min(1, (value - start) / (end - start)));

export const yardRoute = (path: string) => path.replace(
  /(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g,
  (_, x, y) => `${Number(x) / X_PER_YARD} ${Number(y) / Y_PER_YARD}`,
);

export function trackingPath(path: SVGPathElement, speed: number, acceleration: number, delay = 0) {
  const length = path.getTotalLength();
  const distanceAt = (time: number) => {
    const running = Math.max(0, time - SNAP - delay);
    const ramp = Math.min(acceleration, running);
    return Math.min(length, speed * (running - ramp + ramp * ramp / (2 * acceleration)));
  };
  return {
    length,
    distanceAt,
    positionAt: (time: number) => path.getPointAtLength(distanceAt(time)),
    directionAt: (time: number) => {
      const distance = distanceAt(time);
      const near = path.getPointAtLength(Math.max(0, distance - .19));
      const far = path.getPointAtLength(Math.min(length, distance + .19));
      return (Math.round(Math.atan2(near.y - far.y, far.x - near.x) / (Math.PI / 4)) + 8) % 8;
    },
  };
}

type FieldPoint = Pick<DOMPoint, 'x' | 'y'>;
export const screen = ({x, y}: FieldPoint, metres = 0) =>
  project(x * X_PER_YARD, y * Y_PER_YARD, metres * UNITS_PER_METRE);
export const spriteSize = ({x, y}: FieldPoint, metres: number) =>
  screen({x: x + metres / METRES_PER_YARD, y})[0] - screen({x,y})[0];

type Track = ReturnType<typeof trackingPath>;

type Carrier = readonly [side: 0 | 1, player: number];
type BallState = { position: FieldPoint; height: number; angle: number; carrier?: Carrier; visible?: boolean };
const passer: Carrier = [0, QB];
export const PUNT_ARRIVAL = SNAP + 3.8;

function flight(from: FieldPoint, to: FieldPoint, progress: number, startHeight: number, endHeight: number, arc: number) {
  const [ax, ay] = screen(from, startHeight);
  const [bx, by] = screen(to, endHeight);
  return {
    position: {x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress},
    height: startHeight * (1 - progress) + endHeight * progress + arc * 4 * progress * (1 - progress),
    angle: Math.atan2(by - ay, bx - ax) * 180 / Math.PI,
  };
}

export function createBallPlay(offense: Track[], defense: Track[], kind: PlayKind, target: number, recovery?: number) {
  const groups = [offense, defense] as const;
  const snapped = SNAP + .23;
  const center = offense[CENTER].positionAt(0);
  const qb = offense[QB];
  const isPass = kind === 'pass' || kind === 'interception';
  const receiver: Carrier = [kind === 'punt' || kind === 'interception' ? 1 : 0, target];
  const receiverTrack = groups[receiver[0]][receiver[1]];
  const release = SNAP + (isPass ? 2.48 : kind === 'punt' ? 1.45 : kind === 'field-goal' ? 1.33 : .99);
  const from = qb.positionAt(release);
  let arrival = kind === 'punt' ? PUNT_ARRIVAL : release + (kind === 'field-goal' ? 1.22 : .14);
  if (isPass) {
    arrival = release + .9;
    for (let i = 0; i < 5; i++) {
      const to = receiverTrack.positionAt(arrival);
      arrival = release + Math.max(.35, Math.hypot(to.x - from.x, to.y - from.y) / 24);
    }
  }
  const carried = (carrier: Carrier, time: number) => {
    const point = groups[carrier[0]][carrier[1]].positionAt(time);
    return {position: {x: point.x + .26, y: point.y + .14}, height: 1.23, angle: -13, carrier};
  };
  const looseAt = SNAP + 3.55;
  const recoveredAt = looseAt + .64;
  return {
    windupAt: isPass ? release : undefined,
    boardCue: playBoardCue(kind, arrival, recovery === undefined ? undefined : recoveredAt),
    sample(time: number): BallState {
      if (time < SNAP) return {position: {x: center.x - .20, y: center.y}, height: .13, angle: 0};
      if (time < snapped) return flight(center, qb.positionAt(snapped), fraction(time, SNAP, snapped), .13, 1.23, 0);
      if (time < release) return carried(passer, time);
      if (time < arrival || kind === 'field-goal') {
        const to = kind === 'field-goal' ? {x: 626 / X_PER_YARD, y: 200 / Y_PER_YARD} : receiverTrack.positionAt(arrival);
        const arc = kind === 'punt' ? 11 : kind === 'field-goal' ? 8 : isPass ? 2.6 : 0;
        const startHeight = kind === 'field-goal' ? .16 : isPass ? 1.8 : 1.23;
        const endHeight = kind === 'field-goal' ? 5 : 1.23;
        return {...flight(from, to, fraction(time, release, arrival), startHeight, endHeight, arc),
          visible: kind !== 'field-goal' || time < arrival + .12};
      }
      if (kind === 'fumble' && time >= looseAt && recovery !== undefined) {
        const recovering: Carrier = [1, recovery];
        if (time >= recoveredAt) return carried(recovering, time);
        const progress = fraction(time, looseAt, recoveredAt);
        const bounce = flight(receiverTrack.positionAt(looseAt), defense[recovery].positionAt(recoveredAt), progress, .55, .15, .23);
        return {...bounce, angle: progress * 510};
      }
      return carried(receiver, time);
    },
  };
}

const uniformColors: Record<string, [helmet: string, pants: string, jersey?: string]> = {
  ARI: ['#f3f1eb', '#e9e9eb'], ATL: ['#24252a', '#f0f0ef', '#26272b'],
  BAL: ['#232227', '#f0edf5'], BUF: ['#f3f4fa', '#f3f4fa'],
  CAR: ['#a6adb3', '#b2b7ba', '#202226'], CHI: ['#20283b', '#f0eee9', '#222e47'],
  CIN: ['#f65d27', '#f1f1ed', '#252628'], CLE: ['#f4662b', '#f1eee9', '#382a28'],
  DAL: ['#adc3d0', '#a7bec8', '#253d66'], DEN: ['#202b4c', '#f2f2f4'],
  DET: ['#acb5bc', '#abb5c0'], GB: ['#ffb82c', '#ffb82c', '#29463f'],
  HOU: ['#243449', '#272e3f'], IND: ['#f4f3f1', '#f2f2f3', '#174879'],
  JAX: ['#22262b', '#eeeef0', '#007786'], KC: ['#d91f3d', '#f1eeec'],
  LA: ['#234d9e', '#ffcd2f', '#1657b5'], LAC: ['#f2f1ed', '#ffc63a', '#138acc'],
  LV: ['#b3b8bc', '#b3b8bc', '#26272b'], MIA: ['#eeeef3', '#f0f2f2'],
  MIN: ['#5d348d', '#f3f2ef'], NE: ['#acb4c6', '#293d5a', '#293d5a'],
  NO: ['#c3ab79', '#c3ab79', '#2a2a2b'], NYG: ['#1d448b', '#f3f0f0', '#20458a'],
  NYJ: ['#246d4d', '#eff1ee'], PHI: ['#245761', '#ebefef', '#245761'],
  PIT: ['#28292c', '#fbb62b', '#222326'], SEA: ['#26364f', '#26364f', '#2c405c'],
  SF: ['#b9a076', '#be9e69'], TB: ['#77716a', '#77716a', '#c32330'],
  TEN: ['#233555', '#e9edf2', '#4e92c8'], WAS: ['#732c3b', '#e8d2a4', '#852f40'],
};

export function uniformMatrix(team: string | undefined, away: boolean) {
  const [helmet, pants, primary] = uniformColors[team ?? ''] ?? ['#aebac2', '#bfd0d5', '#406078'];
  const jersey = away ? '#ecefee' : primary ?? TEAM_COLORS[team ?? ''] ?? '#406078';
  const channels = [jersey, helmet, pants].map(hex =>
    [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255));
  const rows = [0, 1, 2].map(index => `${channels[0][index]} ${channels[1][index]} ${channels[2][index]} 0 0`);
  return `${rows.join(' ')} 0 0 0 1 0`;
}
