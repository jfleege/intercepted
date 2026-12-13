import mounts from './stadiumBoardMounts.json' with { type: 'json' };
import { project } from './heroPerspective.ts';

export type Board = {
  x: number; y: number; width: number; height: number;
  transform?: string;
  tilt?: number; role?: 'main' | 'ribbon' | 'tower';
};

type End = -1 | 1;
const endBoard = (side: End, width: number, height: number, depth = 100, rise = 65): Board => {
  const [x, y] = project(320 + 394 * side, 200 - depth, rise);
  return { x, y, width, height, tilt: side * 23 };
};
const ends = (left = 108, right = left, height = 25): Board[] =>
  [endBoard(-1, left, height), endBoard(1, right, height)];
const corners = (width: number, height: number): Board[] => [
  endBoard(-1, width, height, 150, 65),
  endBoard(1, width, height, 150, 65),
  // The camera cuts off most of the near corners. Show only the panel faces in the cutaway.
  { x: 40, y: 308, width: width * .75, height, tilt: 23 },
  { x: 1100, y: 308, width: width * .75, height, tilt: -23 },
];
const fascia: Board[] = [
  { x: 349, y: 110, width: 178, height: 6, role: 'ribbon' },
  { x: 790, y: 110, width: 178, height: 6, role: 'ribbon' },
];
const withFascia = (boards: Board[]) => [...boards, ...fascia];
const asymmetric = (width: number, height: number) => [
  endBoard(-1, width, height, 143, 66),
  { x: 1091, y: 306, width, height, tilt: -21 },
];
const tampaTowers: Board[] = corners(28, 39).map(board => ({ ...board, role: 'tower' }));

// Screen positions are composed for the existing field cutaway, not an engineering survey.
const layouts: Readonly<Record<string, readonly Board[]>> = {
  'MetLife Stadium': withFascia(corners(106, 20)),
  'Allegiant Stadium': withFascia([
    endBoard(-1, 86, 23, 120, 64),
    { x: 44, y: 304, width: 74, height: 23, tilt: 22 },
    endBoard(1, 137, 29, 130, 66),
  ]),
  'Caesars Superdome': ends(164, 164, 17),
  'Raymond James Stadium': [...ends(111, 111, 34), ...tampaTowers],
  'State Farm Stadium': ends(120, 78, 28),
  'M&T Bank Stadium': withFascia(ends(113, 113, 29)),
  'Highmark Stadium': ends(115, 115, 26),
  'Bank of America Stadium': withFascia(ends(121, 121, 27)),
  'Soldier Field': ends(92, 92, 25),
  'Paycor Stadium': ends(88, 112, 24),
  'Huntington Bank Field': ends(119, 119, 26),
  'Empower Field at Mile High': [endBoard(1, 146, 42)],
  'Ford Field': ends(111, 102, 26),
  'Lambeau Field': ends(110, 110, 29),
  'NRG Stadium': ends(124, 124, 25),
  'Lucas Oil Stadium': asymmetric(100, 35),
  'EverBank Stadium': ends(134, 134, 30),
  'GEHA Field at Arrowhead Stadium': ends(84, 110, 31),
  'Hard Rock Stadium': withFascia(corners(93, 30)),
  'U.S. Bank Stadium': ends(133, 84, 30),
  'Gillette Stadium': [endBoard(-1, 153, 23, 122, 77), endBoard(1, 101, 23)],
  'Lincoln Financial Field': ends(101, 118, 25),
  'Acrisure Stadium': [endBoard(1, 131, 32)],
  'Lumen Field': ends(72, 122, 27),
  'Levi’s Stadium': ends(139, 128, 30),
  'Nissan Stadium': ends(107, 107, 25),
  'Northwest Stadium': withFascia(ends(108, 108, 25)),
  // For overhead displays, keep the artwork cutaway: show only the exposed display face/rim.
  'AT&T Stadium': [{ x: 574, y: 70, width: 298, height: 46 }],
  'SoFi Stadium': [{ x: 574, y: 72, width: 372, height: 32 }],
  'Mercedes-Benz Stadium': [{ x: 574, y: 69, width: 420, height: 24 }],
  'Bernabéu Stadium': [{ x: 574, y: 69, width: 404, height: 24 }],
  'Wembley Stadium': withFascia(ends(114, 114, 24)),
};

export function venueScoreboards(venue: string, season?: number) {
  if (venue === 'Nissan Stadium' && season !== undefined && season > 2026) return [];
  return Object.hasOwn(layouts, venue) ? layouts[venue] : [];
}

type Mount = { x: number; y: number; z: number; w: number; h: number; angle: number; role?: string };

function projectMount(mount: Mount): Board {
  const angle = mount.angle * Math.PI / 180;
  const face = (u: number, v: number) => project(
    320 + mount.x + Math.cos(angle) * u, 200 - mount.y - Math.sin(angle) * u, mount.z - v);
  const [x, y] = face(0, 0);
  const left = face(-mount.w / 2, 0), right = face(mount.w / 2, 0);
  const top = face(0, -mount.h / 2), bottom = face(0, mount.h / 2);
  const matrix = [(right[0]-left[0])/mount.w, (right[1]-left[1])/mount.w,
    (bottom[0]-top[0])/mount.h, (bottom[1]-top[1])/mount.h, x, y];
  return { x, y, width: mount.w, height: mount.h, transform: `matrix(${matrix.join(' ')})`,
    role: mount.role === 'ribbon' || mount.role === 'tower' ? mount.role : 'main' };
}

// Blender renders the housing and glass. Only text is drawn into its projected face.
const mountedBoards = new Map(Object.entries(mounts).map(([slug, faces]) => [slug, faces.map(projectMount)]));
export const renderedScoreboards = (slug: string) => mountedBoards.get(slug) ?? [];

export const scoreboardRim = (venue: string) =>
  venue === 'SoFi Stadium' ? 'oval' :
    venue === 'Mercedes-Benz Stadium' || venue === 'Bernabéu Stadium' ? 'halo' : undefined;

export type BoardCue = { at: number; title: string; ribbon: string };
export function playBoardCue(kind: string, arrival: number, recovered?: number): BoardCue | undefined {
  switch (kind) {
    case 'pass': return { at: arrival, title: 'PASS COMPLETE', ribbon: 'COMPLETE' };
    case 'interception': return { at: arrival, title: 'INTERCEPTION', ribbon: 'TAKEAWAY' };
    case 'punt': return { at: arrival, title: 'PUNT RETURN', ribbon: 'RETURN' };
    case 'field-goal': return { at: arrival, title: 'FIELD GOAL', ribbon: 'KICK IS GOOD' };
    case 'fumble': return recovered === undefined ? undefined :
      { at: recovered, title: 'FUMBLE RECOVERED', ribbon: 'TAKEAWAY' };
    default: return undefined;
  }
}

export function boardPhase(time: number, snap: number, cue?: BoardCue) {
  if (time < snap) return 'ready';
  if (cue && time >= cue.at) return 'result';
  return 'play';
}
