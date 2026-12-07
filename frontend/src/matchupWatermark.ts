/**
 * Matchup Focus outer marks only. Measured from the bundled logos (including
 * the alpha-identical NYG and LA contrast variants) in their square contain box.
 * Washington is the reference. Use (WAS alpha coverage / coverage)^.38,
 * cap the scaled silhouette height at 76% of the box, and bound to .76–1.10.
 * The partial area correction keeps low-fill shapes from becoming too wide.
 */
const scale: Record<string, number> = {
  ARI: 0.87, ATL: 0.87, BAL: 1.10, BUF: 1.08, CAR: 1.10,
  CHI: 0.82, CIN: 0.87, CLE: 0.89, DAL: 0.87, DEN: 1.10,
  DET: 1.09, GB: 0.93, HOU: 0.91, IND: 0.82, JAX: 0.97,
  KC: 0.97, LA: 1.09, LAC: 1.10, LV: 0.79, MIA: 1.04,
  MIN: 0.84, NE: 1.10, NO: 0.83, NYG: 0.89, NYJ: 1.10,
  PHI: 1.05, PIT: 0.79, SEA: 1.10, SF: 0.96, TB: 0.93,
  TEN: 0.79, WAS: 1.00,
};

const aliases: Record<string, string> = {
  AZ: 'ARI', JAC: 'JAX', LAR: 'LA', OAK: 'LV', SD: 'LAC', STL: 'LA', WSH: 'WAS',
};

export function matchupWatermarkScale(team: string) {
  const key = team.toUpperCase();
  return scale[aliases[key] ?? key] ?? 1;
}
