import { usePageActive } from "./pageActivity";
import { fetchSnapshot } from "./snapshotCache";
import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Game } from './forecastTypes';
import { MODEL_LABELS, probability } from './predictionModels';
import type { Model } from './predictionModels';
import { heroVenue } from './heroVenues';
import { BuccaneerCove, Goalposts, StadiumBowl, StadiumArtwork } from './HeroStadium';
import { pitch, point, project, projectRoute, surfaceTransform } from './heroPerspective';
import { TEAM_COLORS, TEAM_NAMES } from './teams';
import turfTexture from './assets/stadium-turf.webp';
import superdome from './assets/caesars-superdome.webp';
import { stadiumRenderFor } from './stadiumRenderFor';

const PERIOD = 10000;
const QB = 5;
const CENTER = 8;
const jersey = 'M-3.5-6.8-8-4.5-7.2-.5-4.8-1-4.8 6.5H4.8V-1L7.2-.5 8-4.5 3.5-6.8Q0-4.4-3.5-6.8Z';
const flashes = [
  {at: 1150, x: 357, y: 115},
  {at: 3530, x: 784, y: 136},
  {at: 6600, x: 558, y: 75},
  {at: 8850, x: 917, y: 123},
];
const roles = ['WR', 'WR', 'TE', 'WR', 'RB', 'QB', 'LT', 'LG', 'C', 'RG', 'RT'];
const plays = [
  { name: 'Shotgun spread', kind: 'pass', target: 0, numbers: [11, 18, 87, 14, 26, 9, 72, 66, 63, 70, 75], paths: [
    'M250 55 L340 55 Q365 55 385 80 L500 135', 'M235 110 L320 110 Q340 110 350 90 L385 40',
    'M250 280 L320 280 Q340 280 360 250 L440 190', 'M250 340 L390 340 L510 290',
    'M175 240 Q180 300 250 310 L350 310', 'M200 200 L175 200',
    'M250 160 L270 153', 'M250 180 L270 177', 'M250 200 L270 200', 'M250 220 L270 223', 'M250 240 L270 247',
  ]},
  { name: 'Trips right', kind: 'pass', target: 2, numbers: [13, 10, 85, 17, 22, 12, 71, 68, 60, 74, 79], paths: [
    'M250 60 L410 60 Q430 60 450 90 L490 140', 'M240 285 L330 285 L420 200',
    'M235 320 L360 320 Q380 320 395 295 L480 180', 'M215 345 L280 345 L340 355',
    'M175 165 Q190 100 260 105 L345 105', 'M200 200 L170 210',
    'M250 160 L270 153', 'M250 180 L270 177', 'M250 200 L270 200', 'M250 220 L270 223', 'M250 240 L270 247',
  ]},
  { name: 'Inside zone', kind: 'run', target: 4, numbers: [19, 16, 88, 15, 28, 7, 73, 65, 62, 76, 78], paths: [
    'M250 65 L355 65 L355 155', 'M250 340 L420 340 L500 300',
    'M250 275 L315 275 Q340 275 360 250 L475 140', 'M170 240 Q195 290 255 295 L340 295',
    'M165 172 Q190 175 218 193 Q230 198 246 190 Q289 173 335 176', 'M220 200 L185 200',
    'M250 160 L270 153', 'M250 180 L270 177', 'M250 200 L270 200', 'M250 220 L270 223', 'M250 240 L270 247',
  ]},
];
type TrendPlayer = { player_id: string; name: string; stat_label: string; recent_average: number; season_average: number; trend_pct: number | null; games_sampled: number };
type PlayerExport = { season: number; week: number; games: Record<string, { away_players: TrendPlayer[]; home_players: TrendPlayer[] }> };
const ease = (n: number) => n * n * (3 - 2 * n);
const fraction = (value: number, start: number, end: number) => Math.max(0, Math.min(1, (value - start) / (end - start)));
const routeProgress = (phase: number) => ease(fraction(phase, .24, .75));

