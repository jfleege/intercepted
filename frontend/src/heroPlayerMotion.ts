import { project } from './heroPerspective';
import { TEAM_COLORS } from './teams';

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

export function ballExchange(qb: Track, receiver: Track, isPass: boolean) {
  const release = SNAP + (isPass ? 2.48 : .99);
  if (!isPass) return {release, arrival: release + .14};
  const from = qb.positionAt(release);
  // Solve for a throw to where the receiver will be when the ball arrives.
  let duration = .9;
  for (let i = 0; i < 5; i++) {
    const to = receiver.positionAt(release + duration);
    duration = Math.max(.35, Math.hypot(to.x - from.x, to.y - from.y) / 24);
  }
  return {release, arrival: release + duration};
}

export function trackBall(offense: Track[], time: number, target: number, isPass: boolean,
                          {release, arrival}: ReturnType<typeof ballExchange>) {
  const snapped = SNAP + .23;
  const center = offense[CENTER].positionAt(0);
  const qb = offense[QB];
  const receiver = offense[target];
  if (time < SNAP) return {position: {x: center.x - .20, y: center.y}, height: .13, angle: 0};
  if (time >= snapped && (time < release || time >= arrival)) {
    const carrier = time < release ? qb.positionAt(time) : receiver.positionAt(time);
    return {position: {x: carrier.x + .26, y: carrier.y + .14}, height: 1.23, angle: -13};
  }
  const snapping = time < snapped;
  const from = snapping ? center : qb.positionAt(release);
  const to = snapping ? qb.positionAt(snapped) : receiver.positionAt(arrival);
  const t = snapping ? fraction(time, SNAP, snapped) : fraction(time, release, arrival);
  const startHeight = snapping ? .13 : isPass ? 1.80 : 1.23;
  const arc = !snapping && isPass ? 4.9 * (arrival - release) ** 2 * t * (1 - t) : 0;
  const height = startHeight * (1 - t) + 1.23 * t + arc;
  const a = screen(from, startHeight);
  const b = screen(to, 1.23);
  return {position: {x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t},
    height, angle: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI};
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
