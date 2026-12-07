import { teamLogo } from './teamLogo';
import { usePageActive } from "./pageActivity";
import { probability } from "./predictionModels";
import type { Model, PredictionFields } from "./predictionModels";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import "./ScoreTicker.css";
import { TEAM_NAMES } from "./teams";
import { possessionSide } from "./livePossession";
import type { PossessionCompetition } from "./livePossession";

type Forecast = PredictionFields & {
  game_id: string;
  game_date: string;
  home_team: string;
  away_team: string;
  result?: { status: string; home_score: number | null; away_score: number | null };
};
type Competitor = { id?: string; homeAway: string; score?: string; team: { id?: string; abbreviation: string } };
type ScoreEvent = {
  date: string;
  competitions: (PossessionCompetition & { competitors: Competitor[] })[];
  status: { type: { state: string; completed: boolean; shortDetail: string } };
};
type Scoreboard = { events: ScoreEvent[] };
type ScoreState = { season: number; week: number; events: ScoreEvent[]; updated: Date | null; failed: boolean };
type Props = {
  games: Forecast[];
  season: number;
  week: number;
  model: Model;
  activeGameId?: string;
  onSelect: (gameId: string) => void;
};

const EMPTY_EVENTS: ScoreEvent[] = [];

const aliases: Record<string, string> = { LAR: "LA", WSH: "WAS", JAC: "JAX" };
const normalize = (team: string) => aliases[team] ?? team;
const localDate = (value: string) => new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date(value));

