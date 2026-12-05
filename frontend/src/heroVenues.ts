type Feature = 'end-boards' | 'center-board' | 'halo' | 'ship' | 'pools' | 'tower' | 'end-deck' | 'colonnade' | 'windows' | 'lighthouse' | 'warehouse' | 'hawks-nest' | 'renovation';

type Venue = {
  name: string;
  decks: readonly [number, number, number, number];
  seats: string;
  corner: number;
  feature: Feature;
};

// Deck counts run clockwise from the far sideline. End zones can have open terraces.
const venue = (name: string, decks: Venue['decks'], corner: number, seats: string, feature: Feature): Venue =>
  ({ name, decks, corner, seats, feature });

const metLife = venue('MetLife Stadium', [3, 3, 3, 3], 38, '#3e536a', 'end-boards');
const soFi = venue('SoFi Stadium', [4, 2, 4, 2], 58, '#345486', 'halo');
const everBank = venue('EverBank Stadium', [3, 1, 3, 2], 27, '#407b7c', 'pools');
const everBank2026 = { ...everBank, decks: [2, 1, 2, 1] as const, feature: 'renovation' as const };
const oldHighmark = venue('Highmark Stadium (1973)', [2, 1, 2, 1], 48, '#44638e', 'end-deck');

// Seating layouts and landmarks, based on each venue's recognizable features.
const homeVenues: Readonly<Record<string, Venue>> = {
  ARI: venue('State Farm Stadium', [3, 2, 3, 2], 61, '#804959', 'end-boards'),
  ATL: venue('Mercedes-Benz Stadium', [3, 4, 3, 3], 28, '#78424c', 'halo'),
  BAL: venue('M&T Bank Stadium', [3, 3, 3, 2], 31, '#654d89', 'end-boards'),
  BUF: venue('Highmark Stadium', [3, 2, 3, 2], 50, '#375f99', 'end-boards'),
  CAR: venue('Bank of America Stadium', [3, 3, 3, 3], 49, '#407b9c', 'end-boards'),
  CHI: venue('Soldier Field', [3, 2, 4, 2], 27, '#40537d', 'colonnade'),
  CIN: venue('Paycor Stadium', [3, 1, 3, 2], 23, '#956044', 'end-boards'),
  CLE: venue('Huntington Bank Field', [3, 2, 3, 3], 27, '#8e523e', 'end-boards'),
  DAL: venue('AT&T Stadium', [4, 3, 4, 3], 40, '#415a75', 'center-board'),
  DEN: venue('Empower Field at Mile High', [3, 2, 3, 2], 62, '#986348', 'end-deck'),
  DET: venue('Ford Field', [3, 2, 3, 1], 26, '#3c719e', 'warehouse'),
  GB: venue('Lambeau Field', [2, 3, 3, 1], 28, '#53785d', 'end-deck'),
  HOU: venue('NRG Stadium', [3, 2, 3, 3], 31, '#445778', 'windows'),
  IND: venue('Lucas Oil Stadium', [3, 2, 3, 2], 25, '#436f9f', 'windows'),
  JAX: everBank,
  KC: venue('GEHA Field at Arrowhead Stadium', [2, 2, 2, 2], 66, '#a84946', 'end-boards'),
  LA: soFi,
  LAC: soFi,
  LV: venue('Allegiant Stadium', [3, 2, 3, 2], 61, '#586272', 'windows'),
  MIA: venue('Hard Rock Stadium', [2, 2, 2, 2], 38, '#478a89', 'end-boards'),
  MIN: venue('U.S. Bank Stadium', [3, 2, 3, 1], 29, '#6a5192', 'end-boards'),
  NE: venue('Gillette Stadium', [3, 2, 3, 1], 32, '#495c80', 'lighthouse'),
  NO: venue('Caesars Superdome', [3, 3, 3, 3], 90, '#87816e', 'end-boards'),
  NYG: metLife,
  NYJ: metLife,
  PHI: venue('Lincoln Financial Field', [3, 2, 3, 2], 24, '#3c6b66', 'end-boards'),
  PIT: venue('Acrisure Stadium', [2, 1, 2, 2], 28, '#a4833b', 'end-deck'),
  SEA: venue('Lumen Field', [3, 1, 3, 2], 24, '#486681', 'hawks-nest'),
  SF: venue("Levi’s Stadium", [3, 1, 3, 2], 22, '#9c514b', 'tower'),
  TB: venue('Raymond James Stadium', [3, 1, 3, 2], 30, '#9c4449', 'ship'),
  TEN: venue('Nissan Stadium', [3, 1, 3, 2], 25, '#587191', 'end-boards'),
  WAS: venue('Northwest Stadium', [3, 2, 3, 3], 45, '#8b5359', 'end-boards'),
};

const tottenham = venue('Tottenham Hotspur Stadium', [3, 2, 3, 1], 42, '#425d89', 'end-deck');
const international: Readonly<Record<string, Venue>> = {
  '2026_01_SF_LA': venue('Melbourne Cricket Ground', [3, 3, 3, 3], 130, '#52797d', 'end-boards'),
  '2026_03_BAL_DAL': venue('Maracanã', [2, 2, 2, 2], 120, '#4e7193', 'end-boards'),
  '2026_04_IND_WAS': tottenham,
  '2026_05_PHI_JAX': tottenham,
  '2026_06_HOU_JAX': venue('Wembley Stadium', [3, 3, 3, 3], 85, '#8b484f', 'end-boards'),
  '2026_07_PIT_NO': venue('Stade de France', [3, 3, 3, 3], 110, '#687892', 'end-boards'),
  '2026_09_CIN_ATL': venue('Bernabéu Stadium', [4, 4, 4, 4], 22, '#587ba9', 'halo'),
  '2026_10_NE_DET': venue('Allianz Arena', [3, 3, 3, 3], 67, '#904d59', 'end-boards'),
  '2026_11_MIN_SF': venue('Estadio Banorte', [3, 3, 3, 3], 69, '#837755', 'end-boards'),
};

const generic = venue('', [2, 2, 2, 2], 40, '#42687e', 'end-boards');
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
  const venue = home === oldHighmark && (!game.venue || venueKey(game.venue) === venueKey(homeVenues.BUF.name))
    ? home : scheduled ?? (game.venue ? { ...generic, name: game.venue } : home);
  return {
    venue: venue === everBank && game.season === 2026 ? everBank2026 : venue ?? { ...generic, name: game.venue ?? '' },
    homeLogo: home ? team : null,
  };
}

export type { Venue };
