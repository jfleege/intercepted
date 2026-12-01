import type { Venue } from './heroVenues';
import { point, polygon, project } from './heroPerspective';

const closedBowl = new Set([
  'Allegiant Stadium', 'AT&T Stadium', 'Caesars Superdome', 'Ford Field', 'Lucas Oil Stadium',
  'Mercedes-Benz Stadium', 'NRG Stadium', 'SoFi Stadium', 'State Farm Stadium', 'U.S. Bank Stadium',
  'Bernabéu Stadium',
]);

/* The same camera projects the exterior wall, windows and concourse as the seating. */
export function StadiumBackdrop({ venue }: { venue: Venue }) {
  const covered = closedBowl.has(venue.name);
  const sectionCount = venue.feature === 'warehouse' ? 12 : 15;
  const decks = venue.decks[0];
  const outset = decks === 1 ? 46 : 77 + (decks - 2) * 31;
  const y = 25 - outset - 3;
  const lip = outset * 1.02 + (covered ? 25 : 12);
  const bays = Array.from({length:sectionCount}, (_, i) => {
    const left = 67 + i * 506 / sectionCount;
    const right = left + 506 / sectionCount;
    const crest = (x: number) => lip + (venue.feature === 'end-deck' ? 13 * Math.sin((x - 67) * Math.PI / 506) : 0);
    const panel = (a: number, b: number, inset: number, height: number) =>
      polygon([project(a,y,crest(a)-inset),project(b,y,crest(b)-inset),
        project(b,y,crest(b)-inset-height),project(a,y,crest(a)-inset-height)]);
    return <g key={i}>
      <polygon className="hp-exterior-wall" points={panel(left,right,0,covered ? 47 : 31)}/>
      {(covered || venue.feature === 'tower' || venue.feature === 'colonnade') && <>
        <polygon className="hp-concourse-glass" points={panel(left+3,right-3,7,11)}/>
        <polygon className="hp-concourse-glass" points={panel(left+3,right-3,22,10)}/>
      </>}
      <path className="hp-integrated-light" d={`M${point(project(left+4,y,crest(left+4)-2))}L${point(project(right-4,y,crest(right-4)-2))}`}/>
    </g>;
  });
  return <g className={venue.feature === 'warehouse' ? 'hp-backdrop hp-brick-backdrop' : 'hp-backdrop'}>{bays}</g>;
}

export function Lighthouse() {
  const anchor = point(project(673, 176, 22));
  return <g className="hp-lighthouse" transform={`translate(${anchor})`}>
    <path className="hp-lighthouse-base" d="M-14 3L-4 -1L13 3L15 9L-12 10Z"/>
    <path className="hp-lighthouse-shaft" d="M-10 4l3-64H8l3 64Z"/>
    <path className="hp-lighthouse-glass" d="M-11-69h23v10h-23Z"/>
    <path className="hp-lighthouse-cap" d="M-13-70l14-6l13 6v3h-27Z"/>
    <path fill="none" stroke="#a1a49e" strokeWidth=".7" d="M-10-60h21 M-4-68v8 M4-68v8 M2-56v51"/>
  </g>;
}
