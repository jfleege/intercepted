import { teamLogo } from './teamLogo';
import { matchupWatermarkScale } from './matchupWatermark';
import Segmented from './Segmented';
import TeamMark from './TeamMark';
import { teamStyle } from './teamPalette';
import { marketScoreShape } from './marketScoreShape';
import type { CSSProperties } from 'react';
import AvailabilityImpact from './AvailabilityImpact';
import type { AvailabilityImpactFields } from './AvailabilityImpact';
import { fetchSnapshot } from "./snapshotCache";
import type { QbSelection } from "./forecastTypes";
import { TEAM_NAMES } from "./teams";
import { probability, MODEL_LABELS } from "./predictionModels";
import type { Model, PredictionFields } from "./predictionModels";

import { useCallback, useEffect, useRef, useState } from "react";
import SameGamePicks from "./SameGamePicks";
import MatchupProjections from "./MatchupProjections";
import LiveMatchupPanel from "./LiveMatchupPanel";
import "./MatchupReport.css";
import draftkingsLogo from "./assets/draftkings.png";

export type Matchup = PredictionFields & AvailabilityImpactFields & {
  game_id: string;
  season: number;
  week: number;
  game_date: string;
  kickoff?: string;
  home_team: string;
  away_team: string;
  home_qb_selection?: QbSelection;
  away_qb_selection?: QbSelection;
  home_projected_qb_name?: string | null;
  away_projected_qb_name?: string | null;
};

type GameOdds = {
  bookmaker: string;
  last_update: string | null;
  commence_time: string;
  home_moneyline: number | null;
  away_moneyline: number | null;
  home_spread: number | null;
  away_spread: number | null;
  over_under: number | null;
};

type OddsData = {
  games: Record<string, GameOdds>;
};

type Tab = "overview" | "odds" | "periods" | "same-game";

type Props = {
  game: Matchup;
  model: Model;
  archived?: boolean;
  onClose: () => void;
};

const pct = (value: number) =>
  `${(value * 100).toFixed(1)}%`;

const oddsText = (value: number | null | undefined) => {
  if (value == null) return "—";
  return value > 0 ? `+${value}` : String(value);
};

