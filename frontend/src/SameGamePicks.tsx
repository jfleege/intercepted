import {useState} from 'react';
import {useForecastInsights} from './forecastInsightsStore';
import {sameGameBoardStale, useSameGame} from './sameGameBoard';
import type {Board} from './sameGameBoard';
import InterfaceIcon from './InterfaceIcon';
import TeamMark from './TeamMark';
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

export default function SameGamePicks({season, week, gameId, compact = false}: {season:number; week:number; gameId:string; compact?:boolean}) {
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
  const receiverLines = board?.receiver_lines ?? [];
  const renderOption = (option: (typeof options)[number], index: number) =>
    <article key={option.legs.map(leg => `${leg.player_id}/${leg.stat}/${leg.threshold}`).join(':')}>
      <header>
        <h4>{focused ? `Best with ${marketLabels[market as keyof typeof marketLabels].toLowerCase()}` : index === 0 ? 'Top bundle' : `Option ${index + 1}`}</h4>
        <strong>{pct(option.lower)}–{pct(option.upper)}</strong>
      </header>
      <small>All-hit model bounds</small>
      <ParlayLegs legs={option.legs.map(leg => ({id:leg.player_id,context:leg.stat === 'team_win' ? undefined : leg.team,name:leg.name,market:leg.label,probability:leg.probability,actual:leg.actual}))}/>
      <small className="sgp-result">{statusLabels[option.result]}</small>
    </article>;
  return <section className={`sgp-panel${compact ? ' sgp-compact' : ''}`} aria-label="Same-game picks">
    <header><h3>Same-game picks</h3><SameGameBadge board={board}/></header>
    {!board ? <p className="sgp-muted">No saved same-game board for this matchup.</p> : <>
      {sameGameBoardStale(board,now) ? <p className="sgp-muted">Pregame projections have aged out. The saved options are shown for reference.</p>
        : !counts.length && <p className="sgp-muted">{board.reason}</p>}
      {counts.length > 0 && <>
        <div className="sgp-controls">
          <label><span>Legs</span><select aria-label="Legs" value={activeCount} onChange={event => setCount(Number(event.target.value))}>
            {counts.map(n => <option key={n} value={n}>{n}</option>)}
          </select></label>
          {marketOptions && <label><span>Include market</span><select aria-label="Include market" value={focused ? market : ''} onChange={event => setMarket(event.target.value)}>
            <option value="">All markets</option>
            {Object.entries(marketLabels).filter(([stat]) => marketOptions[stat]).map(([stat, label]) => <option key={stat} value={stat}>{label}</option>)}
          </select></label>}
        </div>
        <div className="sgp-options">{(compact ? options.slice(0,1) : options).map(renderOption)}</div>
        {compact && options.length > 1 && <details className="sgp-details">
          <summary>More bundles</summary>
          <div className="sgp-options">{options.slice(1).map((option, index) => renderOption(option, index + 1))}</div>
        </details>}
        {receiverLines.length > 0 && <div className="sgp-receiver-lines">
          <h4>Receiver lines</h4>
          <table><thead><tr><th scope="col">Player</th><th scope="col">Receptions</th><th scope="col">Receiving yards</th></tr></thead>
            <tbody>{receiverLines.slice(0,3).map(receiver => <tr key={receiver.player_id}>
              <th scope="row"><span className="sgp-receiver-name"><TeamMark team={receiver.team}/>{receiver.name}</span></th>
              <td>{receiver.receptions.length ? receiver.receptions.slice(0,3).map(line => <span key={line}>{line}+</span>) : '—'}</td>
              <td>{receiver.receiving_yards.length ? receiver.receiving_yards.slice(0,3).map(line => <span key={line}>{line}+</span>) : '—'}</td>
            </tr>)}</tbody>
          </table>
        </div>}
        <details className="sgp-details">
          <summary>How to read these picks</summary>
          <p className="sgp-muted">Bundles rank by the lower all-hit bound. Bounds allow for dependence between legs and use individual model probabilities conditional on players appearing. A 0% lower bound means the inputs alone provide no positive floor.</p>
          <p className="sgp-muted">The chip color uses the leading two-leg option’s lower bound. Green starts at 80%, amber at 70%, and red indicates a lower bound below 70% or no available combo.</p>
          {hasTeamWin && <p className="sgp-muted">Team wins use Updated QB+. A tied game voids bundles with a team-win leg for tracking.</p>}
        </details>
      </>}
    </>}
  </section>;
}
