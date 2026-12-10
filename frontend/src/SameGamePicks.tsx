import {useEffect, useState} from 'react';
import {fetchSnapshot} from './snapshotCache';
import {american} from './sportsbookQuotes';
import type {QuoteFeeds} from './sportsbookQuotes';
import {SNAPSHOT_BOOKS} from './dashboardMoneylines';
import {bestPricedBundle, regularParlayEstimate, sameGameBookQuote} from './sameGameBookQuote';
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
const dollars = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'});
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
  const [stake,setStake] = useState('1');
  const [book,setBook] = useState<keyof typeof SNAPSHOT_BOOKS>('draftkings');
  const [feeds,setFeeds] = useState<QuoteFeeds>({games:null,props:null});
  const [quotesLoading,setQuotesLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const read = async (file: string) => (await fetchSnapshot(`${import.meta.env.BASE_URL}${file}`, {signal:controller.signal})).json();
    Promise.allSettled([read('odds.json'),read('player_props.json')]).then(([games,props]) => {
      if (controller.signal.aborted) return;
      setFeeds({games: games.status === 'fulfilled' ? games.value : null, props: props.status === 'fulfilled' ? props.value : null});
      setQuotesLoading(false);
    });
    return () => controller.abort();
  },[]);
  const counts = Object.keys(board?.options ?? {}).map(Number).sort((a,b) => a-b);
  const activeCount = counts.includes(count) ? count : counts[0];
  const marketOptions = board?.market_options?.[activeCount];
  const focused = marketOptions?.[market];
  const options = focused ? [focused] : board?.options[activeCount] ?? [];
  const hasTeamWin = options.some(option => option.legs.some(leg => leg.stat === 'team_win'));
  const receiverLines = board?.receiver_lines ?? [];
  const propSavedAt = Date.parse(feeds.props?.games[gameId]?.observed_at ?? '');
  const propStamp = Number.isFinite(propSavedAt) && propSavedAt <= now
    ? new Date(propSavedAt).toLocaleString('en-US', {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}) : null;
  const bookQuote = (quote: ReturnType<typeof sameGameBookQuote>) => {
    if (quotesLoading) return {price:'Loading…'};
    if (!quote) return {price:'No saved quote'};
    const stale = now - Date.parse(quote.updated) > 24 * 3600000;
    return {
      price:american(quote.odds),
      detail:stale ? 'Older than 24h' : undefined,
      title:`Saved ${new Date(quote.saved).toLocaleString()} · Quote updated ${new Date(quote.updated).toLocaleString()}`,
    };
  };
  const stakeValue = /^\d+(?:\.\d{1,2})?$/.test(stake) || /^\.\d{1,2}$/.test(stake) ? Number(stake) : 0;
  const renderOption = (option: (typeof options)[number], index: number) => {
    const quotes = option.legs.map(leg => !compact && board
      ? sameGameBookQuote(leg, gameId, board.kickoff, book, feeds, now) : null);
    const estimate = regularParlayEstimate(quotes, stakeValue);
    return (
    <article key={option.legs.map(leg => `${leg.player_id}/${leg.stat}/${leg.threshold}`).join(':')}>
      <header>
        <h4>{focused ? `Best with ${marketLabels[market as keyof typeof marketLabels].toLowerCase()}` : index === 0 ? 'Top bundle' : `Option ${index + 1}`}</h4>
        <strong>{pct(option.lower)}–{pct(option.upper)}</strong>
      </header>
      <small>All-hit model bounds</small>
      <ParlayLegs legs={option.legs.map((leg, i) => ({id:`${leg.player_id}/${leg.stat}/${leg.threshold}`,context:leg.stat === 'team_win' ? undefined : leg.team,name:leg.name,market:leg.label,probability:leg.probability,actual:leg.actual,quote:compact ? undefined : bookQuote(quotes[i])}))}/>
      {!compact && <div className="sgp-estimate" aria-live="polite">
        {estimate ? <>
          <small>Regular-parlay estimate if all legs hit</small>
          <strong>{dollars.format(estimate.returned)} return</strong>
          <small>{dollars.format(estimate.profit)} profit</small>
        </> : <small>{quotesLoading ? 'Loading saved odds…' : stakeValue <= 0 ? 'Enter a positive stake in dollars and cents.' : 'Estimate needs a saved price for every leg from this book.'}</small>}
      </div>}
      <small className="sgp-result">{statusLabels[option.result]}</small>
    </article>);
  };
  const byBook = compact ? (Object.keys(SNAPSHOT_BOOKS) as (keyof typeof SNAPSHOT_BOOKS)[]).map(key => ({
    key,
    pick: board && !sameGameBoardStale(board, now) && board.forecast_at && Date.parse(board.forecast_at) <= now
      ? bestPricedBundle(options.filter(option => option.result === 'pending'), option =>
          option.legs.map(leg => sameGameBookQuote(leg, gameId, board.kickoff, key, feeds, now)), stakeValue, now)
      : null,
  })) : [];
  return <section className={`sgp-panel${compact ? ' sgp-compact' : ''}`} aria-label={compact ? "Bet of the Game" : "Same-game picks"}>
    <header><h3>{compact ? "Bet of the Game" : "Same-game picks"}</h3><SameGameBadge board={board}/></header>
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
          {!compact && <label><span>Sportsbook</span><select aria-label="Sportsbook" value={book} onChange={event => setBook(event.target.value as keyof typeof SNAPSHOT_BOOKS)}>
            {Object.entries(SNAPSHOT_BOOKS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select></label>}
          <label><span>Stake ($)</span><input aria-label="Stake in dollars" inputMode="decimal" value={stake} maxLength={12} onChange={event => setStake(event.target.value)} /></label>
        </div>
        <p className="sgp-muted">{propStamp ? `Props saved ${propStamp}. ` : ''}{compact ? 'Top model-ranked bundle with fresh prices from each book. ' : ''}Returns use regular-parlay math. Actual SGP odds, boosts and bonuses vary by sportsbook.</p>
        {compact ? <>
          <div className="sgp-book-results">
            {byBook.map(({key, pick}) => <article key={key}>
              <header><h4>{SNAPSHOT_BOOKS[key]}</h4>{pick && <strong>{pct(pick.option.lower)}–{pct(pick.option.upper)}</strong>}</header>
              {pick ? <>
                <ParlayLegs legs={pick.option.legs.map((leg, i) => ({
                  id:`${leg.player_id}/${leg.stat}/${leg.threshold}`,context:leg.team,name:leg.name,market:leg.label,probability:leg.probability,quote:bookQuote(pick.quotes[i]),
                }))}/>
                <div className="sgp-estimate" aria-live="polite"><small>{dollars.format(stakeValue)} hypothetical stake</small>
                  <strong>{dollars.format(pick.estimate.returned)} return</strong><small>{dollars.format(pick.estimate.profit)} profit</small>
                </div>
              </> : <small>{quotesLoading ? 'Loading saved odds…' : stakeValue <= 0 ? 'Enter a positive stake.' : 'No fully priced bundle with fresh quotes.'}</small>}
            </article>)}
          </div>
          {!byBook.some(book => book.pick) && options.length > 0 && <details className="sgp-details">
            <summary>Top model bundle (unpriced)</summary>
            <div className="sgp-options">{options.slice(0,1).map(renderOption)}</div>
          </details>}
        </> : <div className="sgp-options">{options.map(renderOption)}</div>}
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
