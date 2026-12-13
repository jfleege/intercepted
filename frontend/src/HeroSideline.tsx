import { memo } from 'react';
import { pitch, point, polygon, project } from './heroPerspective';
import { TEAM_COLORS } from './teams';

type Props = {
  atlas: string;
  homeUniform: string;
  awayUniform: string;
  homeTeam?: string;
  awayTeam?: string;
  hasArtwork: boolean;
};

type Mark = readonly [x: number, offset: number];
const reserveStations: readonly Mark[] = [[184, 0], [200, 0], [224, -2], [250, 1], [369, 0], [413, 1], [453, -1]];
const staffStations: readonly Mark[] = [[162, -2], [274, 0], [322, -2], [389, -1], [466, -2]];
const seatedStations = [211, 238, 396, 438];
const photographers = [
  { x: 16, y: 99, facing: 1 }, { x: 20, y: 306, facing: 1 },
  { x: 624, y: 76, facing: -1 }, { x: 620, y: 279, facing: -1 },
] as const;

// Anchor feet and equipment to the same field projection as the playing surface.
function personTransform(x: number, y: number, scale: number, facing = 1) {
  const [sx, sy] = project(x, y);
  const pxPerUnit = project(x + 1, y)[0] - sx;
  return `translate(${point([sx, sy])}) scale(${pxPerUnit * scale * facing} ${pxPerUnit * scale})`;
}

function Reserve({ x, y, atlas, uniform, heading }: {
  x: number; y: number; atlas: string; uniform: string; heading: number;
}) {
  return <g transform={personTransform(x, y, .74)} data-sideline-role="reserve">
    <ellipse rx="3.3" ry="1.15" fill="#03090e" opacity=".55"/>
    <g filter={`url(#${uniform})`}>
      <svg x="-9" y="-14.4" width="18" height="18" viewBox={`${heading * 80} 480 80 80`}>
        <use href={`#${atlas}`}/>
      </svg>
    </g>
  </g>;
}

function Seated({ x, y, color, facing }: { x: number; y: number; color: string; facing: number }) {
  return <g transform={personTransform(x, y, .8, facing)} data-sideline-role="seated-reserve">
    <ellipse rx="2.8" ry="1" fill="#040b10" opacity=".55"/>
    <path d="M-1.7-7Q-.2-7.9 1.7-6.8L2.15-4.2.2-2.8l-2.1-.9Z" fill={color}/>
    <path d="M-.9-3.9 2.3-3 2.6-.65M.15-2.7 3.3-2.5 3.65-.45" stroke="#b9c5cc" strokeWidth="1" strokeLinecap="round"/>
    <path d="M2.38-.62h.78m.36.17h.74" stroke="#26333c" strokeWidth=".9" strokeLinecap="round"/>
    <ellipse cx=".42" cy="-8.25" rx="1.66" ry="1.43" fill="#b5c2c8"/>
    <path d="M1.63-8.28h.95" stroke="#777f86" strokeWidth=".52"/>
  </g>;
}

function Coach({ x, y, color, facing, clipboard }: {
  x: number; y: number; color: string; facing: number; clipboard: boolean;
}) {
  return <g transform={personTransform(x, y, .8, facing)} data-sideline-role="coach">
    <ellipse rx="3" ry=".95" fill="#03090e" opacity=".55"/>
    <path d="m-1.04-4.7-.3 4.25m2.62-4.25.38 4.25" stroke="#17222b" strokeWidth="1.45" strokeLinecap="round"/>
    <path d="m-1.7-.4h1.04m1.92 0h1.18" stroke="#8b9ba4" strokeWidth=".58" strokeLinecap="round"/>
    <path d="m-2.15-8.8 1.12-1.1h2.18L2.3-8.6l-.65 4.3h-3.28Z" fill="#2b3b48"/>
    <path d="M-1.68-8.74H1.7" stroke={color} strokeWidth="1.14" strokeLinecap="round"/>
    <path d="M-2.1-8.5-2.5-5.5m4.5-3-.28 1.74 1.18.4" stroke="#41515c" strokeWidth=".92" strokeLinecap="round"/>
    <ellipse cx=".14" cy="-11.08" rx="1.24" ry="1.41" fill="#b09986"/>
    <path d="M-1.06-11.55Q-.31-13 1.31-11.77l.85.4H-.9Z" fill="#607585"/>
    {clipboard && <path d="m2.35-8.24 2.33.76-.72 1.77-2.24-.69Z" fill="#bcc9c9" stroke="#22303b" strokeWidth=".4"/>}
  </g>;
}

