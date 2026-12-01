import { useId } from 'react';
import type { Venue } from './heroVenues';

// Play paths and field markings share this plane. The posts extend vertically off it.
export const fieldPlane = 'matrix(1 -.075 .23 .54 -48 34)';

const roofLines: Record<Venue['roof'], string> = {
  open: '',
  canopy: 'M-22 22 Q8 -44 49 -52 L570 -81 Q612 -80 644 -17 M-4 18 Q20 -31 59 -38 L563 -67 Q600 -67 628 -20',
  arches: 'M-20 13 Q253 -142 641 -26 M-9 20 Q265 -123 630 -20 M54 234 Q334 316 700 176',
  gable: 'M-28 18 L240 -92 L619 -55 L652 -12 M-15 20 L241 -78 L609 -42 L635 -12 M241 -92 L241 -43',
  dome: 'M-25 20 Q46 -98 262 -101 Q556 -119 646 -18 M-9 17 Q73 -82 265 -85 Q539 -103 627 -18',
  glass: 'M-27 16 Q169 -94 404 -98 Q560 -100 653 -22 M-12 20 Q169 -74 408 -81 Q549 -84 635 -22 M91 -39 L203 -74 M488 -88 L570 -57',
  panels: 'M-29 19 L46 -64 L580 -94 L651 -22 M-16 20 L53 -51 L572 -80 L634 -21 M78 -66 L90 -36 M207 -73 L219 -44 M458 -87 L470 -59',
  iris: 'M-20 17 L56 -58 L181 -94 L362 -108 L544 -98 L649 -19 M-4 20 L69 -44 L190 -79 L361 -92 L532 -83 L629 -20 M181 -94 L217 -51 M362 -108 L349 -62 M544 -98 L484 -58',
};

const landmarks: Record<Venue['feature'], string> = {
  'end-boards': 'M-25 63 l64 -8 v-26 l-64 8z M598 18 l65 -8 v-26 l-65 8z M4 60 v17 M630 14 v17',
  'center-board': 'M167 -46 L449 -68 L457 -36 L175 -14 Z M232 -51 L232 -76 M392 -63 L392 -88 M175 -22 L457 -44',
  halo: 'M108 -1 Q72 -19 128 -34 Q282 -69 504 -59 Q569 -54 548 -32 Q509 -8 364 4 Q195 16 108 -1Z M108 5 Q200 24 367 11 Q514 -1 548 -26',
  ship: 'M568 20 L658 13 L645 33 L588 40Z M610 17 v-42 l21 9 l-21 7 M582 19 v-24 l14 5 l-14 5',
  pools: 'M554 3 l32 -3 l13 12 l-32 3z M595 -1 l32 -3 l13 12 l-32 3z M554 -5 l74 -6',
  tower: 'M533 16 L533 -48 L593 -53 L593 11Z M543 -49 v64 M563 -50 v64 M583 -52 v64 M533 -26 l60 -5 M533 -7 l60 -5',
  'end-deck': 'M562 22 L562 -9 L665 -18 L665 13 M562 1 l103 -9 M562 12 l103 -9',
  colonnade: 'M37 12 L37 -37 L552 -75 L552 -25 M37 -31 L552 -69 M37 -23 L552 -61 M80 -26 v37 M148 -31 v37 M216 -36 v37 M284 -41 v37 M352 -46 v37 M420 -51 v37 M488 -56 v37',
  windows: 'M557 17 L557 -52 L652 -59 L652 10Z M557 -29 l95 -7 M557 -6 l95 -7 M581 -54 v69 M605 -56 v69 M629 -57 v69',
};

export function StadiumBowl({ venue }: { venue: Venue }) {
  const fadeId = useId();
  const seatsPerTier = 6;
  return <>
    <defs>
      <radialGradient id={fadeId} gradientUnits="userSpaceOnUse" cx="308" cy="99" r="515" gradientTransform="translate(0 41) scale(1 .59)">
        <stop offset=".49" stopColor="white"/>
        <stop offset=".78" stopColor="white" stopOpacity=".51"/>
        <stop offset="1" stopColor="white" stopOpacity="0"/>
      </radialGradient>
      <mask id={`${fadeId}-bowl`} maskUnits="userSpaceOnUse" x="-140" y="-135" width="920" height="460" style={{maskType:'alpha'}}>
        <rect x="-140" y="-135" width="920" height="460" fill={`url(#${fadeId})`}/>
      </mask>
    </defs>
    <g className="hp-stadium" mask={`url(#${fadeId}-bowl)`}>
      <g transform={fieldPlane}>
        {Array.from({ length: venue.tiers }, (_, tier) => {
          const first = 17 + tier * 25;
          return <g key={tier}>
            {Array.from({ length: seatsPerTier }, (_, row) => {
              const offset = first + row * 3.2;
              return <rect key={row} className={row === 0 ? 'hp-tier-edge' : 'hp-seat-row'}
                x={28 - offset} y={25 - offset} width={584 + offset * 2} height={350 + offset * 2}
                rx={venue.corner + tier * 8}/>;
            })}
            {Array.from({ length: 13 }, (_, aisle) => {
              const x = 82 + aisle * 40;
              return <path key={x} className="hp-aisle" d={`M${x} ${25-first}v-16 M${x} ${375+first}v16`}/>;
            })}
          </g>;
        })}
      </g>
      {roofLines[venue.roof] && <path className="hp-roof" d={roofLines[venue.roof]}/>}
      <path className="hp-landmark" d={landmarks[venue.feature]}/>
    </g>
  </>;
}

export function Goalposts() {
  return <g className="hp-goalposts">
    {[28, 612].map(line => {
      const x = line - 2;
      const y = 142 - .075 * line;
      return <g key={line} transform={`translate(${x} ${y})`}>
        <path className="hp-post-pad" d="M0 0v-9"/>
        <path d="M0 -8v-22q0 -5 4 -10 M-11 -52L19 -28 M-11 -52v-26 M19 -28v-26"/>
      </g>;
    })}
  </g>;
}
