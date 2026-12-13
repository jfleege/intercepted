import { teamLogo } from './teamLogo';
import { useEffect, useId, useState } from 'react';
import type { CSSProperties } from 'react';
import { ESPN_NFL, parseLiveMatchup, parseLiveStats, parseLiveDetail } from './liveMatchup';
import type { BoxRow, LiveGameKey, LiveMatchup, LivePlayCallout } from './liveMatchup';
import { useForecastInsights } from './forecastInsightsStore';
import { TEAM_COLORS, TEAM_NAMES } from './teams';
import { teamPalette } from './teamPalette';
import './LiveMatchupPanel.css';

const REFRESH_MS = 30_000;
const CALLOUT_MS = 3200;
const CALLOUT_LABEL: Record<LivePlayCallout, string> = {
  'first-down': 'First down', touchdown: 'Touchdown', turnover: 'Turnover',
};
const easternDate = new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'});
const fmt = (p: number) => `${(p * 100).toFixed(1)}%`;
type Snapshot = { game: LiveMatchup; checkedAt: number };

async function json(url: string, signal: AbortSignal) {
  const response = await fetch(url, {signal: AbortSignal.any([signal, AbortSignal.timeout(8000)])});
  if (!response.ok) throw Error('ESPN feed unavailable');
  return response.json();
}

