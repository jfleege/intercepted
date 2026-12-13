import { teamLogo } from './teamLogo';
import { usePageActive } from "./pageActivity";
import { fetchSnapshot } from "./snapshotCache";
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Game } from './forecastTypes';
import { MODEL_LABELS, probability } from './predictionModels';
import type { Model } from './predictionModels';
import { heroVenue } from './heroVenues';
import { Goalposts, StadiumBowl, StadiumArtwork } from './HeroStadium';
import { pitch, point, project, projectRoute, surfaceTransform } from './heroPerspective';
import { createBallPlay, fraction, PUNT_ARRIVAL, QB, screen, SNAP, spriteSize, trackingPath, uniformMatrix, yardRoute } from './heroPlayerMotion';
import playerAtlas from './assets/playbook-players.webp';
import { TEAM_COLORS, TEAM_NAMES } from './teams';
import turfTexture from './assets/stadium-turf.webp';
import superdome from './assets/caesars-superdome.webp';
import { stadiumRenderFor } from './stadiumRenderFor';
import { plays } from './heroPlays';
import { HeroScoreboards } from './HeroScoreboardLayer';
import { HeroSideline } from './HeroSideline';
import { createHeroInteractions } from './heroInteraction';
import { boardPhase, playBoardCue } from './heroScoreboards';
import './heroScoreboards.css';
import { createArtworkCache, decodeHeroImage } from './heroArtwork';

const PERIOD = 10000;
// These assets live in public/, so Vite does not content-hash their URLs.
const stadiumArtRevision = (slug: string) => slug === 'mercedes-benz' ? 'open-cutaway-2' : slug === 'us-bank' ? 'open-cutaway-1' : 'sightlines-1';
const flashTimes = [830, 2430, 3810, 5570, 7410, 8950];
const flashSeats = [[331, 121], [403, 102], [495, 88], [575, 94], [659, 86], [754, 104], [843, 121], [917, 139]];
const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const logoFor = (team?: string | null) => team ? teamLogo(team) : undefined;

function describeScene(game: Game | null) {
  const {venue, homeLogo} = heroVenue(game);
  const render = stadiumRenderFor(venue.name, game?.season, homeLogo);
  const fullField = homeLogo === 'NO' && venue.name === 'Caesars Superdome';
  const artwork = fullField ? superdome : render && asset(`stadiums/${render.slug}.webp?v=${stadiumArtRevision(render.slug)}`);
  const away = logoFor(game?.away_team);
  const home = logoFor(game?.home_team);
  return {venue, homeLogo, render, fullField, artwork, away, home,
    key: [game?.game_id, venue.name, artwork, away, home].join('|')};
}

type PreparedScene = {key: string; artwork?: string; away?: string; home?: string};
const offenseSpeeds = [9.4, 8.9, 7.8, 9, 8.7, 5.4, 4, 4.2, 4, 4.1, 4.2];
const defenseSpeeds = [7, 4.4, 4.3, 7.1, 7.5, 7.2, 7.3, 9.1, 9.5, 8.7, 8.5];
const CELL = 80;
const ATLAS_ROWS = 15;
const PLAYER_TILE_METRES = 2.75;
type TrendPlayer = { player_id: string; name: string; stat_label: string; recent_average: number; season_average: number; trend_pct: number | null; games_sampled: number };
type PlayerExport = { season: number; week: number; games: Record<string, { away_players: TrendPlayer[]; home_players: TrendPlayer[] }> };
// Decorative eleven-on-eleven motion; these paths do not represent model outputs.
function PlayerSprite({atlas, uniform, initialDirection}: {atlas: string; uniform: string; initialDirection: number}) {
  return <>
    <ellipse className="hp-player-shadow" rx="1.9" ry=".85"/>
    <g filter={`url(#${uniform})`}>
      <svg x="-9" y="-14.4" width="18" height="18" viewBox={`${initialDirection * CELL} ${6 * CELL} ${CELL} ${CELL}`}>
        <use href={`#${atlas}`}/>
      </svg>
    </g>
  </>;
}