function Photographer({ x, y, facing }: { x: number; y: number; facing: number }) {
  return <g transform={personTransform(x, y, .84, facing)} data-sideline-role="photographer">
    <ellipse rx="4.2" ry="1.2" fill="#03090e" opacity=".58"/>
    <path d="m-.94-4.85-2.65 3.2.9.99H.26m.32-3.84 2.3 2.27 1.8.15" stroke="#26343e" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="m-1.48-7.28 1.52-2 2.12.64-.67 3.53-3.09 1Z" fill="#9a8667" stroke="#17252d" strokeWidth=".5"/>
    <path d="m.49-7.47 1.31 1.11 2.1-1.46m-2.37-.34 2.24.25" stroke="#556774" strokeWidth="1.02" strokeLinecap="round"/>
    <ellipse cx="1.55" cy="-10.13" rx="1.28" ry="1.39" fill="#667989"/>
    <path d="m3.17-9.01 2.4.03v1.61H3.16Z" fill="#141e27" stroke="#70818c" strokeWidth=".46"/>
    <path d="M5.5-8.76l1.6-.35v1.62l-1.6-.18Z" fill="#293945" stroke="#778992" strokeWidth=".47"/>
  </g>;
}

function Bench({ x, y }: { x: number; y: number }) {
  const front = 2.1;
  return <g>
    <polygon points={pitch(x - 46, y - front, x + 46, y + front)} fill="#0c1821" opacity=".45"/>
    <path d={[-33, -13, 13, 33].map(dx =>
      `M${point(project(x + dx, y, .3))}L${point(project(x + dx, y, 2))}`).join('')}
      stroke="#4e6070" strokeWidth=".75"/>
    <polygon points={polygon([project(x - 46, y - 1.1, 2), project(x + 46, y - 1.1, 2),
      project(x + 46, y + 1.1, 2), project(x - 46, y + 1.1, 2)])} fill="#526574"/>
  </g>;
}

function TeamArea({ near, atlas, uniform, color, hasArtwork }: {
  near: boolean; atlas: string; uniform: string; color: string; hasArtwork: boolean;
}) {
  // Near-side sprites rise toward the field in this projection. Keep their feet
  // farther from the boundary so their bodies stay visible from this camera.
  const bench = near ? 403 : 13;
  const inward = near ? -1 : 1;
  const area = (offset: number) => bench + offset * inward;
  const heading = near ? 2 : 6;
  return <g opacity={near ? .93 : .82} data-bench={near ? 'home' : 'away'}>
    {!hasArtwork && [224, 416].map(x => <Bench key={x} x={x} y={bench}/>)}
    {seatedStations.map((x, index) =>
      <Seated key={x} x={x} y={area(1)} color={color} facing={(index % 2 ? 1 : -1) * inward}/>)}
    {reserveStations.map(([x, offset], index) =>
      <Reserve key={x} x={x} y={area(5 + offset)} uniform={uniform} atlas={atlas}
        heading={index % 3 ? heading : (heading + inward + 8) % 8}/>)}
    {staffStations.map(([x, offset], index) =>
      <Coach key={x} x={x} y={area(5 + offset)} color={color} facing={index < 3 ? 1 : -1} clipboard={index % 2 === 0}/>)}
  </g>;
}

// Decorative, static apron details. Stand-ins remain clear of the playable rectangle.
export const HeroSideline = memo(function HeroSideline({ atlas, homeUniform, awayUniform, homeTeam, awayTeam, hasArtwork }: Props) {
  return <g className="hp-sideline" aria-hidden="true" pointerEvents="none">
    <TeamArea near={false} atlas={atlas} uniform={awayUniform} hasArtwork={hasArtwork}
      color={TEAM_COLORS[awayTeam ?? ''] ?? '#7c92a6'}/>
    <TeamArea near atlas={atlas} uniform={homeUniform} hasArtwork={hasArtwork}
      color={TEAM_COLORS[homeTeam ?? ''] ?? '#7897ad'}/>
    <g opacity=".88">{photographers.map(({ x, y, facing }) =>
      <Photographer key={`${x}:${y}`} x={x} y={y} facing={facing}/>)}</g>
  </g>;
});