function trackBall(paths: (SVGPathElement | null)[], phase: number, target: number, isPass: boolean) {
  const center = paths[CENTER]?.getPointAtLength(0);
  const qb = paths[QB];
  const receiver = paths[target];
  if (!center || !qb || !receiver) return;
  const start = .17;
  const snapped = .24;
  const release = isPass ? .46 : .30;
  const arrival = isPass ? .62 : .36;
  const position = (path: SVGPathElement, time: number) =>
    path.getPointAtLength(routeProgress(time) * path.getTotalLength());
  if (phase < start) return {x: center.x + 7, y: center.y - 3, angle: 0};
  if (phase < snapped) {
    const back = position(qb, snapped);
    const t = fraction(phase, start, snapped);
    return {x: center.x + (back.x - center.x) * t + 7, y: center.y + (back.y - center.y) * t - 3 - t, angle: 0};
  }
  if (phase < release || phase >= arrival) {
    const carrier = position(phase < release ? qb : receiver, phase);
    return {x: carrier.x + 7, y: carrier.y - 4, angle: 0};
  }
  const from = position(qb, release);
  const to = position(receiver, arrival);
  const t = fraction(phase, release, arrival);
  const arc = isPass ? 20 * Math.sin(Math.PI * t) : 0;
  const angle = Math.atan2(to.y - from.y - (isPass ? 20 * Math.PI * Math.cos(Math.PI * t) : 0), to.x - from.x);
  return {x: from.x + (to.x - from.x) * t + 7, y: from.y + (to.y - from.y) * t - 4 - arc,
    angle: angle * 180 / Math.PI};
}

// Decorative eleven-on-eleven motion; these paths do not represent model outputs.
const defensivePlays = [
  ['M285 150 Q245 110 175 180','M280 182 L262 177','M280 218 L262 223','M285 250 Q245 290 175 220','M340 135 L415 110','M345 200 L410 200','M340 265 L420 290','M295 55 L420 95','M295 340 L440 310','M450 115 L505 70','M450 285 L505 325'],
  ['M285 150 Q240 125 170 190','M280 182 L262 177','M280 218 L262 223','M285 250 Q230 270 170 230','M340 130 L415 100','M345 220 L420 210','M340 280 L430 310','M295 60 L460 100','M295 330 L430 275','M460 120 L520 160','M460 280 L520 235'],
  ['M285 150 Q240 120 185 180','M280 182 L262 177','M280 218 L262 223','M285 250 Q240 280 185 220','M340 140 L415 120','M345 200 L410 215','M340 260 L420 280','M295 65 L395 130','M295 340 L450 320','M450 115 L510 155','M450 285 L510 250'],
];