export default function MatchupModal({
  game,
  model,
  archived = false,
  onClose,
}: Props) {
  const [tab, setTab] = useState<Tab>("overview");
  const [odds, setOdds] = useState<GameOdds | null>(null);
  const [oddsLoading, setOddsLoading] = useState(true);

  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const close = useCallback(() => {
    if (closeTimer.current !== null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {onClose(); return;}
    setClosing(true);
    closeTimer.current = window.setTimeout(onClose, 180);
  }, [onClose]);
  useEffect(() => () => {if(closeTimer.current !== null) window.clearTimeout(closeTimer.current);}, []);
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => {
    const prior = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.querySelector<HTMLButtonElement>('.ic-close')?.focus();
    return () => {document.body.style.overflow = previousOverflow; queueMicrotask(() => prior?.isConnected && prior.focus());};
  }, []);

  // close with escape; trap keyboard focus inside the report.
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "Tab") {
        const controls = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input, select, summary, [tabindex="0"]') ?? [])].filter(e => e.tabIndex >= 0 && e.getClientRects().length > 0);
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {event.preventDefault(); last?.focus();}
        if (!event.shiftKey && document.activeElement === last) {event.preventDefault(); first?.focus();}
      }
    };

    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("keydown", handleKey);
    };
  }, [close]);

  // load odds snapshot
  useEffect(() => {
    let active = true;
    if (archived) return;

    fetchSnapshot(`${import.meta.env.BASE_URL}odds.json`)
      .then((response) => {
        if (!response.ok) throw new Error("Odds unavailable");
        return response.json();
      })
      .then((data: OddsData) => {
        if (active) {
          setOdds(data.games?.[game.game_id] ?? null);
        }
      })
      .catch(() => {
        if (active) setOdds(null);
      })
      .finally(() => {
        if (active) setOddsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [game.game_id, archived]);

  const home = probability(game, model);

  const away = 1 - home;

  const winner =
    home >= 0.5 ? game.home_team : game.away_team;

  const winnerProbability = Math.max(home, away);

  const gameDate = new Date(
    `${game.game_date}T12:00:00`
  ).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div
      className={`ic-overlay${closing ? " is-closing" : ""}`}
      onMouseDown={close}
    >
      <section
        ref={dialog}
        className="ic-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`${game.away_team} at ${game.home_team} matchup`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="ic-header">
          <div>
            <div className="ic-eyebrow">
              INTERCEPTED / MATCHUP ANALYSIS
            </div>
            <div className="ic-date">{gameDate}</div>
          </div>

          <button
            type="button"
            className="ic-close"
            onClick={close}
            aria-label="Close matchup"
          >
            ×
          </button>
        </div>

        
<div className="ic-teams">
  <div className="ic-summary-art" aria-hidden="true">
    {[game.away_team, game.home_team].map(team => (
      <div className="ic-summary-mark" key={team} style={{
        ...teamStyle(team),
        '--summary-mark-scale': matchupWatermarkScale(team),
      } as CSSProperties}>
        <b>{team}</b>
        <img src={teamLogo(team)} alt="" />
      </div>
    ))}
  </div>
  <div className="ic-team ic-team-away">
    <div className="ic-team-info">
      <div className="ic-abbr">{game.away_team}</div>
      <div className="ic-team-name">
        {TEAM_NAMES[game.away_team] ?? game.away_team}
      </div>
      <div className="ic-qb">
        {game.away_projected_qb_name ?? "QB unavailable"}
      </div>
    </div>

    <img
      src={teamLogo(game.away_team)}
      alt={`${TEAM_NAMES[game.away_team] ?? game.away_team} logo`}
      className="ic-team-logo"
    />
  </div>

  <span className="ic-at">@</span>

  <div className="ic-team ic-team-home">
    <img
      src={teamLogo(game.home_team)}
      alt={`${TEAM_NAMES[game.home_team] ?? game.home_team} logo`}
      className="ic-team-logo"
    />

    <div className="ic-team-info">
      <div className="ic-abbr">{game.home_team}</div>
      <div className="ic-team-name">
        {TEAM_NAMES[game.home_team] ?? game.home_team}
      </div>
      <div className="ic-qb">
        {game.home_projected_qb_name ?? "QB unavailable"}
      </div>
    </div>
  </div>
</div>

{(['away','home'] as const).map(side=>game[`${side}_qb_selection`]?.ngs_coverage_note && <p className="qb-coverage-note ic-coverage-note" key={side}><strong>{game[`${side}_team`]} tracking inputs</strong><span>{game[`${side}_qb_selection`]?.ngs_coverage_note}</span></p>)}


        <div className="ic-probs">
          <div className={away > home ? "ic-highlight" : ""}>
            {pct(away)}
            <span>AWAY</span>
          </div>

          <span className="ic-probs-label">{archived ? "ARCHIVED" : "PREGAME"} WIN PROBABILITY</span>

          <div className={home >= away ? "ic-highlight" : ""}>
            {pct(home)}
            <span>HOME</span>
          </div>
        </div>

        <div className="ic-bar" role="img" style={{background: home >= away ? '#80d5ff' : '#53768b'}} aria-label={`${archived ? "Archived" : "Pregame"} win probability: ${game.away_team} ${pct(away)}, ${game.home_team} ${pct(home)}`}>
          <div style={{ width: `${away * 100}%`, background: away > home ? '#80d5ff' : '#53768b' }} />
        </div>

        <div className="ic-winner">
          <span>Projected winner</span>
          <strong>
            {TEAM_NAMES[winner] ?? winner} · {pct(winnerProbability)}
          </strong>
        </div>

        {!archived && <LiveMatchupPanel key={game.game_id} game={game}/> }

        <Segmented className="ic-tabs" role="tablist" aria-label="Matchup details" onKeyDown={event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)')];
          const index = tabs.indexOf(document.activeElement as HTMLButtonElement);
          const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
          event.preventDefault(); tabs[next]?.focus(); tabs[next]?.click();
        }}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "overview"}
            className={tab === "overview" ? "ic-active" : ""}
            onClick={() => setTab("overview")}
          >
            Projections
          </button>
          <button type="button" role="tab" aria-selected={tab === "same-game"} onClick={() => setTab("same-game")}>Same-game picks</button>
          <button type="button" role="tab" aria-selected={tab === "periods"} className={tab === "periods" ? "ic-active" : ""} onClick={() => setTab("periods")}>Quarter & half</button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "odds"}
            className={tab === "odds" ? "ic-active" : ""}
            disabled={archived}
            onClick={() => setTab("odds")}
          >
            Vegas Odds
          </button>

        </Segmented>

        <div className="ic-content" role="tabpanel">
          {archived && <p className="ic-footnote">Archived prediction. Research is shown only when a saved pregame snapshot exists for this week; current sportsbook lines are excluded.</p>}
          {tab === "same-game" && <SameGamePicks key={game.game_id} gameId={game.game_id} season={game.season} week={game.week}/>}
          {tab === "overview" && <AvailabilityImpact game={game} model={model}/>}
          {(tab === "overview" || tab === "periods") && <MatchupProjections game={game} mode={tab === "periods" ? "periods" : "forecasts"}/>}
          {tab === "overview" && <details className="mr-method ic-model-details"><summary>Compare saved winner models</summary>{(["v5_qb_plus", "v5_boosted", "v4_a", "v4_qb_plus"] as Model[]).map(option => {
            const p = game[("home_win_prob_" + option) as keyof Matchup];
            return typeof p === "number" ? <div className="ic-row" key={option}><span>{MODEL_LABELS[option]}</span><strong>{game.home_team} {pct(p)} · {game.away_team} {pct(1 - p)}</strong></div> : null;
          })}</details>}

          {tab === "odds" && (
            <>
              {oddsLoading ? (
                <div className="ic-empty">Loading odds...</div>
              ) : odds ? (
                <>
                  <div className="ic-odds-heading">
  <h3>Sportsbook lines</h3>

  {odds.bookmaker.toLowerCase() === "draftkings" ? (
    <img
      src={draftkingsLogo}
      alt="DraftKings"
      className="ic-sportsbook-logo"
    />
  ) : (
    <span>{odds.bookmaker}</span>
  )}
</div>

                  <div className="market-board">
                    <div className="market-board-row"><span>TEAM</span><span>MONEYLINE</span><span>SPREAD</span></div>
                    {(['away','home'] as const).map(side=><div className="market-board-row" key={side} style={teamStyle(game[`${side}_team`]) as CSSProperties}>
                      <div><TeamMark team={game[`${side}_team`]}/></div><strong>{oddsText(odds[`${side}_moneyline`])}</strong><strong>{oddsText(odds[`${side}_spread`])}</strong>
                    </div>)}
                    <div className="market-total"><span>Combined scoring line · Over / Under</span><b>{odds.over_under ?? '—'}</b></div>
                  </div>
                  <section className="market-reading"><p className="ic-eyebrow">BETWEEN THE LINES</p><h4>The shape of the game</h4>
                    {(() => {const shape=marketScoreShape(odds.over_under,odds.away_spread,odds.home_spread);return shape?<p>The saved spread and total translate to <strong>{game.away_team} {shape.away.toFixed(1)} · {game.home_team} {shape.home.toFixed(1)}</strong> in implied team points. That is the scoring split built into these lines, not an exact score forecast. Compare it with the scoring outlook in Projections to see how the two views frame this matchup.</p>:<p>The moneyline prices the outright winner; the spread sets the scoring margin to beat; the total sets the combined scoring threshold. Read them together to separate who is favored from how the game is priced.</p>;})()}
                  </section>

                  <p className="ic-footnote">
                    Odds from {odds.bookmaker}. Last updated:{" "}
                    {odds.last_update
                      ? new Date(odds.last_update).toLocaleString()
                      : "Unavailable"}.
                    This is a saved snapshot, not a live feed.
                  </p>
                </>
              ) : (
                <div className="ic-empty">
                  No sportsbook odds are available for this matchup.
                </div>
              )}
            </>
          )}

        </div>

        <div className="ic-bottom">
          Statistical forecasts are estimates, not guarantees.
          Projected starters and sportsbook lines may change.
        </div>
      </section>
    </div>
  );
}
