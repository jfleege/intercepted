import type { PlayKind } from './heroPlays';
import { SNAP } from './heroPlayerMotion.ts';

type FieldPoint = { x: number; y: number };
type Positions = readonly [readonly FieldPoint[], readonly FieldPoint[]];
type Play = { kind: PlayKind; target: number; recovery?: number };

const FIRST_BLOCKER = 6;
const LINEMEN = 5;
const ELIGIBLE = 5;
const CONTACT_GAP = 1.2; // Yards between opposing centers, not between sprite bounds.
const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));
const ease = (value: number) => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};

function coverageAssignments([offense, defense]: Positions) {
  // Assign from the line outward, so outside corners claim routes before deep help.
  // A fixed assignment avoids defenders snapping to a different receiver at a crossing.
  const available = offense.slice(0, ELIGIBLE).map((_, index) => index);
  const back = defense.map((_, index) => index).slice(LINEMEN);
  back.sort((a, b) => defense[a].x - defense[b].x);
  return back.map(index => {
    const defender = defense[index];
    const cost = (receiver: number) => {
      const candidate = offense[receiver];
      return Math.abs(candidate.y - defender.y) + .12 * Math.abs(candidate.x - defender.x);
    };
    const candidates = available.length ? available : offense.slice(0, ELIGIBLE).map((_, i) => i);
    const receiver = candidates.reduce(
      (best, candidate) => cost(candidate) < cost(best) ? candidate : best,
      candidates[0],
    );
    if (available.includes(receiver)) available.splice(available.indexOf(receiver), 1);
    return [index, receiver] as const;
  });
}

/**
 * Small display-space adjustments on top of the authored routes. The ball
 * simulation uses the untouched tracks; catch, return, and recovery targets
 * therefore keep the exact position used by the ball.
 */
export function createHeroInteractions(play: Play, formation: Positions) {
  if (play.kind === 'punt' || play.kind === 'field-goal' ||
      formation[0].length < 11 || formation[1].length < 11) {
    return (_time: number, positions: Positions) => positions;
  }

  const assignments = coverageAssignments(formation);
  const ballOffense = play.kind === 'interception' ? -1 : play.target;
  const ballDefense = play.kind === 'interception' ? play.target :
    play.kind === 'fumble' ? play.recovery : undefined;
  const isRun = play.kind === 'run' || play.kind === 'fumble';

  return (time: number, positions: Positions): Positions => {
    if (time <= SNAP) return positions;
    const [offense, defense] = positions;
    const adjustedOffense = [...offense];
    const adjustedDefense = [...defense];
    const age = time - SNAP;

    for (let lane = 0; lane < LINEMEN; lane++) {
      const blocker = FIRST_BLOCKER + lane;
      if (blocker === ballOffense || lane === ballDefense) continue;
      const o = offense[blocker];
      const d = defense[lane];
      const gap = d.x - o.x;
      const engagement = ease((2.65 - gap) / 1.45);
      if (engagement === 0) continue;

      const separate = Math.max(0, (CONTACT_GAP - gap) / 2);
      const drive = (isRun ? 1 : -1) * (.34 + .07 * (2 - lane)) *
        engagement * ease((age - .6) / 2);
      const matchY = clamp((d.y - o.y) * .34, .42) * engagement;
      adjustedOffense[blocker] = { x: o.x - separate + drive, y: o.y + matchY };
      adjustedDefense[lane] = { x: d.x + separate + drive, y: d.y - matchY };
    }

    const react = ease((age - (isRun ? 1.45 : .38)) / (isRun ? 1.1 : .75));
    if (react > 0) {
      for (const [index, receiver] of assignments) {
        if (index === ballDefense) continue;
        const d = defense[index];
        const o = offense[isRun ? play.target : receiver];
        if (!o) continue;
        const dx = o.x - d.x;
        const dy = o.y - d.y;
        const nearby = ease(((isRun ? 23 : 33) - Math.hypot(dx, dy)) / (isRun ? 15 : 22));
        const blend = react * nearby;
        if (blend === 0) continue;

        // Keep the coverage shell readable: linebackers/backs angle toward
        // an opponent without giving up their original assignment entirely.
        adjustedDefense[index] = {
          x: d.x + clamp(dx * (isRun ? .24 : .12), isRun ? 2.2 : 1.3) * blend,
          y: d.y + clamp(dy * (isRun ? .34 : .28), isRun ? 2.8 : 2.2) * blend,
        };
      }
    }

    return [adjustedOffense, adjustedDefense];
  };
}
