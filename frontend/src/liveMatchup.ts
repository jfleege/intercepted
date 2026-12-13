import { possessionSide } from './livePossession.ts';
import type { PossessionCompetition } from './livePossession.ts';

export const ESPN_NFL = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
export type LiveGameKey = {season: number; week: number; game_date: string; home_team: string; away_team: string};
export type BoxRow = {label: string; away: string; home: string};

type Side = 'home' | 'away';
type Competition = PossessionCompetition & {
  situation?: PossessionCompetition['situation'] & {
    down?: number; distance?: number; shortDownDistanceText?: string; possessionText?: string;
    lastPlay?: {id?: string; text?: string; start?: {downDistanceText?: string}; end?: {team?: {id?: string}};
      drive?: {description?: string; start?: {text?: string}; result?: string}; probability?: {homeWinPercentage?: number; awayWinPercentage?: number; tiePercentage?: number}};
  };
};
type Event = {
  id: string; date: string; competitions: Competition[];
  status?: {displayClock?: string; period?: number; type?: {state?: string; completed?: boolean; name?: string; detail?: string}};
};
type Scoreboard = {season?: {year: number; type: number}; week?: {number: number}; events?: Event[]};

export type LiveMatchup = {
  id: string; state: 'pre' | 'live' | 'final' | 'other'; status: string;
  awayScore: string | null; homeScore: string | null; possession: Side | null;
  spot: string | null; fieldPosition: number | null; down: string | null; latestPlay: string | null;
  latestPlayId: string | null; latestPlaySituation: string | null;
  firstDown: number | null; drive: {start: number; summary: string} | null;
  probability: {home: number; away: number; tie: number} | null;
};

const aliases: Record<string, string> = {LAR:'LA', WSH:'WAS', JAC:'JAX'};
const teamCode = (key: string) => aliases[key] ?? key;
const easternDay = new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'});
const fraction = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;

export function spotPosition(text: string, game: LiveGameKey): number | null {
  if (text.trim() === '50') return 50;
  const match = /^([A-Z]{2,3})\s+(\d{1,2})$/.exec(text.trim());
  if (!match) return null;
  const yard = Number(match[2]);
  if (yard < 1 || yard > 50) return null;
  const team = teamCode(match[1]);
  // The diagram fixes the home goal line on the left. It does not depict physical orientation.
  return team === game.home_team ? yard : team === game.away_team ? 100 - yard : null;
}