export default function LiveMatchupPanel({game}: {game: LiveGameKey & {kickoff?: string}}) {
  const chartGradient = useId();
  const { now } = useForecastInsights();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [stats, setStats] = useState<{id: string; playId: string | null; rows: BoxRow[]; detail: ReturnType<typeof parseLiveDetail>}>();
  const [callout, setCallout] = useState<{id: string; playId: string; kind: LivePlayCallout}>();
  const [failed, setFailed] = useState(false);
  const {season, week, game_date, away_team, home_team, kickoff} = game;

  useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    const identity = {season, week, game_date, away_team, home_team};
    let pending = false;
    let activeGame: string | undefined;
    let watchPlay: string | null = null;
    let hideCallout: number | undefined;
    const seenPlays = new Set<string>();

    async function refresh() {
      if (document.hidden || pending || signal.aborted) return;
      pending = true;
      try {
        const board = await json(`${ESPN_NFL}/scoreboard?dates=${season}&seasontype=2&week=${week}`, signal);
        const matched = parseLiveMatchup(board, identity);
        if (signal.aborted) return;
        const playId = matched.latestPlayId;
        if (matched.id !== activeGame) {
          // Opening a matchup establishes a baseline, not a new event.
          activeGame = matched.id;
          seenPlays.clear();
          if (playId) seenPlays.add(playId);
          watchPlay = null;
        } else if (playId && !seenPlays.has(playId)) {
          seenPlays.add(playId);
          watchPlay = playId;
        }
        setSnapshot({game:matched, checkedAt:Date.now()});
        setFailed(false);
        if (matched.state === 'live') {
          try {
            const summary = await json(`${ESPN_NFL}/summary?event=${matched.id}`, signal);
            if (signal.aborted) return;
            const liveDetail = parseLiveDetail(summary, matched, identity);
            setStats({id:matched.id, playId, rows:parseLiveStats(summary, matched.id, identity), detail:liveDetail});
            if (playId && playId === watchPlay && liveDetail.callout) {
              watchPlay = null;
              window.clearTimeout(hideCallout);
              setCallout({id:matched.id, playId, kind:liveDetail.callout});
              hideCallout = window.setTimeout(() => setCallout(undefined), CALLOUT_MS);
            }
          } catch {
            if (!signal.aborted) setStats(undefined);
          }
        } else setStats(undefined);
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        pending = false;
      }
    }

    void refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.clearTimeout(hideCallout);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [season, week, game_date, away_team, home_team]);

  const current = snapshot?.game;
  const underway = current?.state === 'live';
  const final = current?.state === 'final';
  if (!snapshot || (!underway && !final)) {
    const mayHaveStarted = kickoff ? Date.parse(kickoff) <= now : easternDate.format(new Date(now)) === game_date;
    if (failed && mayHaveStarted) {
      return <section className="ic-live" aria-label="Game feed"><p>Live game feed unavailable.</p></section>;
    }
    return null;
  }
  const stale = failed || (underway && now - snapshot.checkedAt > 3 * REFRESH_MS);
  const position = stale ? null : current.fieldPosition;
  const team = current.possession === 'home' ? home_team : away_team;
  const rows = !stale && stats?.id === current.id ? stats.rows : [];
  const detail = !stale && stats?.id === current.id && stats.playId === current.latestPlayId ? stats.detail : undefined;
  const fieldCallout = !stale && callout?.id === current.id && callout.playId === current.latestPlayId ? callout : null;
  const priorSituation = !stale ? current.latestPlaySituation || detail?.playSituation : null;
  const history = detail?.history ?? [];
  const graph = history.length > 1 ? history.map((value, index) =>
    `${(index * 600 / (history.length - 1)).toFixed(1)},${(66 - value * 60).toFixed(1)}`).join(' ') : '';
  const drive = !stale ? current.drive : null;
  const firstDown = !stale ? current.firstDown : null;
  const estimates = !stale ? current.probability : null;
  const awayPalette = teamPalette(away_team);
  const homePalette = teamPalette(home_team);
  const sameColor = awayPalette.highlight === homePalette.highlight;
  const probabilityColors = {
    '--live-away-color': awayPalette.highlight,
    '--live-home-color': sameColor ? homePalette.shade : homePalette.highlight,
  } as CSSProperties;
  const goalpost = (end: 'left' | 'right') => <span className={`ic-live-goalpost ic-live-goalpost-${end}`} aria-hidden="true">
    {/* The SVG units are feet, scaled to the 160-foot field width. */}
    <svg className="ic-live-goal-support" viewBox="-80 0 160 160">
      <path d={end === 'left' ? 'M -6 160 V 154 Q -6 150 0 150' : 'M 6 160 V 154 Q 6 150 0 150'}/>
    </svg>
    <svg className="ic-live-goal-frame" viewBox="-80 0 160 160">
      <path d="M -9.25 115 V 150 H 9.25 V 115"/>
    </svg>
  </span>;
  const endzone = (abbr: string) => <span className="ic-live-endzone" style={{backgroundColor: TEAM_COLORS[abbr] ?? '#153d52'}}>
    <img src={teamLogo(abbr)} alt=""/>
  </span>;

  return <section className="ic-live" aria-label="Game feed">
    <header className="ic-live-header">
      <div className="ic-live-score"><img className="ic-live-score-logo" src={teamLogo(away_team)} alt="" aria-hidden="true"/><span><span className="ic-live-team-name">{TEAM_NAMES[away_team] ?? away_team}</span><span className="ic-live-team-code">{away_team}</span></span><strong>{current.awayScore ?? '—'}</strong></div>
      <div className="ic-live-state">
        <h3>{final ? 'Final score' : stale ? 'Last received score' : 'Live game'}</h3>
        {!stale && current.status && <span>{current.status}</span>}
        {!stale && current.down && <span>{current.down}</span>}
      </div>
      <div className="ic-live-score"><img className="ic-live-score-logo" src={teamLogo(home_team)} alt="" aria-hidden="true"/><strong>{current.homeScore ?? '—'}</strong><span><span className="ic-live-team-name">{TEAM_NAMES[home_team] ?? home_team}</span><span className="ic-live-team-code">{home_team}</span></span></div>
    </header>
    {stale && <p role="status">Live updates delayed · last checked {new Date(snapshot.checkedAt).toLocaleTimeString([], {hour:'numeric', minute:'2-digit', timeZoneName:'short'})}</p>}
    {underway && <>
      <p className="ic-live-play"><b>{stale ? 'Last received play' : 'Latest play'}{priorSituation && ` · ${priorSituation}`}</b><span>{current.latestPlay ?? 'Unavailable'}</span></p>
      <div className="ic-live-field-wrap">
        <div className="ic-live-field" role="img" aria-label={position == null ? 'Ball spot unavailable' : `${team} possession at ${current.spot}${firstDown != null ? ', first-down line marked' : ''}`}>
          {endzone(home_team)}
          <div className="ic-live-turf">
            {[10,20,30,40,50,40,30,20,10].map((yard, i) => <span className="ic-live-yardline" key={i} style={{left:`${(i + 1) * 10}%`}}>{yard}</span>)}
            <span className="ic-live-hashes ic-live-hashes-top"/><span className="ic-live-hashes ic-live-hashes-bottom"/>
            <span className="ic-live-midfield"/>
            {drive && position != null && <span className="ic-live-drive-trail"
              style={{left:`${Math.min(drive.start, position)}%`, width:`${Math.abs(drive.start - position)}%`}}/>}
            {detail?.spots.map(spot => <span className="ic-live-play-spot" key={spot} style={{left:`${spot}%`}}/>)}
            {firstDown != null && <span className="ic-live-first-down" style={{left:`${firstDown}%`}}/>}
            {position != null && <span className="ic-live-ball" style={{left:`${position}%`}}/>}
          </div>
          {endzone(away_team)}
          {goalpost('left')}
          {goalpost('right')}
          {fieldCallout && <span key={fieldCallout.playId} aria-hidden="true" className="ic-live-field-sweep" data-kind={fieldCallout.kind}/>}
        </div>
        <div className="ic-live-field-callout-region" role="status" aria-atomic="true">
          {fieldCallout && <span key={fieldCallout.playId} className="ic-live-field-callout" data-kind={fieldCallout.kind}>
            <span aria-hidden="true" className="ic-live-callout-kicker">Live play</span>
            <strong>{CALLOUT_LABEL[fieldCallout.kind]}</strong>
          </span>}
        </div>
      </div>
      <p className="ic-live-drive">{stale ? 'Ball spot unavailable' : [
        current.possession && `${team} possession`, position != null && current.spot,
        drive && drive.summary,
      ].filter(Boolean).join(' · ') || 'Ball spot unavailable'}
      </p>
      {position != null && <div className="ic-live-keys"><span className="ic-live-ball-key">Ball spot</span>
        {firstDown != null && <span className="ic-live-legend">First down</span>}</div>}
      <div className="ic-live-estimate" style={probabilityColors}>
        <p><b>Live win probability · ESPN</b></p>
        {estimates ? <>
          <p className="ic-live-probability"><span data-side="away">{away_team} {fmt(estimates.away)}</span>
            {estimates.tie > 0 && <span>Tie {fmt(estimates.tie)}</span>}
            <span data-side="home">{home_team} {fmt(estimates.home)}</span></p>
          {graph && <div className="ic-live-history">
            <span aria-hidden="true">50%</span>
            <svg viewBox="0 0 600 72" preserveAspectRatio="none" role="img"
              aria-label={`ESPN ${home_team} win probability by play, ${history.length} reported points. Above 50 percent favors ${home_team}; below favors ${away_team}.`}>
              <defs>
                <linearGradient id={chartGradient} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="72">
                  <stop offset="0%" stopColor="var(--live-home-color)"/>
                  <stop offset="50%" stopColor="var(--live-home-color)"/>
                  <stop offset="50%" stopColor="var(--live-away-color)"/>
                  <stop offset="100%" stopColor="var(--live-away-color)"/>
                </linearGradient>
              </defs>
              <rect width="600" height="36" fill="var(--live-home-color)" opacity=".15"/>
              <rect y="36" width="600" height="36" fill="var(--live-away-color)" opacity=".15"/>
              <line x1="0" x2="600" y1="36" y2="36"/>
              <polyline points={graph} stroke={`url(#${chartGradient})`}/>
            </svg>
            <small>{home_team} win probability by play · Above 50% favors {home_team}; below favors {away_team}</small>
          </div>}
          <div className="ic-live-probability-bar" aria-hidden="true">
            <span data-side="away" style={{width:`${estimates.away * 100}%`}}/>
            <span data-side="home" style={{width:`${estimates.home * 100}%`}}/>
          </div>
        </> : <p>Unavailable</p>}
      </div>
      {rows.length > 0 && <details className="ic-live-stat-details"><summary>Live team stats</summary>
        <table className="ic-live-stats" aria-label="Live team stats">
          <thead><tr><th scope="col">Game stats</th><th scope="col">{away_team}</th><th scope="col">{home_team}</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.label}><th scope="row">{row.label}</th><td>{row.away}</td><td>{row.home}</td></tr>)}</tbody>
        </table>
      </details>}
      {!rows.length && !stale && <p>Live team stats unavailable.</p>}
    </>}
    <p className="ic-live-source">ESPN game feed{underway && ' · checks about every 30 seconds'}</p>
  </section>;
}
