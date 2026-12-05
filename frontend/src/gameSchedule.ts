type ScheduledVenue = { name: string; city?: string; state?: string; country?: string; neutral?: boolean;
  roof?: 'indoor' | 'covered' | 'retractable' | 'outdoor' };
type KickoffWeather = { temperature_f: number; summary: string; fetched_at: string; valid_from: string; valid_to: string; source: string };
export type GameSchedule = { home_team: string; away_team: string; kickoff: string; networks?: string[];
  venue?: ScheduledVenue; kickoff_weather?: KickoffWeather; weather_status?: 'outside_window' | 'unavailable' };
export type ScheduleSnapshot = { season: number; week: number; games: Record<string, GameSchedule> };
type ScheduledGame = { home_team: string; away_team: string; game_date: string; kickoff?: string; result?: { kickoff?: string | null } };

export function gameScheduleLabel(game: ScheduledGame, schedule?: GameSchedule): string {
  const matching = schedule?.home_team === game.home_team && schedule.away_team === game.away_team ? schedule : undefined;
  const value = matching?.kickoff ?? game.kickoff ?? game.result?.kickoff;
  const date = new Date(value ?? '');
  if (!value || !/(Z|[+-]\d{2}:\d{2})$/i.test(value) || !Number.isFinite(date.getTime())) {
    const day = new Date(`${game.game_date}T12:00:00Z`);
    const label = Number.isFinite(day.getTime()) ? new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/Chicago' }).format(day) : game.game_date;
    return `${label} · Time TBD`;
  }
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/Chicago' }).format(date);
  const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }).format(date);
  const networks = matching?.networks?.filter(name => typeof name === 'string' && name.trim()).join(' / ');
  return `${day} · ${time} CT${networks ? ` · ${networks}` : ''}`;
}

export function venueConditions(schedule: GameSchedule, now: number): string | null {
  const roof = schedule.venue?.roof;
  if (roof === 'indoor') return 'Indoor';
  if (roof === 'covered') return 'Covered venue';
  if (roof === 'retractable') return 'Retractable roof · position TBD';
  const kickoff = Date.parse(schedule.kickoff);
  if (roof !== 'outdoor' || !Number.isFinite(kickoff) || kickoff <= now) return null;
  const weather = schedule.kickoff_weather;
  if (weather) {
    const fetched = Date.parse(weather.fetched_at);
    if (now >= fetched && now - fetched <= 18 * 3600_000 &&
        Date.parse(weather.valid_from) <= kickoff && kickoff < Date.parse(weather.valid_to)) {
      return `Kickoff forecast · ${weather.temperature_f}°F · ${weather.summary}`;
    }
  }
  if (schedule.weather_status === 'outside_window') return 'Kickoff outside forecast window';
  return schedule.weather_status || weather ? 'Kickoff forecast unavailable' : null;
}
