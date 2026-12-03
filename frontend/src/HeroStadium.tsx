import { memo, useId } from 'react';
import ship from './assets/buccaneer-cove-ship.webp';
import superdome from './assets/caesars-superdome.webp';
import { Lighthouse, StadiumBackdrop } from './HeroArchitecture';
import type { Venue } from './heroVenues';
import { point, polygon, project } from './heroPerspective';

type Side = 0 | 1 | 2 | 3;

// Sections span each sideline/end zone plus half of each adjoining rounded corner.
function rim(side: Side, position: number, offset: number, corner: number, rise: number): [number, number] {
  const radius = Math.min(corner, 128);
  const centers = [[28 + radius,25 + radius], [612 - radius,25 + radius],
    [612 - radius,375 - radius], [28 + radius,375 - radius]];
  const start = centers[side];
  const end = centers[(side + 1) % 4];
  const angle = (side - 1) * Math.PI / 2;
  const arc = .16;
  const t = Math.max(0, Math.min(1, (position - arc) / (1 - 2 * arc)));
  const turn = (Math.min(0, position - arc) + Math.max(0, position - (1 - arc))) / arc * Math.PI / 4;
  return project(
    start[0] + (end[0] - start[0]) * t + Math.cos(angle + turn) * (radius + offset),
    start[1] + (end[1] - start[1]) * t + Math.sin(angle + turn) * (radius + offset),
    rise,
  );
}

const sides: Side[] = [1, 0, 2, 3];
const riseBySide = [1.02, .69, .24, .58];
const sideLight = [.82, .68, .94, .76];

function deckSlope(side: Side, position: number) {
  const main = riseBySide[side];
  const adjacent = riseBySide[(side + (position < .5 ? 3 : 1)) % 4];
  const corner = Math.max(0, 1 - Math.min(position, 1 - position) / .2);
  return main + (adjacent - main) * corner / 2;
}

function Deck({ venue, side, tier, material }: { venue: Venue; side: Side; tier: number; material: string }) {
  const sections = side % 2 ? 10 : 19;
  const depth = tier === 0 ? 34 : 25;
  const offset = 12 + (tier === 0 ? 0 : 40 + 31 * (tier - 1));
  const rows = tier === 0 ? 11 : 8;
  const back = (position: number, distance: number, drop = 0) =>
    rim(side, position, offset + distance, venue.corner, (offset + distance) * deckSlope(side, position) - drop);
  const seats = ['', '', ''];
  let seatEdges = '';
  const rails: string[] = [];
  const risers: string[] = [];
  const steps: string[] = [];
  const panels: string[] = [];
  const treads: string[] = [];
  const windows: string[] = [];

  for (let section = 0; section < sections; section += 1) {
    if (side === 1 && ['ship', 'pools', 'lighthouse', 'renovation'].includes(venue.feature) && section >= 2 && section <= 6) continue;
    if (side === 1 && venue.feature === 'hawks-nest' && (section < 3 || section > 6)) continue;
    const left = section / sections;
    const right = (section + 1) / sections;
    const aisle = (right - left) * .09;

    panels.push(polygon([back(left, 0), back(right, 0), back(right, depth), back(left, depth)]));
    risers.push(polygon([back(left, 0), back(right, 0), back(right, 0, 5), back(left, 0, 5)]));
    rails.push(`M${point(back(left, 0, -3))}L${point(back(right, 0, -3))}M${point(back(left, 0))}L${point(back(left, depth))}`);
    if (tier > 0) {
      const start = back(left + aisle * 1.5, 0, 1.6);
      const end = back(right - aisle * 1.5, 0, 1.6);
      windows.push(`M${point(start)}L${point(end)}`);
    }

    const seatsPerSection = side % 2 ? 9 : 12;
    for (let row = 0; row < rows; row += 1) {
      const distance = (row + .6) * depth / rows;
      treads.push(`M${point(back(left + aisle, distance))}L${point(back(right - aisle, distance))}`);
      steps.push(`M${point(back(left, distance))}L${point(back(left + aisle, distance))}`);
      const span = (right - left - aisle * 2) / seatsPerSection;
      for (let seat = 0; seat < seatsPerSection; seat += 1) {
        const start = left + aisle + seat * span;
        const variation = (seat * 19 + row * 17 + section * 29 + (seat * row + 3) * 11) % 31;
        const end = start + .74 * span;
        const seatBase = back(start, distance);
        const seatEnd = back(end, distance);
        const seatTop = back(start, distance + .9, -1.4);
        const seatTopEnd = back(end, distance + .9, -1.4);
        seats[variation < 10 ? 0 : variation < 28 ? 1 : 2] += `M${point(seatBase)}L${point(seatEnd)}L${point(seatTopEnd)}L${point(seatTop)}Z`;
        seatEdges += `M${point(seatTop)}L${point(seatTopEnd)}`;
      }
    }
  }
  return <g className="hp-deck" opacity={sideLight[side]}>
    {risers.map((shape, index) => <polygon key={index} points={shape} className="hp-deck-face"/>)}
    {panels.map((shape, index) => <polygon key={index} points={shape} fill={material} className="hp-deck-tread"/>)}
    <path d={treads.join('')} className="hp-tread-edge"/>
    <path d={seats[0]} fill={venue.seats} className="hp-seat-shadow"/>
    <path d={seats[1]} fill={venue.seats} className="hp-seat-color"/>
    <path d={seats[2]} fill={venue.seats} className="hp-seat-light"/>
    <path d={seatEdges} className="hp-seat-edge"/>
    <path d={steps.join('')} className="hp-aisle-steps"/>
    <path d={rails.join('')} className="hp-bowl-rail"/>
    <path d={windows.join('')} className="hp-suite-windows"/>
  </g>;
}

