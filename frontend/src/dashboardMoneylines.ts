import type { Quote } from './projectionMarkets.ts';
import { isPrice } from './sportsbookQuotes.ts';

export const SNAPSHOT_BOOKS = {
  draftkings: 'DraftKings', fanduel: 'FanDuel', betmgm: 'BetMGM', betrivers: 'BetRivers',
} as const;

type Book = keyof typeof SNAPSHOT_BOOKS;
type Side = 'away' | 'home';

export function dashboardMoneylines(base: Quote) {
  const rows = (Object.keys(SNAPSHOT_BOOKS) as Book[]).map(book => {
    const quote = base.by_book?.[book] ?? (base.bookmaker === SNAPSHOT_BOOKS[book] ? base : undefined);
    const price = (side: Side) => {
      const value = quote?.[`${side}_moneyline`];
      return isPrice(value) ? value : null;
    };
    return { book, away: price('away'), home: price('home'), updated: quote?.moneyline_last_update ?? quote?.last_update ?? null };
  });
  const best = (side: Side) => {
    const prices = rows.flatMap(row => row[side] ?? []);
    return prices.length > 1 ? Math.max(...prices) : null;
  };
  return { rows, bestAway: best('away'), bestHome: best('home') };
}