export default function HeroPlaybook({ games, model, archived, season, week }: {
  games: Game[]; model: Model; archived: boolean; season?: number; week?: number;
}) {
  const pageActive = usePageActive();
  const root = useRef<HTMLDivElement>(null);
  const routes = useRef<(SVGPathElement | null)[][]>([]);
  const markers = useRef<(SVGGElement | null)[]>([]);
  const defenseRoutes = useRef<(SVGPathElement | null)[][]>([]);
  const defenders = useRef<(SVGGElement | null)[]>([]);
  const ball = useRef<SVGGElement>(null);
  const standFlash = useRef<SVGGElement>(null);
  const elapsed = useRef(0);
  const [cycle, setCycle] = useState(0);
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [visible, setVisible] = useState(true);
  const [hidden, setHidden] = useState(() => document.hidden);
  const [loadedArtwork, setLoadedArtwork] = useState<string>();
  const [players, setPlayers] = useState<PlayerExport | null>(null);
  const playIndex = cycle % plays.length;
  const play = plays[playIndex];

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setReduced(query.matches);
    const visibility = () => setHidden(document.hidden);
    query.addEventListener('change', motion);
    document.addEventListener('visibilitychange', visibility);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    if (root.current) observer.observe(root.current);
    return () => { query.removeEventListener('change', motion); document.removeEventListener('visibilitychange', visibility); observer.disconnect(); };
  }, []);

  useEffect(() => {
    if (archived) return;
    const controller = new AbortController();
    fetchSnapshot(`${import.meta.env.BASE_URL}players_watch.json`, { signal: controller.signal })
      .then(r => { if (!r.ok) throw Error('Unavailable'); return r.json(); })
      .then((data: PlayerExport) => { if (!controller.signal.aborted) setPlayers(data); })
      .catch(() => { /* Matchup forecasts and the decorative playbook remain available. */ });
    return () => controller.abort();
  }, [archived]);

  useEffect(() => {
    let frame = 0, previous: number | undefined;
    const groups = [[routes.current, markers.current], [defenseRoutes.current, defenders.current]] as const;
    const draw = () => {
      const time = elapsed.current % PERIOD;
      const phase = time / PERIOD;
      const progress = routeProgress(phase);
      const setup = ease(fraction(phase, 0, .16));
      const stopFlashes = reduced || hidden || !visible || !pageActive;
      const flashIndex = stopFlashes ? -1 : flashes.findIndex(({at}) => time >= at && time < at + 115);
      if (standFlash.current) {
        if (flashIndex < 0) {
          standFlash.current.style.opacity = '0';
        } else {
          const {x, y} = flashes[(flashIndex + cycle) % flashes.length];
          standFlash.current.setAttribute('transform', `translate(${x} ${y})`);
          standFlash.current.style.opacity = String(.8 * (1 - fraction(time, flashes[flashIndex].at, flashes[flashIndex].at + 115)));
        }
      }
      const flight = trackBall(routes.current[playIndex] ?? [], reduced ? 0 : phase, play.target, play.kind === 'pass');
      if (ball.current && flight) {
        ball.current.setAttribute('transform', `translate(${flight.x} ${flight.y}) rotate(${flight.angle})`);
        ball.current.style.opacity = !reduced && cycle > 0 && phase < .16 ? '0' : '1';
      }
      groups.forEach(([paths, pieces]) => paths[playIndex]?.forEach((path, i) => {
        if (!path) return;
        const length = path.getTotalLength();
        path.style.strokeDasharray = `${length}`;
        path.style.strokeDashoffset = `${reduced ? 0 : length * (1 - progress)}`;
        path.style.opacity = `${reduced ? 1 : phase < .16 ? 0 : 1}`;
        const start = path.getPointAtLength(0);
        const prior = paths[(playIndex + plays.length - 1) % plays.length][i];
        const end = prior?.getPointAtLength(prior.getTotalLength()) ?? start;
        const point = reduced ? start : phase < .16 && cycle > 0
          ? { x: end.x + (start.x - end.x) * setup, y: end.y + (start.y - end.y) * setup }
          : path.getPointAtLength(progress * length);
        pieces[i]?.setAttribute('transform', `translate(${point.x} ${point.y})`);
      }));
    };
    if (!pageActive) return;
    draw();
    if (reduced || hidden || !visible) return;
    const tick = (now: number) => {
      if (previous !== undefined) elapsed.current += Math.min(now - previous, 80);
      previous = now;
      const next = Math.floor(elapsed.current / PERIOD);
      if (next !== cycle) { setCycle(next); return; }
      draw();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [cycle, playIndex, play.target, play.kind, reduced, hidden, visible, pageActive]);

  const game = games.length ? games[cycle % games.length] : null;
  const home = game ? probability(game, model) : null;
  const turfId = useId();
  const { venue, homeLogo } = heroVenue(game);
  const render = stadiumRenderFor(venue.name, game?.season, homeLogo);
  const isSuperdome = homeLogo === 'NO' && venue.name === 'Caesars Superdome';
  const artwork = isSuperdome ? superdome : render && `${import.meta.env.BASE_URL}stadiums/${render.slug}.webp`;
  useEffect(() => {
    if (!artwork) return;
    let active = true;
    const image = new Image();
    image.src = artwork;
    image.decode().then(() => {
      if (active) setLoadedArtwork(artwork);
    }).catch(() => {}); // Leave the vector stadium visible if the artwork cannot be loaded.
    return () => { active = false; };
  }, [artwork]);
  const showArtwork = !!artwork && artwork === loadedArtwork;
  const showPaintedField = !isSuperdome || !showArtwork;
  const logo = homeLogo ? `${import.meta.env.BASE_URL}logos/${homeLogo}.png` : null;
  const endZoneColor = homeLogo ? TEAM_COLORS[homeLogo] : undefined;
  const endZoneName = homeLogo ? TEAM_NAMES[homeLogo]?.toUpperCase() : undefined;
  const weeklyPlayers = !archived && players && players.season === season && players?.week === week && game ? players.games[game.game_id] : null;
  const trending = weeklyPlayers ? [...weeklyPlayers.away_players, ...weeklyPlayers.home_players]
    .filter(p => p.trend_pct !== null && Number.isFinite(p.trend_pct) && Number.isFinite(p.recent_average) && Number.isFinite(p.season_average))
    .sort((a, b) => (b.trend_pct ?? 0) - (a.trend_pct ?? 0))[0] : null;
  const maxYards = trending ? Math.max(1, trending.recent_average, trending.season_average) : 1;

  return <div ref={root} className="hero-playbook" aria-label="Weekly playbook preview" data-formation={playIndex} data-paused={reduced || hidden || !visible || !pageActive}>
    <div className="hp-field-space" aria-hidden="true">
      <svg className="hp-field" viewBox="0 0 1140 530" preserveAspectRatio="xMaxYMid meet" fill="none">
        <defs>
          <radialGradient id={turfId} cx=".53" cy=".3" r=".75">
            <stop stopColor="#46613d"/><stop offset=".6" stopColor="#273f32"/><stop offset="1" stopColor="#12262a"/>
          </radialGradient>
          <pattern id={`${turfId}-grass`} patternUnits="userSpaceOnUse" width="168" height="118">
            <image href={turfTexture} width="168" height="118" preserveAspectRatio="none"/>
          </pattern>
          <linearGradient id={`${turfId}-shade`} x2="0" y1="0" y2="1">
            <stop stopColor="#071a27" stopOpacity=".67"/><stop offset=".42" stopColor="#0d2531" stopOpacity=".32"/>
            <stop offset="1" stopColor="#0b1925" stopOpacity=".49"/>
          </linearGradient>
        </defs>
        {showArtwork && <StadiumArtwork href={artwork}/>}
        {!showArtwork && <StadiumBowl venue={venue}/>}
        {showArtwork && venue.feature === 'ship' && <BuccaneerCove/>}
        <g className={`hp-stand-flash${showArtwork ? ' is-on-artwork' : ''}`} ref={standFlash}>
          <circle r="4.4"/><circle r="1.25"/>
        </g>
        <g className="hp-playing-surface">
          {showPaintedField && <g className={`hp-vector-field${render?.surface === 'turf' ? ' hp-synthetic-turf' : ''}`}>
            <polygon className="hp-field-wall" points={pitch(23, 19, 617, 381)}/>
            <polygon className="hp-boundary" points={pitch(28, 25, 612, 375)} fill={`url(#${turfId})`}/>
            <polygon points={pitch(28, 25, 612, 375)} fill={`url(#${turfId}-grass)`} opacity=".68"/>
            <polygon points={pitch(28, 25, 612, 375)} fill={`url(#${turfId}-shade)`}/>
            {Array.from({length: 10}, (_, i) => <polygon key={i} className={i % 2 ? 'hp-turf-bright' : 'hp-turf-dark'}
              points={pitch(77 + i * 48.6, 25, 77 + (i + 1) * 48.6, 375)}/>)}
            {[[28, 77], [563, 612]].map(([left, right], index) => {
              const x = (left + right) / 2;
              const direction = index === 0 ? -90 : 90;
              const y = 200;
              return <g key={left} className="hp-end-zone">
                <polygon className="hp-end-zones" points={pitch(left, 25, right, 375)} fill={endZoneColor ?? '#102431'}/>
                {endZoneName && <g transform={`${surfaceTransform(x, y)} rotate(${direction})`}>
                  <text className="hp-end-zone-name" textAnchor="middle" dominantBaseline="central"
                    textLength={Math.min(181, endZoneName.length * 24)} lengthAdjust="spacingAndGlyphs">{endZoneName}</text>
                  {logo && [-115, 115].map(end => <image key={end} href={logo} x={end - 13} y="-13" width="26" height="26"/>)}
                </g>}
              </g>;
            })}
            {Array.from({length: 19}, (_, i) => {
              const yards = (i + 1) * 5;
              const x = 77 + yards * 4.86;
              const label = Math.min(yards, 100 - yards);
              return <g key={x} className="hp-yard-line">
                <path d={`M${point(project(x, 25))}L${point(project(x, 375))}`}/>
                {yards % 10 === 0 && [90, 310].map(y => <text key={y}
                  transform={`${surfaceTransform(x, y)}${y === 90 ? ' rotate(180)' : ''}`} textAnchor="middle">{label}</text>)}
              </g>;
            })}
            <path className="hp-hash" d={Array.from({length: 99}, (_, i) => i + 1).filter(yards => yards % 5 !== 0)
              .map(yards => [179.77, 220.23].map(y => {
                const x = 77 + yards * 4.86;
                return `M${point(project(x, y - 2.19))}L${point(project(x, y + 2.19))}`;
              }).join('')).join('')}/>
            {logo && <image className="hp-midfield-logo" href={logo} width="114" height="114" x="-57" y="-57"
              transform={surfaceTransform(320, 200)}/>}
          </g>}
          <path className="hp-scrimmage" d={`M${point(project(250, 30))}L${point(project(250, 370))}`}/>
          {plays.map((formation, index) => <g key={formation.name} className={`hp-routes${index === playIndex ? ' is-active' : ''}`}>
            {formation.paths.map((d, i) => <path key={i} ref={node => { (routes.current[index] ??= [])[i] = node; }} d={projectRoute(d)} className={i >= 6 ? 'hp-block' : 'hp-route'}/>)}
          </g>)}
          {defensivePlays.map((paths, index) => <g key={index} visibility="hidden">
            {paths.map((d, i) => <path key={i} ref={node => { (defenseRoutes.current[index] ??= [])[i] = node; }} d={projectRoute(d)}/>)}
          </g>)}
          {defensivePlays[playIndex].map((_, i) => <g key={i} ref={node => { defenders.current[i] = node; }} className="hp-defender">
            <path d="M-5-5L5 5M5-5L-5 5"/>
          </g>)}
          {roles.map((role, i) => <g key={i} ref={node => { markers.current[i] = node; }} className={`hp-player${i >= 6 ? ' hp-lineman' : ''}`}>
            <path d={jersey}/><text className="hp-number" textAnchor="middle" y="3">{play.numbers[i]}</text><text className="hp-role" textAnchor="middle" y="-12">{role}</text>
          </g>)}
          <g className="hp-ball" ref={ball}>
            <path d="M-5.8 0Q0-6.4 5.8 0Q0 6.4-5.8 0Z"/>
            <path d="M-2.4 0H2.4M-.8-1.1V1.1M.8-1.1V1.1"/>
          </g>
        </g>
        {showPaintedField && <Goalposts/>}
      </svg>
    </div>
    <div className="hp-insight hp-matchup">
      <p>{archived ? 'ARCHIVED FORECAST' : 'WEEKLY FORECAST'} · {week ?? '—'}</p>
      {game && home !== null ? <>
        <div className="hp-teams"><span><img src={`${import.meta.env.BASE_URL}logos/${game.away_team}.png`} alt=""/>{game.away_team}</span><small>at</small><span><img src={`${import.meta.env.BASE_URL}logos/${game.home_team}.png`} alt=""/>{game.home_team}</span></div>
        <div className="hp-probabilities"><strong>{((1 - home) * 100).toFixed(1)}%</strong><strong>{(home * 100).toFixed(1)}%</strong></div>
        <div className="hp-probability-track" aria-hidden="true"><i style={{width:`${(1 - home) * 100}%`}}/></div>
        <small>{MODEL_LABELS[model]} · saved prediction</small>
        {venue.name && <small className="hp-venue-name">{venue.name}</small>}
      </> : <span className="hp-empty">Saved forecasts unavailable</span>}
    </div>
    <div className="hp-insight hp-trend">
      <p>PLAYER FORM</p>
      {trending ? <>
        <strong className="hp-player-name">{trending.name}</strong>
        <small>{trending.stat_label}/game</small>
        <div className="hp-form-row"><span>Season</span><i style={{'--hp-bar':`${Math.max(0, trending.season_average) / maxYards * 100}%`} as CSSProperties}/><b>{trending.season_average.toFixed(1)}</b></div>
        <div className="hp-form-row is-recent"><span>Last {trending.games_sampled}</span><i style={{'--hp-bar':`${Math.max(0, trending.recent_average) / maxYards * 100}%`} as CSSProperties}/><b>{trending.recent_average.toFixed(1)}</b></div>
      </> : <span className="hp-empty">{archived ? 'Player trends belong to the current week.' : 'No saved player trend for this matchup.'}</span>}
    </div>
  </div>;
}