export default function HeroPlaybook({ games, model, archived, season, week }: {
  games: Game[]; model: Model; archived: boolean; season?: number; week?: number;
}) {
  const pageActive = usePageActive();
  const root = useRef<HTMLDivElement>(null);
  const routes = useRef<(SVGPathElement | null)[][]>([]);
  const offenseRoutes = useRef<(SVGPathElement | null)[][]>([]);
  const markers = useRef<(SVGGElement | null)[]>([]);
  const defenseRoutes = useRef<(SVGPathElement | null)[][]>([]);
  const defenders = useRef<(SVGGElement | null)[]>([]);
  const ball = useRef<SVGGElement>(null);
  const standFlash = useRef<SVGGElement>(null);
  const videoBoards = useRef<SVGGElement>(null);
  const elapsed = useRef(0);
  const [cycle, setCycle] = useState(0);
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [visible, setVisible] = useState(true);
  const [hidden, setHidden] = useState(() => document.hidden);
  const [loadAsset] = useState(() => createArtworkCache(decodeHeroImage));
  const [prepared, setPrepared] = useState<PreparedScene>();
  const queued = useRef<PreparedScene | undefined>(undefined);
  const [players, setPlayers] = useState<PlayerExport | null>(null);
  const playIndex = cycle % plays.length;
  const play = plays[playIndex];
  const boardCopy = playBoardCue(play.kind, 0, play.recovery === undefined ? undefined : 0);
  const homePossession = cycle % 3 === 1;

  const game = games.length ? games[cycle % games.length] : null;
  const currentScene = describeScene(game);
  const upcoming = describeScene(games.length ? games[(cycle + 1) % games.length] : null);
  const currentReady = game !== null && prepared?.key === currentScene.key;
  const {key: currentKey, artwork: currentArtwork, away: currentAway, home: currentHome} = currentScene;
  const {key: nextKey, artwork: nextArtwork, away: nextAway, home: nextHome} = upcoming;

  useEffect(() => {
    if (!pageActive) return;
    let active = true;
    async function prepare(key: string, artwork?: string, away?: string, home?: string) {
      const images = await Promise.all([artwork, away, home].map(url => url ? loadAsset(url) : null));
      return {key, artwork: images[0] ? artwork : undefined, away: images[1] ? away : undefined,
        home: images[2] ? home : undefined};
    }
    void prepare(currentKey, currentArtwork, currentAway, currentHome).then(scene => {
      if (!active) return;
      setPrepared(previous => previous?.key === scene.key ? previous : scene);
      if (!visible || reduced || hidden) return;
      void prepare(nextKey, nextArtwork, nextAway, nextHome).then(next => {
        if (active) queued.current = next;
      });
    });
    return () => { active = false; };
  }, [currentKey, currentArtwork, currentAway, currentHome, nextKey, nextArtwork, nextAway, nextHome,
    loadAsset, pageActive, visible, reduced, hidden]);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setReduced(query.matches);
    const visibility = () => setHidden(document.hidden);
    query.addEventListener('change', motion);
    document.addEventListener('visibilitychange', visibility);
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    if (root.current) observer?.observe(root.current);
    return () => { query.removeEventListener('change', motion); document.removeEventListener('visibilitychange', visibility); observer?.disconnect(); };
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

  useLayoutEffect(() => {
    let frame = 0, previous: number | undefined, lastPaint = -Infinity;
    const measured = [offenseRoutes.current[playIndex], defenseRoutes.current[playIndex]];
    if (measured.some(group => !group || group.some(path => !path))) return;
    if (!currentReady) return;
    const offense = measured[0].map((path, i) => trackingPath(path!, offenseSpeeds[i], i === QB ? .48 : 1.18));
    const defense = measured[1].map((path, i) => trackingPath(path!, defenseSpeeds[i], .97,
      play.kind === 'punt' && i === play.target ? PUNT_ARRIVAL - SNAP : .16));
    const interact = createHeroInteractions(play, [offense.map(t => t.positionAt(0)), defense.map(t => t.positionAt(0))]);
    const groups = [[offense, markers.current], [defense, defenders.current]] as const;
    const motion = createBallPlay(offense, defense, play.kind, play.target, play.recovery);
    const compact = matchMedia('(pointer: coarse)').matches;
    const flashCadence = compact ? flashTimes.filter((_, i) => i % 2 === 0) : flashTimes;
    const routeLengths = routes.current[playIndex].map(path => path?.getTotalLength() ?? 0);
    const draw = () => {
      const time = Math.min(PERIOD - 1, elapsed.current - cycle * PERIOD);
      const playTime = reduced ? 0 : time / 1000;
      const playOpacity = reduced ? 1 : Math.min(1 - fraction(playTime, 9.08, 9.87),
        cycle === 0 ? 1 : fraction(playTime, 0, .32));
      const stopFlashes = reduced || hidden || !visible || !pageActive;
      const flashIndex = stopFlashes ? -1 : flashCadence.findIndex(at => time >= at && time < at + 95);
      if (standFlash.current) {
        if (flashIndex < 0) {
          standFlash.current.style.opacity = '0';
        } else {
          const [x, y] = flashSeats[(flashIndex * 3 + cycle * 5) % flashSeats.length];
          standFlash.current.setAttribute('transform', `translate(${x} ${y})`);
          standFlash.current.style.opacity = String(.73 * (1 - fraction(time, flashCadence[flashIndex], flashCadence[flashIndex] + 95)));
        }
      }
      const board = videoBoards.current;
      if (board) {
        const phase = boardPhase(playTime, SNAP, motion.boardCue);
        if (board.dataset.phase !== phase) board.dataset.phase = phase;
      }
      const flight = motion.sample(playTime);
      const positions = interact(playTime, [offense.map(t => t.positionAt(playTime)), defense.map(t => t.positionAt(playTime))]);
      if (ball.current) {
        const [x, y] = screen(flight.position, flight.height);
        const size = spriteSize(flight.position, .31);
        ball.current.setAttribute('transform', `translate(${x} ${y}) rotate(${flight.angle}) scale(${size})`);
        ball.current.style.opacity = String(flight.visible === false ? 0 : playOpacity);
      }
      groups.forEach(([tracks, pieces], group) => tracks.forEach((track, i) => {
        const piece = pieces[i];
        const sprite = piece?.querySelector('svg');
        if (!piece || !sprite) return;
        const distance = track.distanceAt(playTime);
        const position = positions[group][i];
        const [x, y] = screen(position);
        const size = spriteSize(position, PLAYER_TILE_METRES);
        const moving = distance > .04 && distance < track.length - .04;
        const release = motion.windupAt;
        const windup = group === 0 && i === QB && release !== undefined && playTime >= release - .22 && playTime < release + .11;
        const possession = flight.carrier?.[0] === group && flight.carrier[1] === i;
        const shortStride = group === 0 && i >= QB;
        const strideFrame = Math.floor(distance / (shortStride ? 2.45 : 3.85) * 6) % 6;
        const pose = windup ? 8 : moving ? strideFrame + (possession ? 9 : 0) : possession ? 7 : 6;
        const heading = group === 0 && i === QB ? 0
          : playTime <= SNAP ? (group === 0 ? 0 : 4) : track.directionAt(playTime);
        piece.setAttribute('transform', `translate(${x} ${y}) scale(${size / 18})`);
        piece.style.opacity = String(playOpacity);
        sprite.setAttribute('viewBox', `${heading * CELL} ${pose * CELL} ${CELL} ${CELL}`);
        if (group === 0) {
          const trace = routes.current[playIndex][i];
          const routeLength = routeLengths[i];
          if (trace) {
            trace.style.strokeDasharray = String(routeLength);
            trace.style.strokeDashoffset = String(reduced ? 0 : routeLength * (1 - distance / track.length));
            trace.style.opacity = String(playOpacity * (reduced ? .65 : .93 - .38 * fraction(playTime, 5.5, 8.5)));
          }
        }
      }));
    };
    if (!pageActive) return;
    draw();
    if (reduced || hidden || !visible) return;
    const tick = (now: number) => {
      if (previous !== undefined) elapsed.current += Math.min(now - previous, 80);
      previous = now;
      const next = Math.floor(elapsed.current / PERIOD);
      if (next !== cycle) {
        elapsed.current = (cycle + 1) * PERIOD;
        if (queued.current?.key === nextKey) {
          setPrepared(queued.current);
          setCycle(next);
          return;
        }
      }
      if (!compact || now - lastPaint >= 30) {
        draw();
        lastPaint = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [cycle, playIndex, play, reduced, hidden, visible, pageActive, currentReady, nextKey]);

  const home = game ? probability(game, model) : null;
  const turfId = useId();
  const { venue, homeLogo, render, fullField } = currentScene;
  const artwork = currentReady ? prepared?.artwork : undefined;
  const showPaintedField = !fullField || !artwork;
  const showCove = render?.slug === 'raymond-james';
  const logo = homeLogo ? prepared?.home : undefined;
  const endZoneColor = homeLogo ? TEAM_COLORS[homeLogo] : undefined;
  const endZoneName = homeLogo ? TEAM_NAMES[homeLogo]?.toUpperCase() : undefined;
  const weeklyPlayers = !archived && players && players.season === season && players?.week === week && game ? players.games[game.game_id] : null;
  const trending = weeklyPlayers ? [...weeklyPlayers.away_players, ...weeklyPlayers.home_players]
    .filter(p => p.trend_pct !== null && Number.isFinite(p.trend_pct) && Number.isFinite(p.recent_average) && Number.isFinite(p.season_average))
    .sort((a, b) => (b.trend_pct ?? 0) - (a.trend_pct ?? 0))[0] : null;
  const maxYards = trending ? Math.max(1, trending.recent_average, trending.season_average) : 1;

  const scoreboard = currentReady && game && <HeroScoreboards key={cycle} venue={venue.name}
    renderSlug={artwork ? (fullField ? 'caesars-superdome-original' : render?.slug) : undefined}
    season={game.season} screenRef={videoBoards} away={game.away_team} home={game.home_team}
    accent={endZoneColor} result={boardCopy?.title} ribbonResult={boardCopy?.ribbon}/>;
  return <div ref={root} className={`hero-playbook${showCove ? ' has-buccaneer-cove' : ''}`} aria-label="Weekly playbook preview" data-formation={playIndex} data-play={play.kind} data-play-name={play.name} data-stadium={currentReady ? venue.name : undefined} data-artwork={artwork} aria-busy={!currentReady} data-paused={reduced || hidden || !visible || !pageActive}>
    <div className="hp-field-space" aria-hidden="true" style={{visibility: currentReady ? undefined : 'hidden'}}>
      <svg className="hp-field" viewBox={showCove ? '0 0 1255 530' : '0 0 1140 530'} preserveAspectRatio="xMaxYMid meet" fill="none">
        <defs>
          <image id={`${turfId}-players`} href={playerAtlas} width={8 * CELL} height={ATLAS_ROWS * CELL}/>
          {([['home', game?.home_team], ['away', game?.away_team]] as const).map(([side, team]) =>
            <filter key={side} id={`${turfId}-${side}-uniform`} colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values={uniformMatrix(team, side === 'away')}/>
            </filter>
          )}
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
        {artwork ? <StadiumArtwork href={artwork}>{scoreboard}</StadiumArtwork> :
          currentReady && <><StadiumBowl venue={venue}/>{scoreboard}</>}
        <g className={`hp-stand-flash${artwork ? ' is-on-artwork' : ''}`} ref={standFlash}>
          <circle r="4.4"/><circle r="1.25"/>
        </g>
        {currentReady && <HeroSideline atlas={`${turfId}-players`} homeUniform={`${turfId}-home-uniform`}
          awayUniform={`${turfId}-away-uniform`} homeTeam={game?.home_team} awayTeam={game?.away_team} hasArtwork={Boolean(artwork)}/>}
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
          <path className="hp-scrimmage" d={`M${point(project(play.line, 30))}L${point(project(play.line, 370))}`}/>
          <g className="hp-routes is-active">
            {play.paths.map((d, i) => <path key={i} ref={node => { (routes.current[playIndex] ??= [])[i] = node; }} d={projectRoute(d)} className={i >= 6 ? 'hp-block' : 'hp-route'}/>)}
          </g>
          {[play.paths, play.defense].map((paths, side) => <g key={side} visibility="hidden">
            {paths.map((d, i) => <path key={i} ref={node => {
              const ref = side === 0 ? offenseRoutes : defenseRoutes;
              (ref.current[playIndex] ??= [])[i] = node;
            }} d={yardRoute(d)}/>)}
          </g>)}
          {play.defense.map((_, i) => <g key={i} ref={node => { defenders.current[i] = node; }} className="hp-defender">
            <PlayerSprite atlas={`${turfId}-players`} uniform={`${turfId}-${homePossession ? 'away' : 'home'}-uniform`} initialDirection={4}/>
          </g>)}
          {play.paths.map((_, i) => <g key={i} ref={node => { markers.current[i] = node; }} className="hp-player">
            <PlayerSprite atlas={`${turfId}-players`} uniform={`${turfId}-${homePossession ? 'home' : 'away'}-uniform`} initialDirection={0}/>
          </g>)}
          <g className="hp-ball" ref={ball}>
            <path d="M-.5 0Q0-.55 .5 0Q0 .55-.5 0Z"/>
            <path d="M-.20 -.075H.20M-.085-.13v.11M.08-.13v.11"/>
          </g>
        </g>
        {showPaintedField && <Goalposts/>}
      </svg>
    </div>
    <div className="hp-insight hp-matchup">
      <p>{archived ? 'ARCHIVED FORECAST' : 'WEEKLY FORECAST'} · {week ?? '—'}</p>
      {game && home !== null ? <>
        <div className="hp-teams"><span>{currentReady && prepared?.away && <img src={prepared.away} alt=""/>}{game.away_team}</span><small>at</small><span>{currentReady && prepared?.home && <img src={prepared.home} alt=""/>}{game.home_team}</span></div>
        <div className="hp-probabilities"><strong>{((1 - home) * 100).toFixed(1)}%</strong><strong>{(home * 100).toFixed(1)}%</strong></div>
        <div className="hp-probability-track" aria-hidden="true"><i style={{width:`${(1 - home) * 100}%`}}/></div>
        <small>{MODEL_LABELS[model]} · saved prediction</small>
        {venue.name && <small className="hp-venue-name">{venue.name}</small>}
        {currentReady && !reduced && <small className="hp-play-label">Play diagram · {play.name}</small>}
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