function BuccaneerCove() {
  const anchor = point(project(648, 201, 12));
  return <g className="hp-buccaneer-cove" transform={`translate(${anchor}) scale(.73)`}>
    <path className="hp-ship-dock" d="M-65 37L62 23L86 43L-43 63Z M-43 63v9L86 53V43L-43 63 M-65 37v9l22 26"/>
    <image className="hp-ship-image" href={ship} x="-59" y="-25" width="134" height="73"/>
  </g>;
}

export const StadiumBowl = memo(function StadiumBowl({ venue }: { venue: Venue }) {
  const materialId = useId();
  const fadeId = `${materialId}-fade`;
  const pool = (x: number, y: number) =>
    polygon([project(x, y, 13), project(x + 22, y, 13), project(x + 22, y + 44, 13), project(x, y + 44, 13)]);
  return <g className="hp-stadium" data-venue={venue.name}>
    <defs>
      <linearGradient id={materialId} x2="0" y1="0" y2="1">
        <stop stopColor="#46505a"/><stop offset=".44" stopColor="#262e37"/><stop offset="1" stopColor="#111a24"/>
      </linearGradient>
      <radialGradient id={fadeId} cx="54%" cy="50%" r="57%">
        <stop offset=".59" stopColor="white"/><stop offset=".82" stopColor="white" stopOpacity=".55"/>
        <stop offset="1" stopColor="white" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={`${fadeId}-edge`} x2="0" y2="1">
        <stop stopColor="white" stopOpacity="0"/><stop offset=".11" stopColor="white"/>
        <stop offset=".85" stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/>
      </linearGradient>
      <mask id={`${fadeId}-edge-mask`} x="-220" y="0" width="1580" height="530" maskUnits="userSpaceOnUse">
        <rect x="-220" width="1580" height="530" fill={`url(#${fadeId}-edge)`}/>
      </mask>
      <mask id={`${fadeId}-bowl`} x="-220" y="0" width="1580" height="530" maskUnits="userSpaceOnUse">
        <rect x="-220" width="1580" height="530" fill={`url(#${fadeId})`}/>
      </mask>
    </defs>
    <g mask={`url(#${fadeId}-bowl)`}><g mask={`url(#${fadeId}-edge-mask)`}>
      {venue.name && <StadiumBackdrop venue={venue}/>}
      {sides.map(side => <g key={side}>
        {Array.from({ length: venue.decks[side] }, (_, index) => {
          const tier = venue.decks[side] - index - 1;
          return <Deck key={tier} venue={venue} side={side} tier={tier} material={`url(#${materialId})`}/>;
        })}
      </g>)}
      {venue.feature === 'ship' && <BuccaneerCove/>}
      {venue.feature === 'lighthouse' && <Lighthouse/>}
      {venue.feature === 'pools' && <g className="hp-water"><polygon points={pool(642, 104)}/><polygon points={pool(642, 173)}/></g>}
    </g></g>
  </g>;
});

export function SuperdomeArtwork({ready, onLoad}: {ready: boolean; onLoad: () => void}) {
  const id = useId();
  // The Blender viewport includes 180 units of overscan on both sides of the playbook.
  return <g className="hp-superdome-artwork" visibility={ready ? 'visible' : 'hidden'}>
    <defs>
      <linearGradient id={`${id}-vertical`} x2="0" y2="1">
        <stop offset="0" stopColor="white" stopOpacity=".07"/>
        <stop offset=".13" stopColor="white"/>
        <stop offset=".79" stopColor="white"/>
        <stop offset=".96" stopColor="white" stopOpacity="0"/>
      </linearGradient>
      <linearGradient id={`${id}-horizontal`}>
        <stop offset="0" stopColor="white" stopOpacity="0"/>
        <stop offset=".13" stopColor="white"/>
        <stop offset=".89" stopColor="white"/>
        <stop offset="1" stopColor="white" stopOpacity="0"/>
      </linearGradient>
      <mask id={`${id}-vertical-mask`} maskUnits="userSpaceOnUse" x="-180" y="0" width="1500" height="530">
        <rect x="-180" width="1500" height="530" fill={`url(#${id}-vertical)`}/>
      </mask>
      <mask id={`${id}-horizontal-mask`} maskUnits="userSpaceOnUse" x="-180" y="0" width="1500" height="530">
        <rect x="-180" width="1500" height="530" fill={`url(#${id}-horizontal)`}/>
      </mask>
    </defs>
    <g mask={`url(#${id}-horizontal-mask)`}>
      <image href={superdome} x="-180" width="1500" height="530" preserveAspectRatio="none"
        mask={`url(#${id}-vertical-mask)`} onLoad={onLoad}/>
    </g>
  </g>;
}

export function Goalposts() {
  return <g className="hp-goalposts">
    {[28, 612].map(line => {
      const anchor = project(line, 200);
      const left = project(line, 180, 24);
      const right = project(line, 220, 24);
      return <g key={line}>
        <path className="hp-post-pad" d={`M${point(anchor)}v-7`}/>
        <path d={`M${point(anchor)}v-7L${point(project(line, 200, 24))}M${point(left)}L${point(right)}M${point(left)}v-25M${point(right)}v-25`}/>
      </g>;
    })}
  </g>;
}
