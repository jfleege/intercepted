import { useEffect, useState } from 'react';
import { ESPN_NFL, parseLiveMatchup, parseLiveStats } from './liveMatchup';
import type { BoxRow, LiveGameKey, LiveMatchup } from './liveMatchup';
import { useForecastInsights } from './forecastInsightsStore';
import './LiveMatchupPanel.css';

const REFRESH_MS = 30_000;
const easternDate = new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'});
const fmt = (p: number) => `${(p * 100).toFixed(1)}%`;
type Snapshot = { game: LiveMatchup; checkedAt: number };

async function json(url: string, signal: AbortSignal) {
  const response = await fetch(url, {signal: AbortSignal.any([signal, AbortSignal.timeout(8000)])});
  if (!response.ok) throw Error('ESPN feed unavailable');
  return response.json();
}

export default function LiveMatchupPanel({game}: {game: LiveGameKey & {kickoff?: string}}) {
  const { now } = useForecastInsights();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [stats, setStats] = useState<{id: string; rows: BoxRow[]}>();
  const [failed, setFailed] = useState(false);
  const {season, week, game_date, away_team, home_team, kickoff} = game;

  useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    const identity = {season, week, game_date, away_team, home_team};
    let pending = false;

    async function refresh() {
      if (document.hidden || pending || signal.aborted) return;
      pending = true;
      try {
        const board = await json(`${ESPN_NFL}/scoreboard?dates=${season}&seasontype=2&week=${week}`, signal);
        const matched = parseLiveMatchup(board, identity);
        if (signal.aborted) return;
        setSnapshot({game:matched, checkedAt:Date.now()});
        setFailed(false);
        if (matched.state === 'live') {
          try {
            const summary = await json(`${ESPN_NFL}/summary?event=${matched.id}`, signal);
            if (!signal.aborted) setStats({id:matched.id, rows:parseLiveStats(summary, matched.id, identity)});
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
  return <section className="ic-live" aria-label="Game feed">
    <header className="ic-live-header">
      <h3>{final ? 'Final score' : stale ? 'Last received score' : 'Live game'}</h3>
      <strong>{away_team} {current.awayScore ?? '—'} <span>·</span> {home_team} {current.homeScore ?? '—'}</strong>
      {!stale && <span>{current.status}</span>}
    </header>
    {stale && <p role="status">Live updates delayed · last checked {new Date(snapshot.checkedAt).toLocaleTimeString([], {hour:'numeric', minute:'2-digit', timeZoneName:'short'})}</p>}
    {underway && <div className="ic-live-grid">
      <div>
        <div className="ic-live-field" role="img" aria-label={position == null ? 'Ball spot unavailable' : `${team} possession at ${current.spot}`}>
          <span className="ic-live-endzone">{home_team}</span>
          <div className="ic-live-turf">
            <span className="ic-live-yardline">20</span><span className="ic-live-yardline">50</span><span className="ic-live-yardline">20</span>
            {position != null && <span className="ic-live-ball" style={{left:`${position}%`}} />}
          </div>
          <span className="ic-live-endzone">{away_team}</span>
        </div>
        <p>{stale ? 'Ball spot unavailable' : [
          current.possession && `${team} possession`, current.down, position != null && current.spot,
        ].filter(Boolean).join(' · ') || 'Ball spot unavailable'}</p>
        <p className="ic-live-play"><b>{stale ? 'Last received play' : 'Latest play'}</b> {current.latestPlay ?? 'Unavailable'}</p>
      </div>
      <div className="ic-live-details">
        <p><b>Live win probability · ESPN</b></p>
        {!stale && current.probability ? <p className="ic-live-probability">
          {away_team} {fmt(current.probability.away)} · {home_team} {fmt(current.probability.home)}
          {current.probability.tie > 0 && ` · Tie ${fmt(current.probability.tie)}`}
        </p> : <p>Unavailable</p>}
        {rows.length > 0 && <table className="ic-live-stats" aria-label="Live team stats">
          <thead><tr><th scope="col">Game stats</th><th scope="col">{away_team}</th><th scope="col">{home_team}</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.label}><th scope="row">{row.label}</th><td>{row.away}</td><td>{row.home}</td></tr>)}</tbody>
        </table>}
        {!rows.length && !stale && <p>Live team stats unavailable.</p>}
      </div>
    </div>}
    <p className="ic-live-source">ESPN game feed{underway && ' · checks about every 30 seconds'}</p>
  </section>;
}
