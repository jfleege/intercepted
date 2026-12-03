import profiles from './stadiumRenderProfiles.json' with { type: 'json' };

const byVenue = new Map(Object.entries(profiles).map(([slug, profile]) => [profile.venue, {
  slug, surface: profile.surface,
}]));

export function stadiumRenderFor(venue: string, season?: number, homeTeam?: string | null) {
  if (!homeTeam || season == null || season < 2026) return undefined;
  // EverBank depicts the 2026 renovation. The Titans move to a new Nissan Stadium in 2027.
  if (season !== 2026 && (venue === 'EverBank Stadium' || venue === 'Nissan Stadium')) return undefined;
  return byVenue.get(venue);
}