export function parseLiveMatchup(feed: Scoreboard, game: LiveGameKey): LiveMatchup {
  if (feed.season?.year !== game.season || feed.season.type !== 2 || feed.week?.number !== game.week || !Array.isArray(feed.events)) {
    throw Error('Wrong scoreboard slate');
  }
  const matches = feed.events.filter(event => {
    const date = new Date(event.date);
    if (!Number.isFinite(date.getTime()) || easternDay.format(date) !== game.game_date || event.competitions?.length !== 1) return false;
    const competitors = event.competitions[0].competitors;
    return (['home','away'] as const).every(side => {
      const rows = competitors?.filter(row => row.homeAway === side);
      return rows?.length === 1 && teamCode(rows[0].team?.abbreviation) === game[`${side}_team`];
    });
  });
  if (matches.length !== 1 || !/^\d+$/.test(matches[0].id)) throw Error('Live matchup could not be verified');
  const [event] = matches;
  const [competition] = event.competitions;
  const status = event.status?.type;
  const state = status?.completed ? 'final' : status?.state === 'in' ? 'live' : status?.state === 'pre' ? 'pre' : 'other';
  const statusText = status?.detail || (event.status?.period && event.status.displayClock ? `Period ${event.status.period} · ${event.status.displayClock}` : '');
  const situation = competition.situation;
  const scrimmage = state === 'live' && status?.name === 'STATUS_IN_PROGRESS' && [1,2,3,4].includes(situation?.down ?? 0);
  const possession = scrimmage ? possessionSide(competition, 'in', false, false) : null;
  const spot = possession ? situation?.possessionText?.trim() || null : null;
  const score = (side: Side) => {
    const value = competition.competitors.find(team => team.homeAway === side)?.score;
    return typeof value === 'string' && /^\d+$/.test(value) ? value : null;
  };
  const latest = situation?.lastPlay;
  const fieldPosition = spot ? spotPosition(spot, game) : null;
  const distance = situation?.distance;
  const lineToGain = fieldPosition != null && typeof distance === 'number' && Number.isInteger(distance) && distance > 0
    ? fieldPosition + (possession === 'home' ? distance : -distance) : null;
  const firstDown = lineToGain != null && lineToGain >= 0 && lineToGain <= 100 ? lineToGain : null;
  const driveStart = latest?.drive?.start?.text;
  const start = driveStart ? spotPosition(driveStart, game) : null;
  const summary = latest?.drive?.description?.trim();
  const drive = possession && latest?.end?.team?.id &&
    String(latest.end.team.id) === String(situation?.possession) && !latest.drive?.result &&
    fieldPosition != null && start != null && summary ? {start, summary} : null;
  const source = latest?.probability;
  const home = source?.homeWinPercentage;
  const away = source?.awayWinPercentage;
  const tie = source?.tiePercentage;
  const probability = state === 'live' && latest?.id && fraction(home) && fraction(away) && fraction(tie)
    && Math.abs(home + away + tie - 1) < .015 ? {home, away, tie} : null;
  return {id:event.id, state, status:statusText, homeScore:score('home'), awayScore:score('away'),
    possession, spot, fieldPosition, firstDown, drive,
    down: possession ? situation?.shortDownDistanceText?.trim() || null : null,
    latestPlay: latest?.text?.trim() || null, latestPlayId: latest?.id ?? null,
    latestPlaySituation: latest?.start?.downDistanceText?.trim() || null, probability};
}

type PlaySpot = {down?: number; distance?: number; yardsToEndzone?: number;
  downDistanceText?: string; possessionText?: string; team?: {id?: string}};
type SummaryPlay = {id?: string; sequenceNumber?: string; start?: PlaySpot; end?: PlaySpot;
  type?: {text?: string; abbreviation?: string}; text?: string; scoringPlay?: boolean;
  isTurnover?: boolean; statYardage?: number};
export type LivePlayCallout = 'first-down' | 'touchdown' | 'turnover';

export function classifyLivePlay(play: SummaryPlay): LivePlayCallout | null {
  const type = play.type?.text ?? '';
  const text = play.text ?? '';
  const before = play.start, after = play.end;
  const samePossession = !!before?.team?.id && before.team.id === after?.team?.id;
  const change = !!before?.team?.id && !!after?.team?.id && before.team.id !== after.team.id;
  const noPlay = /\bno play\b|\boverturned\b/i.test(text);
  // A pick-six gets one message, not back-to-back touchdown and turnover badges.
  if (!noPlay && play.scoringPlay === true
      && (play.type?.abbreviation === 'TD' || /\btouchdown$/i.test(type))) return 'touchdown';
  if (!noPlay && play.isTurnover === true) return 'turnover';
  const special = /punt|kick|field goal|extra point|two.point|conversion|safety|timeout|end of|coin toss/i.test(type);
  if (!noPlay && !special && !play.scoringPlay && before?.down === 4 && change && after?.down === 1)
    return 'turnover';
  if (special || play.scoringPlay || !samePossession || after?.down !== 1
      || ![1, 2, 3, 4].includes(before?.down ?? 0)) return null;
  const yardsToGain = before?.distance;
  if (!noPlay && typeof yardsToGain === 'number' && yardsToGain > 0
      && typeof play.statYardage === 'number' && play.statYardage >= yardsToGain) return 'first-down';
  // ESPN can call a penalty “No Play” even when enforcement awards a first down.
  if (/penalty/i.test(type) && !/\boverturned\b/i.test(text)
      && (/\bautomatic first down\b/i.test(text)
        || (typeof before?.yardsToEndzone === 'number' && typeof after.yardsToEndzone === 'number'
          && before.yardsToEndzone > after.yardsToEndzone && ((before.down ?? 0) > 1
            || (typeof yardsToGain === 'number' && before.yardsToEndzone - after.yardsToEndzone >= yardsToGain)))))
    return 'first-down';
  return null;
}

