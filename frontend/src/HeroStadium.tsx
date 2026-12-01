import { memo, useId } from 'react';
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

const sides: Side[] = [0, 1, 3, 2];
const riseBySide = [1.13, .7, .21, .63];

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
  const rails: string[] = [];
  const risers: string[] = [];
  const steps: string[] = [];
  const panels: string[] = [];
  const windows: string[] = [];

  for (let section = 0; section < sections; section += 1) {
    if (venue.feature === 'ship' && side === 1 && section >= 2 && section <= 6) continue;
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
      steps.push(`M${point(back(left, distance))}L${point(back(left + aisle, distance))}`);
      const span = (right - left - aisle * 2) / seatsPerSection;
      for (let seat = 0; seat < seatsPerSection; seat += 1) {
        const start = left + aisle + seat * span;
        const color = (seat * 13 + row * 7 + section * 11 + tier * 17) % 11;
        seats[color < 6 ? 0 : color < 9 ? 1 : 2] += `M${point(back(start, distance))}L${point(back(start + .68 * span, distance))}`;
      }
    }
  }
  return <g className="hp-deck">
    {risers.map((shape, index) => <polygon key={index} points={shape} className="hp-deck-face"/>)}
    {panels.map((shape, index) => <polygon key={index} points={shape} fill={material} className="hp-deck-tread"/>)}
    <path d={seats[0]} stroke={venue.seats} className="hp-seat-shadow"/>
    <path d={seats[1]} stroke={venue.seats} className="hp-seat-color"/>
    <path d={seats[2]} stroke={venue.seats} className="hp-seat-light"/>
    <path d={steps.join('')} className="hp-aisle-steps"/>
    <path d={rails.join('')} className="hp-bowl-rail"/>
    <path d={windows.join('')} className="hp-suite-windows"/>
  </g>;
}

function Scoreboard({ edge, logo }: { edge: number; logo?: string | null }) {
  return <g className="hp-video-board" transform={`translate(${edge} 95)`}>
    <path d="M-28 5v27M27 5v27"/>
    <rect x="-41" y="-36" width="82" height="43" rx="2"/>
    {logo && <image href={logo} x="-21" y="-28" width="42" height="29"/>}
  </g>;
}

export const StadiumBowl = memo(function StadiumBowl({ venue, logo }: { venue: Venue; logo: string | null }) {
  const materialId = useId();
  const lamps = [341, 474, 742, 886];
  return <g className="hp-stadium" data-venue={venue.name}>
    <defs>
      <linearGradient id={materialId} x2="0" y1="0" y2="1">
        <stop stopColor="#344957"/><stop offset=".52" stopColor="#202f3a"/><stop offset="1" stopColor="#111d28"/>
      </linearGradient>
      <radialGradient id={`${materialId}-light`}>
        <stop stopColor="#b1ddff" stopOpacity=".5"/><stop offset="1" stopColor="#9ccefb" stopOpacity="0"/>
      </radialGradient>
    </defs>
    {sides.map(side => <g key={side}>
      {Array.from({ length: venue.decks[side] }, (_, index) => {
        const tier = venue.decks[side] - index - 1;
        return <Deck key={tier} venue={venue} side={side} tier={tier} material={`url(#${materialId})`}/>;
      })}
    </g>)}
    <g className="hp-floodlights">
      {lamps.map(x => <g key={x} transform="translate(0 -13)">
        <circle cx={x} cy="43" r="49" fill={`url(#${materialId}-light)`}/>
        <path d={`M${x} 45v46`}/>
        {Array.from({ length: 21 }, (_, i) => <rect key={i} x={x - 19 + (i % 7) * 6} y={32 + Math.floor(i / 7) * 5} width="4" height="3" rx=".6"/>)}
      </g>)}
    </g>
    <g className="hp-venue-feature" data-feature={venue.feature}>
      {venue.feature === 'end-boards' && <><Scoreboard edge={265} logo={logo}/><Scoreboard edge={876} logo={logo}/></>}
      {venue.feature === 'ship' && <>
        <Scoreboard edge={246} logo={logo}/>
        <g transform="translate(1035 201)">
          <path className="hp-ship-hull" d="M-48 31Q-39 59-20 61L44 54Q63 44 73 24L44 33L27 30L15 39Z"/>
          <path d="M-43 41Q0 59 55 44M-37 50Q2 64 46 52M-13 35v-63M22 38v-83M47 34V-8M-13-28L22-45L47-8M-13-19L-45 33M22-39L66 26"/>
          <path className="hp-ship-sail" d="M-12-22l29-9q4 20-6 34l-28 5q8-16 5-30M23-31l26 7q2 14-7 28l-25-5q10-14 6-30"/>
        </g>
      </>}
      {venue.feature === 'pools' && <path className="hp-water" d="M888 91h45l18 17h-45z M929 115h45l18 17h-45z"/>}
      {venue.feature === 'end-deck' && <path d="M870 112V69L987 90V127M870 80L987 101M870 91l117 21M870 102l117 21"/>}
      {venue.feature === 'colonnade' && <g><path d="M366 66H783M366 73H783M366 98H783"/>{Array.from({length:16},(_,i)=><path key={i} d={`M${375+i*26} 73v25`}/>)}</g>}
      {venue.feature === 'tower' && <path d="M902 121V66L931 54L960 72V135M902 81L960 88M902 93L960 100M928 61V128M943 65V132"/>}
      {venue.feature === 'windows' && <path d="M855 105V72L968 89V132Z M855 83l113 17M855 94l113 20M881 76v36M906 80v37M933 84v40"/>}
      {venue.feature === 'center-board' && <g className="hp-video-board"><path d="M468 41H681V81H468Z M468 73H681M479 41V25M668 41V25"/>{logo&&<image href={logo} x="553" y="45" width="42" height="25"/>}</g>}
      {venue.feature === 'halo' && <path className="hp-video-board" d="M395 66Q365 45 489 37Q661 24 748 45Q781 58 702 72Q530 90 419 73Z"/>}
    </g>
  </g>;
});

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
