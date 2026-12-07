import { teamLogo } from './teamLogo';
import { useAnimatedNumber } from './useAnimatedNumber';
import { availableModels, probability, MODEL_LABELS } from './predictionModels';
import type { Model } from './predictionModels';
import type { Game } from './forecastTypes';
import { TEAM_NAMES } from './teams';
import {SameGameBadge} from './SameGamePicks';
import {useSameGame} from './sameGameBoard';
import ProbabilityWheel from './ProbabilityWheel';
import { useEffect, useState } from 'react';
import { fetchSnapshot } from './snapshotCache';
import { gameScheduleLabel, venueConditions } from './gameSchedule';
import type { ScheduleSnapshot } from './gameSchedule';
import { useForecastInsights } from './forecastInsightsStore';
import { usePageActive } from './pageActivity';

const SCHEDULE_REFRESH_MS = 5 * 60_000;

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;
const qbStatus = (status?: string) => status === 'reported_expected' ? 'Expected starter' : status === 'confirmed' ? 'Confirmed starter' : status === 'injury_projected' ? 'Projected replacement' : status === 'unavailable' ? 'Unavailable · replacement unresolved' : null;
function Chance({ chance, active, winner }: { chance: number; active: boolean; winner: string }) {
  const shown = useAnimatedNumber(chance * 100) ?? chance * 100;
  return <span className="ud-game-probability" aria-hidden="true"><span><small>{winner} PICK</small><b style={{fontVariantNumeric:'tabular-nums'}}>{shown.toFixed(1)}%</b></span><span className="ud-chance-track"><span className={active ? 'ud-selected-fill' : ''} style={{width:`${shown}%`}}/></span></span>;
}
function Result({ game, winner }: { game: Game; winner: string }) {
  const result = game.result;
  if (result?.status !== 'final' || result.home_score === null || result.away_score === null) return <span className="ud-result">{result?.status ?? 'Pending'}</span>;
  const tie = result.home_score === result.away_score;
  const correct = winner === (result.home_score > result.away_score ? game.home_team : game.away_team);
  return <span className={`ud-result ${tie ? '' : correct ? 'is-correct' : 'is-incorrect'}`}>{result.away_score}–{result.home_score} · {tie ? 'Tie' : correct ? 'Correct' : 'Incorrect'}</span>;
}
export default function WeeklyMatchups({ games, focusedGame, model, archived, onFocus, onAnalysis }: {
  games: Game[]; focusedGame: Game | null; model: Model; archived: boolean;
  onFocus: (id: string) => void; onAnalysis: (game: Game) => void;
}) {
  const { now } = useForecastInsights();
  const pageActive = usePageActive();
  const [schedule, setSchedule] = useState<ScheduleSnapshot | null>(null);
  const season = games[0]?.season;
  const week = games[0]?.week;
  const boards = useSameGame(season, week);
  useEffect(() => {
    if (archived || !pageActive || !season || !week) return;
    const controller = new AbortController();
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const response = await fetchSnapshot(`${import.meta.env.BASE_URL}game_schedule.json`, { signal: controller.signal });
        const result: ScheduleSnapshot = await response.json();
        if (!controller.signal.aborted && result.season === season && result.week === week && result.games) setSchedule(result);
      } catch {
        // Keep the last matching schedule. Its forecast still expires at the freshness deadline or kickoff.
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, SCHEDULE_REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [archived, pageActive, season, week]);
  const scheduleGames = !archived && schedule?.season === season && schedule.week === week ? schedule.games : {};
  const focusedProbability = focusedGame ? probability(focusedGame, model) : .5;
  const focusedWinner = focusedGame && (focusedProbability >= .5 ? focusedGame.home_team : focusedGame.away_team);
  const awayQBStatus = qbStatus(focusedGame?.away_qb_selection?.status);
  const homeQBStatus = qbStatus(focusedGame?.home_qb_selection?.status);
  const savedModels = focusedGame ? availableModels([focusedGame], true) : [];
  const agreeing = focusedGame ? savedModels.filter(m => (probability(focusedGame, m) >= .5 ? focusedGame.home_team : focusedGame.away_team) === focusedWinner).length : 0;
  return <div className="ud-matchup-grid">
    <section className="ud-panel ud-slate" aria-label="Weekly matchup list">
      <div className="ud-panel-heading"><div><h3>The Slate</h3><p>{games.length} matchups · {archived ? 'Saved pregame forecasts' : MODEL_LABELS[model]}</p></div><span>WIN PROBABILITY</span></div>
      <div className="ud-game-list">
        {games.map(game => {
          const home = probability(game, model), winner = home >= .5 ? game.home_team : game.away_team;
          const chance = Math.max(home, 1 - home), active = game.game_id === focusedGame?.game_id;
          const entry = scheduleGames[game.game_id];
          const matched = entry?.home_team === game.home_team && entry.away_team === game.away_team ? entry : undefined;
          const scheduleLabel = gameScheduleLabel(game, matched);
          const venue = matched?.venue;
          const venueName = venue?.name ?? game.venue;
          const place = [venue?.city, venue?.state ?? (venue?.country === 'USA' ? undefined : venue?.country)].filter(Boolean).join(', ');
          const conditions = matched ? venueConditions(matched, now) : null;
          const neutral = venue?.neutral || game.neutral_site;
          const venueId = `venue-${game.game_id}`;
          const board = boards?.[game.game_id];
          return <button type="button" key={game.game_id} className={`ud-game${active ? ' is-selected' : ''}${board ? ' sgp-has-badge' : ''}${venueName ? ' ud-game-with-venue' : ''}`} aria-pressed={active}
            onClick={() => onFocus(game.game_id)} aria-label={`${game.away_team} at ${game.home_team}. ${archived ? '' : `${scheduleLabel}. `}${winner} pick, ${pct(chance)}. Select matchup.`} aria-describedby={[venueName && venueId, board && `sgp-${game.game_id}`].filter(Boolean).join(' ') || undefined}>
            <span className="ud-game-matchup"><span className="ud-game-teams"><img src={teamLogo(game.away_team)} alt=""/><b>{game.away_team}</b><i>at</i><img src={teamLogo(game.home_team)} alt=""/><b>{game.home_team}</b></span>
              <span className="ud-game-date" title={archived ? undefined : 'Kickoff in Central Time. U.S. broadcast listings; regional availability varies.'}>{archived ? <>{new Date(`${game.game_date}T12:00:00`).toLocaleDateString('en-US', {weekday:'short',month:'short',day:'numeric'})}<Result game={game} winner={winner}/></> : scheduleLabel}</span>
            </span>
            {venueName && <span className="ud-game-venue" id={venueId}>
              <strong>{venueName}</strong>
              {(place || neutral) && <span>{[place, neutral && 'Neutral site'].filter(Boolean).join(' · ')}</span>}
              {conditions && <span>{conditions}</span>}
            </span>}
            {board && <span className="ud-game-board" id={`sgp-${game.game_id}`}><SameGameBadge board={board}/></span>}
            <Chance chance={chance} active={active} winner={winner}/>
          </button>;
        })}
      </div>
    </section>
    {focusedGame && <section className="ud-panel ud-focus" aria-label="Selected matchup analysis">
      <div className="ud-panel-heading"><div><span className="ud-eyebrow">MATCHUP FOCUS</span><h3>{focusedGame.away_team} at {focusedGame.home_team}</h3><p>Week {focusedGame.week} · {MODEL_LABELS[model]}</p></div></div>
      <div className="ud-focus-hero">
        <ProbabilityWheel awayTeam={focusedGame.away_team} homeTeam={focusedGame.home_team} homeProb={focusedProbability}/>
        <p className="ud-projected-winner">Projected winner <strong>{focusedWinner ? TEAM_NAMES[focusedWinner] ?? focusedWinner : '—'}</strong></p>
      </div>
      <section className="ud-matchup-agreement" aria-labelledby="ud-matchup-agreement-title">
        <header><h4 id="ud-matchup-agreement-title">Model Agreement</h4><span>{agreeing} / {savedModels.length} pick {focusedWinner}</span></header>
        <div className="ud-model-votes">
          {savedModels.map(savedModel => {
            const home = probability(focusedGame, savedModel);
            const pick = home >= .5 ? focusedGame.home_team : focusedGame.away_team;
            return <div className={`ud-model-vote${savedModel === model ? ' is-active' : ''}`} key={savedModel}>
              <span>{MODEL_LABELS[savedModel]}</span>
              <strong><img src={teamLogo(pick)} alt="" />{pick}</strong>
              <span>{pct(Math.max(home, 1 - home))}</span>
            </div>;
          })}
        </div>
      </section>
      <div className="ud-projected-qbs"><div><span>{focusedGame.away_team} projected QB</span><strong>{focusedGame.away_projected_qb_name ?? 'QB TBD'}</strong>{awayQBStatus && <small>{awayQBStatus}</small>}</div><div><span>{focusedGame.home_team} projected QB</span><strong>{focusedGame.home_projected_qb_name ?? 'QB TBD'}</strong>{homeQBStatus && <small>{homeQBStatus}</small>}</div></div>
      {(['away','home'] as const).map(side=>focusedGame[`${side}_qb_selection`]?.ngs_coverage_note&&<p className="qb-coverage-note ud-coverage-note" key={side}><strong>{focusedGame[`${side}_team`]} tracking inputs</strong><span>{focusedGame[`${side}_qb_selection`]?.ngs_coverage_note}</span></p>)}
      <button type="button" className="ud-details-button" onClick={() => onAnalysis(focusedGame)}>Full matchup analysis</button>
    </section>}
  </div>;
}