export default function ScoreTicker({ games, season, week, model, activeGameId, onSelect }: Props) {
  const pageActive = usePageActive();
  const [scores, setScores] = useState<ScoreState | null>(null);
  const current = scores?.season === season && scores.week === week ? scores : null;
  const feed = current?.events ?? EMPTY_EVENTS;
  const updated = current?.updated ?? null;
  const failed = current?.failed ?? false;
  const [paused, setPaused] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const instructionsId = useId();
  useEffect(() => {
    const element = scroller.current, content = track.current;
    const original = content?.firstElementChild;
    const ticker = element?.closest('.score-ticker');
    if (!element || !content || !original || !ticker || !pageActive) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const hover = window.matchMedia('(hover: hover)');
    let frame = 0, last = 0, position = element.scrollLeft, holdUntil = 0, width = 0;
    const measure = () => {
      width = original.getBoundingClientRect().width;
      content.toggleAttribute('data-overflow', width > element.clientWidth);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(original);
    measure();
    if (paused) return () => observer.disconnect();
    const hold = () => { holdUntil = performance.now() + 1800; };
    function glide(time: number) {
      const elapsed = last ? Math.min(time - last, 64) : 0;
      last = time;
      const interacting = ticker!.matches(':focus-within') || (hover.matches && ticker!.matches(':hover'));
      if (document.hidden || reduce.matches || interacting || time < holdUntil || width <= element!.clientWidth) {
        position = element!.scrollLeft;
        content!.style.transform = '';
      } else {
        position = (position + elapsed * .024) % width;
        element!.scrollLeft = position;
        // Apply the fraction that the native scroll position rounds away.
        content!.style.transform = `translate3d(${element!.scrollLeft - position}px, 0, 0)`;
      }
      frame = requestAnimationFrame(glide);
    }
    for (const event of ['wheel', 'pointerdown', 'touchmove']) element.addEventListener(event, hold, {passive:true});
    frame = requestAnimationFrame(glide);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      content.style.transform = '';
      for (const event of ['wheel', 'pointerdown', 'touchmove']) element.removeEventListener(event, hold);
    };
  }, [paused, season, week, games.length, pageActive]);

  useEffect(() => {
    if (!pageActive) return;
    let active = true;
    let busy = false;
    let controller: AbortController | undefined;
    async function refresh() {
      if (busy || document.hidden) return;
      busy = true;
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 10000);
      try {
        const params = new URLSearchParams({ dates: String(season), seasontype: "2", week: String(week) });
        const response = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?${params}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Score feed unavailable");
        const result: Scoreboard = await response.json();
        if (!Array.isArray(result.events)) throw new Error("Invalid scoreboard");
        if (active) setScores({season, week, events: result.events, updated: new Date(), failed: false});
      } catch {
        if (active) setScores(previous => {
          const sameWeek = previous?.season === season && previous.week === week;
          return {season, week, events: sameWeek ? previous.events : [],
            updated: sameWeek ? previous.updated : null, failed: true};
        });
      } finally { window.clearTimeout(timeout); busy = false; }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60000);
    const resume = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", resume);
    return () => { active = false; controller?.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", resume); };
  }, [season, week, pageActive]);

  const items = useMemo(() => games.map(game => {
    const event = feed.find(event => {
      const opponents = event.competitions?.[0]?.competitors ?? [];
      const home = opponents.find(team => team.homeAway === "home");
      const away = opponents.find(team => team.homeAway === "away");
      return home && away && normalize(home.team.abbreviation) === game.home_team
        && normalize(away.team.abbreviation) === game.away_team && localDate(event.date) === game.game_date;
    });
    const opponents = event?.competitions?.[0]?.competitors ?? [];
    const state = event?.status?.type?.state;
    const started = state === "in" || event?.status?.type?.completed;
    const savedFinal = game.result?.status === 'final' && game.result.home_score !== null && game.result.away_score !== null;
    const score = (side: string) => started ? (opponents.find(team => team.homeAway === side)?.score ?? "—")
      : savedFinal ? String(side === 'home' ? game.result!.home_score : game.result!.away_score) : "";
    let status = failed ? (updated ? "STALE SCORES" : "SCORES UNAVAILABLE") : "SCHEDULED";
    if (!failed && event) {
      status = state === "pre" ? new Intl.DateTimeFormat("en-US", {
        weekday: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short",
      }).format(new Date(event.date)) : event.status.type.shortDetail;
    } else if (!failed && !updated) status = "LOADING SCORES";
    if (!started && savedFinal) status = 'FINAL · SAVED';
    const homeProb = probability(game, model);
    return { game, status, kickoff: !failed && state === "pre", possession: possessionSide(event?.competitions?.[0], state, event?.status?.type?.completed, failed), live: state === "in" && !failed, homeScore: score("home"), awayScore: score("away"),
      pick: homeProb >= 0.5 ? game.home_team : game.away_team, probability: Math.max(homeProb, 1 - homeProb) };
  }), [games, feed, model, failed, updated]);

  if (!games.length) return null;
  return (
    <section className="score-ticker" aria-label={`Week ${week} NFL scoreboard`}>
      <span id={instructionsId} className="sr-only">Press Space to {paused ? 'resume' : 'pause'} automatic scrolling. Use Left and Right to browse scores.</span>
      <div className="score-ticker-window" ref={scroller} role="group" tabIndex={0} aria-label="Scores"
        aria-describedby={instructionsId} aria-keyshortcuts="Space" onKeyDown={event => {
          if (event.target !== event.currentTarget || event.key !== ' ') return;
          event.preventDefault();
          if (!event.repeat) setPaused(value => !value);
        }}>
        <div className="score-ticker-glide" ref={track}>
          {[false, true].map(copy => <div className={`score-ticker-strip${copy ? ' score-ticker-copy' : ''}`} aria-hidden={copy || undefined} key={String(copy)}>
            {items.map(item => (
              <button type="button" className={`score-ticker-game${activeGameId === item.game.game_id ? ' is-selected' : ''}`} key={item.game.game_id}
                tabIndex={copy ? -1 : undefined} onMouseDown={copy ? event => event.preventDefault() : undefined}
                onClick={() => onSelect(item.game.game_id)} aria-current={activeGameId === item.game.game_id ? 'true' : undefined}
                aria-label={`${item.game.away_team} ${item.awayScore}, ${item.game.home_team} ${item.homeScore}. ${item.live ? "Live. " : item.kickoff ? "Kickoff " : ""}${item.status}.${item.possession ? ` ${item.game[item.possession === 'home' ? 'home_team' : 'away_team']} has possession.` : ''} Pregame pick ${item.pick} ${(item.probability * 100).toFixed(1)} percent. Open matchup analysis.`}>
                <span className="score-ticker-logos" aria-hidden="true">
                  {[item.game.away_team, item.game.home_team].map(team =>
                    <img key={team} src={teamLogo(team)} alt=""/>)}
                </span>
                <span className="score-ticker-teams">
                  {(['away', 'home'] as const).map(side => {
                    const team = item.game[`${side}_team`];
                    const score = side === 'away' ? item.awayScore : item.homeScore;
                    return <span className="score-ticker-team" key={side}>
                      <b>{TEAM_NAMES[team] ?? team}{item.possession === side && <span className="score-ticker-possession" aria-hidden="true">🏈</span>}</b>
                      <strong>{score || '—'}</strong>
                    </span>;
                  })}
                </span>
                <span className="score-ticker-status">
                  {item.live && <b className="score-ticker-live">● Live</b>}
                  {item.kickoff && <b>Kickoff</b>}
                  <span>{item.status}</span>
                </span>
              </button>
            ))}
          </div>)}
        </div>
      </div>
    </section>
  );
}
