import profiles from './stadiumRenderProfiles.json' with { type: 'json' };
import historical from './historicalStadiumProfiles.json' with { type: 'json' };
import neutral from './neutralStadiumProfiles.json' with { type: 'json' };

function indexByVenue(catalog: Record<string, { venue: string; surface: string }>) {
  return new Map(Object.entries(catalog).map(([slug, { venue, surface }]) => [venue, { slug, surface }]));
}

const byVenue = indexByVenue(profiles);
const historicalByVenue = indexByVenue(historical);
const neutralByVenue = indexByVenue(neutral);

export function stadiumRenderFor(venue: string, season?: number, homeTeam?: string | null) {
  if (season == null) return undefined;
  if (season < 2026) return homeTeam && season >= 2014 ? historicalByVenue.get(venue) : undefined;
  if (!homeTeam) return season === 2026 ? neutralByVenue.get(venue) : undefined;
  // EverBank depicts the 2026 renovation. The Titans move to a new Nissan Stadium in 2027.
  if (season !== 2026 && (venue === 'EverBank Stadium' || venue === 'Nissan Stadium')) return undefined;
  return byVenue.get(venue);
}
