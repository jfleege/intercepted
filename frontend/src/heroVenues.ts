type Roof = 'open' | 'canopy' | 'arches' | 'gable' | 'dome' | 'glass' | 'panels' | 'iris';
type Feature = 'end-boards' | 'center-board' | 'halo' | 'ship' | 'pools' | 'tower' | 'end-deck' | 'colonnade' | 'windows';

type Venue = {
  name: string;
  roof: Roof;
  tiers: number;
  corner: number;
  feature: Feature;
};

const venue = (name: string, roof: Roof, tiers: number, corner: number, feature: Feature): Venue =>
  ({ name, roof, tiers, corner, feature });

const metLife = venue('MetLife Stadium', 'open', 3, 38, 'end-boards');
const soFi = venue('SoFi Stadium', 'glass', 4, 58, 'halo');
const oldHighmark = venue('Highmark Stadium (1973)', 'open', 2, 48, 'end-deck');

// Stylized seating and roof silhouettes, based on each venue's recognizable features.
const homeVenues: Readonly<Record<string, Venue>> = {
  ARI: venue('State Farm Stadium', 'panels', 3, 61, 'end-boards'),
  ATL: venue('Mercedes-Benz Stadium', 'iris', 3, 28, 'halo'),
  BAL: venue('M&T Bank Stadium', 'open', 3, 31, 'end-boards'),
  BUF: venue('Highmark Stadium', 'canopy', 3, 50, 'end-boards'),
  CAR: venue('Bank of America Stadium', 'open', 3, 49, 'end-boards'),
  CHI: venue('Soldier Field', 'open', 2, 27, 'colonnade'),
  CIN: venue('Paycor Stadium', 'canopy', 3, 23, 'end-boards'),
  CLE: venue('Huntington Bank Field', 'open', 3, 27, 'end-boards'),
  DAL: venue('AT&T Stadium', 'arches', 4, 40, 'center-board'),
  DEN: venue('Empower Field at Mile High', 'open', 3, 62, 'end-deck'),
  DET: venue('Ford Field', 'panels', 3, 26, 'tower'),
  GB: venue('Lambeau Field', 'open', 3, 28, 'end-deck'),
  HOU: venue('NRG Stadium', 'panels', 3, 31, 'windows'),
  IND: venue('Lucas Oil Stadium', 'gable', 3, 25, 'windows'),
  JAX: venue('EverBank Stadium', 'open', 3, 27, 'pools'),
  KC: venue('GEHA Field at Arrowhead Stadium', 'open', 3, 66, 'end-boards'),
  LA: soFi,
  LAC: soFi,
  LV: venue('Allegiant Stadium', 'glass', 3, 61, 'windows'),
  MIA: venue('Hard Rock Stadium', 'canopy', 3, 38, 'end-boards'),
  MIN: venue('U.S. Bank Stadium', 'gable', 3, 29, 'end-boards'),
  NE: venue('Gillette Stadium', 'open', 3, 32, 'tower'),
  NO: venue('Caesars Superdome', 'dome', 3, 90, 'end-boards'),
  NYG: metLife,
  NYJ: metLife,
  PHI: venue('Lincoln Financial Field', 'canopy', 3, 24, 'end-boards'),
  PIT: venue('Acrisure Stadium', 'open', 2, 28, 'end-deck'),
  SEA: venue('Lumen Field', 'arches', 3, 24, 'end-deck'),
  SF: venue("Levi’s Stadium", 'open', 3, 22, 'tower'),
  TB: venue('Raymond James Stadium', 'open', 3, 30, 'ship'),
  TEN: venue('Nissan Stadium', 'open', 3, 25, 'end-boards'),
  WAS: venue('Northwest Stadium', 'open', 3, 45, 'end-boards'),
};

const tottenham = venue('Tottenham Hotspur Stadium', 'canopy', 3, 42, 'end-deck');
const international: Readonly<Record<string, Venue>> = {
  '2026_01_SF_LA': venue('Melbourne Cricket Ground', 'canopy', 3, 130, 'end-boards'),
  '2026_03_BAL_DAL': venue('Maracanã', 'canopy', 2, 120, 'end-boards'),
  '2026_04_IND_WAS': tottenham,
  '2026_05_PHI_JAX': tottenham,
  '2026_06_HOU_JAX': venue('Wembley Stadium', 'arches', 3, 85, 'end-boards'),
  '2026_07_PIT_NO': venue('Stade de France', 'canopy', 3, 110, 'end-boards'),
  '2026_09_CIN_ATL': venue('Bernabéu Stadium', 'panels', 4, 22, 'halo'),
  '2026_10_NE_DET': venue('Allianz Arena', 'canopy', 3, 67, 'end-boards'),
  '2026_11_MIN_SF': venue('Estadio Banorte', 'canopy', 3, 69, 'end-boards'),
};

const generic = venue('', 'open', 2, 40, 'end-boards');
const venueKey = (name: string) => name.normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();
const venuesByName = new Map(
  [...Object.values(homeVenues), ...Object.values(international), oldHighmark].map(venue => [venueKey(venue.name), venue]),
);
const aliases: Readonly<Record<string, string>> = { LAR: 'LA', WSH: 'WAS', JAC: 'JAX' };

export function heroVenue(game: { game_id: string; season: number; home_team: string; venue?: string; neutral_site?: boolean } | null) {
  if (!game) return { venue: generic, homeLogo: null };
  const team = aliases[game.home_team] ?? game.home_team;
  const neutralVenue = international[game.game_id];
  if (neutralVenue) return { venue: neutralVenue, homeLogo: null };
  const scheduled = game.venue ? venuesByName.get(venueKey(game.venue)) : undefined;
  if (game.neutral_site) {
    return { venue: scheduled ?? { ...generic, name: game.venue || 'Neutral site' }, homeLogo: null };
  }

  const home = team === 'BUF' && game.season < 2026 ? oldHighmark : homeVenues[team];
  const venue = home === oldHighmark ? home : scheduled ?? home;
  return {
    venue: venue ?? { ...generic, name: game.venue ?? '' },
    homeLogo: home ? team : null,
  };
}

export type { Venue };