type SummaryDrive = {team?: {id?: string; abbreviation?: string}; plays?: SummaryPlay[]};
type Summary = { header?: {id?: string}; boxscore?: {teams?: {homeAway: string; team: {abbreviation: string};
  statistics?: {name: string; displayValue: string}[]}[]};
  drives?: {current?: SummaryDrive; previous?: SummaryDrive[]};
  winprobability?: {playId?: string; homeWinPercentage?: number}[] };

export function parseLiveDetail(summary: Summary, current: LiveMatchup, game: LiveGameKey) {
  const empty = {playSituation:null, spots:[] as number[], history:[] as number[], callout:null as LivePlayCallout | null};
  if (summary.header?.id !== current.id || !current.latestPlayId) return empty;
  const drive = summary.drives?.current;
  const plays = [...(summary.drives?.previous ?? []).flatMap(row => row.plays ?? []), ...(drive?.plays ?? [])];
  const byId = new Map(plays.filter(play => play.id && /^\d+$/.test(play.sequenceNumber ?? ''))
    .map(play => [play.id, play]));
  const latest = byId.get(current.latestPlayId);
  if (!latest) return empty;
  const cutoff = Number(latest.sequenceNumber);
  const homeBySequence = new Map<number, number>();
  for (const point of summary.winprobability ?? []) {
    const play = byId.get(point.playId);
    if (play && Number(play.sequenceNumber) <= cutoff && fraction(point.homeWinPercentage)) {
      homeBySequence.set(Number(play.sequenceNumber), point.homeWinPercentage);
    }
  }
  const history = [...homeBySequence].sort(([a], [b]) => a - b).map(([, value]) => value);
  const team = current.possession ? game[`${current.possession}_team`] : null;
  const spots = current.drive && team && drive?.team?.abbreviation && drive.team.id && teamCode(drive.team.abbreviation) === team &&
    drive.plays?.some(play => play.id === current.latestPlayId)
    ? drive.plays.filter(play => /^\d+$/.test(play.sequenceNumber ?? '') && Number(play.sequenceNumber) <= cutoff
      && !play.isTurnover && play.end?.team?.id === drive.team?.id)
      .flatMap(play => {
        const spot = play.end?.possessionText && spotPosition(play.end.possessionText, game);
        return typeof spot === 'number' ? [spot] : [];
      }).slice(-6)
    : [];
  return {playSituation:latest.start?.downDistanceText?.trim() || null, spots:[...new Set(spots)], history, callout:classifyLivePlay(latest)};
}

export function parseLiveStats(summary: Summary, eventId: string, game: LiveGameKey): BoxRow[] {
  if (summary.header?.id !== eventId) return [];
  const teams = summary.boxscore?.teams ?? [];
  const find = (side: Side) => {
    const matches = teams.filter(row => row.homeAway === side && teamCode(row.team?.abbreviation) === game[`${side}_team`]);
    return matches.length === 1 ? matches[0].statistics : undefined;
  };
  const home = find('home'), away = find('away');
  if (!home || !away) return [];
  return ([['totalYards','Total yards'],['thirdDownEff','Third downs'],['turnovers','Turnovers']] as const).flatMap(([name,label]) => {
    const a = away.find(stat => stat.name === name)?.displayValue;
    const h = home.find(stat => stat.name === name)?.displayValue;
    return typeof a === 'string' && /^[\d-]+$/.test(a) && typeof h === 'string' && /^[\d-]+$/.test(h)
      ? [{label, away:a, home:h}] : [];
  });
}
