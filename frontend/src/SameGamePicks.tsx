import {useState} from 'react';
import {useForecastInsights} from './forecastInsightsStore';
import {sameGameBoardStale, useSameGame} from './sameGameBoard';
import type {Board} from './sameGameBoard';
import Segmented from './Segmented';
import InterfaceIcon from './InterfaceIcon';
import ParlayLegs from './ParlayLegs';
import {sameGameSignal} from './sameGameSignal';
import './SameGamePicks.css';

const statusLabels = {pending:'Pending', hit:'All legs hit', miss:'Did not hit', incomplete:'Stats incomplete', cancelled:'Cancelled', push:'Tied game · team win void'};
const marketLabels = {
  team_win:'Team win', receptions:'Receptions', scoring_tds:'Anytime touchdown',
  rushing_tds:'Rushing touchdown', receiving_tds:'Receiving touchdown', passing_tds:'Passing touchdowns',
  attempts:'Passing attempts', passing_yards:'Passing yards', rushing_yards:'Rushing yards', receiving_yards:'Receiving yards',
};
const pct = (p:number) => `${(p * 100).toFixed(1)}%`;

export function SameGameBadge({board}: {board?:Board}) {
  const {now} = useForecastInsights();
  if (!board) return null;
  const started = now >= Date.parse(board.kickoff);
  const expired = sameGameBoardStale(board, now);
  const option = board.options['2']?.[0];
  const {color, label} = started ? {color:'archived', label:'SGP archived'} : sameGameSignal(expired ? undefined : option?.lower);
  const reason = expired ? 'Pregame player projections have aged out.' : option
    ? `${pct(option.lower)}–${pct(option.upper)} all-hit model bounds for the leading two-leg combo.` : board.reason;
  const description = `${label} · ${reason}`;
  return <span className={`sgp-badge sgp-${color}`} title={description}>
    <InterfaceIcon name="poker-chips" size={25}/><span className="sgp-status-text">{description}</span>
  </span>;
}

export default function SameGamePicks({season, week, gameId}: {season:number; week:number; gameId:string}) {
  const board = useSameGame(season,week)?.[gameId];
  const {now} = useForecastInsights();
  const [count,setCount] = useState(2);
  const [market,setMarket] = useState('');
  const counts = Object.keys(board?.options ?? {}).map(Number).sort((a,b) => a-b);
  const activeCount = counts.includes(count) ? count : counts[0];
  const marketOptions = board?.market_options?.[activeCount];
  const focused = marketOptions?.[market];
  const options = focused ? [focused] : board?.options[activeCount] ?? [];
  const hasTeamWin = options.some(option => option.legs.some(leg => leg.stat === 'team_win'));
  return <section className="sgp-panel" aria-label="Same-game picks">
    <header><div><h3>Same-game picks</h3><p>The strongest lower all-hit bound appears first, followed by alternate markets and lines.</p></div><SameGameBadge board={board}/></header>
    {!board ? <p className="sgp-muted">No saved same-game board for this matchup.</p> : <>
      {sameGameBoardStale(board,now) ? <p className="sgp-muted">Pregame projections have aged out. The saved options are shown for reference.</p>
        : !board.options['2'] && <p className="sgp-muted">{board.reason}</p>}
      {board.options['2'] && <>
        <div className="sgp-controls">
          <Segmented className="sgp-count" role="group" aria-label="Same-game leg count">
            {counts.map(n => <button key={n} type="button" aria-pressed={activeCount===n} onClick={() => setCount(n)}>{n} legs</button>)}
          </Segmented>
          {marketOptions && <select aria-label="Same-game market focus" value={focused ? market : ''} onChange={event => setMarket(event.target.value)}>
            <option value="">All markets</option>
            {Object.entries(marketLabels).filter(([stat]) => marketOptions[stat]).map(([stat, label]) => <option key={stat} value={stat}>{label}</option>)}
          </select>}
        </div>
        <p className="sgp-muted">Chip color uses the leading two-leg option’s lower bound. Green starts at 80%, amber at 70%, and red is below 70% or has no available combo. Longer combinations have their own bounds.</p>
        <div className="sgp-options">{options.map((option,index) => <article key={option.legs.map(leg => `${leg.player_id}/${leg.stat}/${leg.threshold}`).join(':')}>
          <header><h4>{focused ? `Best with ${marketLabels[market as keyof typeof marketLabels].toLowerCase()}` : `Option ${index+1}${index===0?' · Best model':''}`}</h4><strong>{pct(option.lower)}–{pct(option.upper)}</strong></header>
          <small>All-hit bounds given model probabilities</small>
          <ParlayLegs legs={option.legs.map(leg => ({id:leg.player_id,context:leg.stat === 'team_win' ? undefined : leg.team,name:leg.name,market:leg.label,probability:leg.probability,actual:leg.actual}))}/>
          <small className="sgp-result">{statusLabels[option.result]}</small>
        </article>)}</div>
        {hasTeamWin && <p className="sgp-muted">Team wins use Updated QB+. A tied game voids bundles with a team-win leg for tracking.</p>}
        <p className="sgp-muted">Player estimates assume those players appear. Bounds allow for dependence between legs and rely on the individual model probabilities. A 0% lower bound means the inputs alone provide no positive floor.</p>
      </>}
    </>}
  </section>;
}
