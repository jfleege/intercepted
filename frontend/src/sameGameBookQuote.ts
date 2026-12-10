import type { Board } from './sameGameBoard.ts';
import type { Book, Price, QuoteFeeds } from './sportsbookQuotes.ts';
import { isPrice, quoteFor } from './sportsbookQuotes.ts';

const TARGETS: Record<string, string> = {
  team_win:'winner', passing_yards:'passing', rushing_yards:'rushing', receiving_yards:'receiving',
  attempts:'attempts', receptions:'receptions', passing_tds:'passing_td', scoring_tds:'scoring_td',
};

export function sameGameBookQuote(leg: Board['options'][string][number]['legs'][number], gameId: string, kickoff: string, book: Book, feeds: QuoteFeeds, now: number) {
  const target = TARGETS[leg.stat];
  if (!target || (target !== 'winner' && (!Number.isInteger(leg.threshold) || leg.threshold < 1))
    || (target === 'scoring_td' && leg.threshold !== 1)) return null;
  return quoteFor({
    game_id: gameId, team: leg.team, name: leg.name, kickoff, target,
    direction: target === 'winner' ? 'win' : target === 'scoring_td' ? 'yes' : 'over',
    line: target === 'winner' || target === 'scoring_td' ? null : leg.threshold - .5,
  }, book, feeds, now);
}

export function regularParlayEstimate(quotes: readonly (Price | null)[], stake: number) {
  if (quotes.length < 2 || !Number.isFinite(stake) || stake <= 0 || quotes.some(q => !isPrice(q?.odds))) return null;
  const multiplier = quotes.reduce((value, quote) => {
    const odds = quote!.odds;
    return value * (1 + (odds > 0 ? odds / 100 : 100 / -odds));
  }, 1);
  const returned = stake * multiplier;
  return Number.isFinite(returned) ? { returned, profit: returned - stake } : null;
}

type RankedBundle = { lower: number; upper: number };
export function bestPricedBundle<T extends RankedBundle>(options: readonly T[], quotesFor: (option: T) => (Price | null)[], stake: number, now: number) {
  const ranked = [...options].sort((a,b) => b.lower - a.lower || b.upper - a.upper);
  for (const option of ranked) {
    const quotes = quotesFor(option);
    if (quotes.some(quote => !quote || now - Date.parse(quote.updated) > 24 * 3600000)) continue;
    const estimate = regularParlayEstimate(quotes, stake);
    if (estimate) return { option, quotes, estimate };
  }
  return null;
}
