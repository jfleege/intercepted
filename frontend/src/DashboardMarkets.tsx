import InterfaceIcon from './InterfaceIcon';
import { fetchSnapshot } from "./snapshotCache";
import { useEffect, useState } from 'react';
import draftKingsLogo from './assets/draftkings.png';
import fanDuelLogo from './assets/fanduel.png';
import betMgmLogo from './assets/betmgm.png';
import betRiversLogo from './assets/betrivers.png';

type Game = {game_id: string; home_team: string; away_team: string};

import type { Odds } from './projectionMarkets';
import { dashboardMoneylines, SNAPSHOT_BOOKS } from './dashboardMoneylines';
import { american } from './sportsbookQuotes';

const displayPrice = (value: number | null) => value == null ? '—' : american(value);
const savedTime = (value: string | null | undefined) => value && Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})
  : null;
const spread = (value: number | null | undefined) => typeof value !== 'number' || !Number.isFinite(value) ? '—' : value === 0 ? 'PK' : value > 0 ? `+${value}` : String(value);
function BookMark({book}: {book: keyof typeof SNAPSHOT_BOOKS}) {
  const name = SNAPSHOT_BOOKS[book];
  const logo = bookLogos[book];
  return <span className="ud-book-mark">{logo && <img className="ud-book-logo" src={logo} alt={book === "betrivers" ? "" : name} />}{(!logo || book === "betrivers") && name}</span>;
}

const bookLogos: Partial<Record<keyof typeof SNAPSHOT_BOOKS, string>> = {draftkings: draftKingsLogo, fanduel: fanDuelLogo, betmgm: betMgmLogo, betrivers: betRiversLogo};

export default function DashboardMarkets({game}: {game: Game | null}) {
  const [data, setData] = useState<Odds | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    fetchSnapshot(`${import.meta.env.BASE_URL}odds.json`).then(response => {
      if (!response.ok) throw Error('Sportsbook data unavailable');
      return response.json();
    }).then((result: Odds) => { if (active) setData(result); })
      .catch((reason: Error) => { if (active) setError(reason.message); });
    return () => {active=false;};
  }, []);
  const odds = game && data ? data.games[game.game_id] ?? null : null;
  const unavailable = error || (!data ? 'Loading sportsbook data...' : !game ? 'Select a matchup.' : 'No sportsbook odds saved for this matchup.');
  const lastUpdated = savedTime(data?.exported_at);
  const comparison = odds ? dashboardMoneylines(odds) : null;
  return (
    <section className="ud-panel ud-market-panel" aria-label="Selected matchup market snapshot">
      <div className="ud-panel-heading">
        <div>
          <h3>Market Snapshot</h3>
          <p>{game ? `${game.away_team} at ${game.home_team}` : 'Selected matchup'} · {lastUpdated ? `Saved ${lastUpdated}` : 'Saved game lines'}</p>
        </div>
        <div className="ud-market-source">
          {(!odds || /draftkings/i.test(odds.bookmaker)) ? <img className="ud-draftkings-logo" src={draftKingsLogo} alt="DraftKings" /> : <span className="ud-tag">{odds.bookmaker}</span>}
          {odds && <a href="#markets" aria-label="Explore markets">Markets <InterfaceIcon name="external" size="1em"/></a>}
        </div>
      </div>
      <div className="ud-market-body">
        {game && odds ? <dl className="ud-market-lines" aria-label="Saved game lines">
          <div className="ud-market-moneyline">
            <dt>Moneyline</dt>
            <dd><span>{game.away_team}</span> <strong>{displayPrice(odds.away_moneyline)}</strong></dd>
            <dd><span>{game.home_team}</span> <strong>{displayPrice(odds.home_moneyline)}</strong></dd>
          </div>
          <div className="ud-market-spread">
            <dt>Spread</dt>
            <dd><span>{game.away_team}</span> <strong>{spread(odds.away_spread)}</strong></dd>
            <dd><span>{game.home_team}</span> <strong>{spread(odds.home_spread)}</strong></dd>
          </div>
          <div className="ud-market-total">
            <dt>Game total</dt>
            <dd><strong>{typeof odds.over_under === 'number' && Number.isFinite(odds.over_under) ? `O/U ${odds.over_under}` : '—'}</strong></dd>
          </div>
        </dl> : <p className="ud-empty" role="status">{unavailable}</p>}
        {game && comparison && (
          <table className="ud-book-lines" aria-label="Saved sportsbook moneylines">
            <caption>Moneylines by book <span>· Best saved prices highlighted</span></caption>
            <thead><tr><th scope="col">Sportsbook</th><th scope="col">{game.away_team}</th><th scope="col">{game.home_team}</th></tr></thead>
            <tbody>
              {comparison.rows.map(row => (
                <tr key={row.book} title={savedTime(row.updated) ? `Quote updated ${savedTime(row.updated)}` : undefined}>
                  <th scope="row"><BookMark book={row.book} /></th>
                  {([['away', comparison.bestAway], ['home', comparison.bestHome]] as const).map(([side, best]) => (
                    <td key={side} className={best !== null && row[side] === best ? 'ud-best-book-price' : undefined}>
                      {displayPrice(row[side])}
                      {best !== null && row[side] === best && <span className="ud-best-book-label"> Best</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
