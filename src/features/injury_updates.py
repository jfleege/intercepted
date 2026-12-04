"""Supplemental injury evidence and conditional QB inputs; never infer an absence."""
import json
import unicodedata
from collections import defaultdict
from urllib.request import urlopen
from src.features.player_context import within
from src.ml.refresh_performance import stamp, kickoff, ALIASES
from src.features.roster_transactions import active_transactions, assigned_team

ESPN_URL = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/injuries'
ESPN_SOURCE = 'https://www.espn.com/nfl/injuries'
CONCERNS = ('Out', 'Doubtful', 'Questionable', 'Injured Reserve')


def normalized(name):
    return ''.join(c for c in unicodedata.normalize('NFKD', name).lower() if c.isalnum())


def espn_rows(payload, directory, season, week, now):
    """Join only unique exact normalized names, team and position; reject old news."""
    if payload.get('season', {}).get('year') != season or payload.get('season', {}).get('type') != 2:
        return []
    if not within(payload.get('timestamp'), now):
        return []
    identities = defaultdict(set)
    for p in directory.get('players', []):
        identities[(p['team'], normalized(p['name']), p['position'])].add(p['player_id'])
    output = []
    for team in payload.get('injuries', []):
        for r in team.get('injuries', []):
            athlete = r.get('athlete', {})
            abbr = athlete.get('team', {}).get('abbreviation')
            key = (ALIASES.get(abbr, abbr), normalized(athlete.get('displayName', '')), athlete.get('position', {}).get('abbreviation'))
            ids = identities.get(key, set())
            if len(ids) != 1 or r.get('status') not in CONCERNS or not within(r.get('date'), now):
                continue
            output.append({'season': season, 'week': week, 'season_type': 'REG', 'team': key[0],
                           'gsis_id': next(iter(ids)), 'report_status': r['status'],
                           'report_primary_injury': r.get('details', {}).get('type'),
                           'date_modified': r['date'], '_source': ESPN_SOURCE, '_observed_at': now})
    return output


def supplement(injuries, supplemental):
    """Select newer evidence; official feed wins ties. Duplicate official rows stay ambiguous."""
    grouped = defaultdict(list)
    for row in injuries:
        grouped[(row.get('season'), row.get('week'), row.get('team'), row.get('gsis_id'))].append(row)
    for row in supplemental:
        key = (row['season'], row['week'], row['team'], row['gsis_id'])
        old = grouped[key]
        try:
            newer = not old or all(r.get('date_modified') and stamp(row['date_modified']) > stamp(r['date_modified']) for r in old)
        except (TypeError, ValueError):
            newer = False
        if newer:
            grouped[key] = [row]
    return [r for rows in grouped.values() for r in rows]


def fetch_supplement(directory, season, week, now=None):
    try:
        with urlopen(ESPN_URL, timeout=20) as response:
            payload = json.load(response)
        if now is None:
            from src.ml.refresh_performance import utcnow
            now = utcnow()
        rows = espn_rows(payload, directory, season, week, now)
        return rows, {'status': 'available', 'observed_at': now, 'rows': len(rows), 'source': ESPN_SOURCE}
    except Exception as error:
        return [], {'status': 'unavailable', 'observed_at': now, 'rows': 0, 'error': type(error).__name__}


def game_evidence(game, contexts, now):
    """Stable actionable inputs, without turning every fetch timestamp into a revision."""
    result = []
    start = kickoff(game)
    for c in contexts:
        a = c['availability']
        if c['game_id'] != game['game_id'] or not start or stamp(now) >= stamp(start):
            continue
        status, source = a['status'], a.get('source')
        updated = a.get('report_updated_at')
        observed = a.get('observed_at')
        if a.get('inactive'):
            status, source = 'Inactive', a['inactive_source']
            updated = observed = a['inactive_published_at']
        official = a.get('official_report', False)
        practice = a.get('practice')
        if status == 'unknown' and official and c['position'] == 'QB' and practice and (
                practice.startswith(('Limited', 'Did Not Participate')) or a.get('injury')):
            status = f'{practice} · game status pending'
        elif status not in (*CONCERNS, 'Inactive'):
            continue
        if not within(observed, now) or not within(updated or (observed if official else None), now):
            continue
        result.append({k: c[k] for k in ('player_id', 'name', 'team', 'position')} | {
            'status': status, 'injury': a.get('injury'), 'source': source, 'report_updated_at': updated})
    return sorted(result, key=lambda r: r['player_id'])



def unavailable_qb(player_id, evidence):
    return next((row for row in evidence if row['player_id'] == player_id and row['position'] == 'QB'
                 and row['status'] in ('Out', 'Injured Reserve', 'Inactive')), None)

def injury_replacement(game, side, incumbent, evidence, contexts, now):
    """Only use an unambiguous, fresh first option after a documented hard absence."""
    if not unavailable_qb(incumbent, evidence):
        return None
    eligible = [c for c in contexts if c['game_id'] == game['game_id']
                and c['team'] == game[f'{side}_team'] and c['position'] == 'QB'
                and c['player_id'] != incumbent and c['starter'].get('rank') in (1, 2)
                and within(c['starter'].get('updated_at'), now)
                and not c['availability'].get('inactive')
                and c['availability']['status'] not in CONCERNS
                and not any(row['player_id'] == c['player_id'] for row in evidence)]
    best_rank = min((c['starter']['rank'] for c in eligible), default=None)
    best = [c for c in eligible if c['starter']['rank'] == best_rank]
    return best[0] if len(best) == 1 else None


def qb_availability_changed(previous, evidence, contexts, now):
    for side in ('home', 'away'):
        selection = previous.get(f'{side}_qb_selection', {})
        current = previous.get(f'{side}_projected_qb_id')
        incumbent = selection.get('replaces_player_id', current)
        if not unavailable_qb(incumbent, evidence):
            if unavailable_qb(current, evidence) and selection.get('status') != 'unavailable':
                return True
            continue
        candidate = injury_replacement(previous, side, incumbent, evidence, contexts, now)
        if selection.get('status') == 'injury_projected' and candidate is None and not unavailable_qb(current, evidence):
            continue
        expected = candidate['player_id'] if candidate else incumbent
        status = 'injury_projected' if candidate else 'unavailable'
        if (current, selection.get('status')) != (expected, status):
            return True
    return False


def backup_candidates(game, side, evidence, contexts, now):
    current = game.get(f'{side}_projected_qb_id')
    qb_evidence = {row['player_id'] for row in evidence if row['position'] == 'QB'}
    selection = game.get(f'{side}_qb_selection', {})
    ranks = (2,) if selection.get('status') == 'confirmed' else (1, 2)
    alternatives = [c for c in contexts if c['game_id'] == game['game_id'] and c['team'] == game[f'{side}_team']
                    and c['position'] == 'QB' and c['player_id'] != current
                    and c['starter'].get('rank') in ranks and within(c['starter'].get('updated_at'), now)
                    and not c['availability'].get('inactive')
                    and c['availability']['status'] not in ('Out', 'Doubtful', 'Injured Reserve')
                    and (current in qb_evidence or (c['starter']['rank'] == 1 and c['player_id'] in qb_evidence))]
    candidates = alternatives if len(alternatives) == 1 else []
    moves = active_transactions(game.get('roster_changes', []), game.get('season'), now)
    for move in moves:
        if move['position'] == 'QB' and move['to_team'] == game[f'{side}_team'] \
                and move['player_id'] != current \
                and assigned_team(move['player_id'], move['to_team'], moves) == move['to_team'] \
                and not any(c['player_id'] == move['player_id'] for c in candidates):
            candidates.append({'player_id': move['player_id'], 'name': move['name'], 'team': move['to_team'],
                               'starter': {'source': move['source'], 'updated_at': move['observed_at']},
                               'assumption': 'If the acquired QB starts; a trade is not a starter announcement. Physical and game availability must be verified.'})
    return candidates


def replace_qb_features(features, home, away, metrics):
    """Same feature definitions used by primary forecasts and backup scenarios."""
    import math
    result = dict(features)
    result['home_qb_projection_missing'] = float(not home)
    result['away_qb_projection_missing'] = float(not away)
    for metric in metrics:
        for prefix in ('career', 'recent'):
            key = f'qb_{prefix}_{metric}'
            result[f'diff_{key}'] = home.get(key, float('nan')) - away.get(key, float('nan'))
    result['qb_experience_diff'] = math.log1p(home.get('qb_career_attempts', float('nan'))) - math.log1p(away.get('qb_career_attempts', float('nan')))
    return result



def effective_game_evidence(game, contexts, now, previous=None, complete=True):
    fresh = {row['player_id']: row for row in game_evidence(game, contexts, now)}
    for row in (previous or {}).get('availability_watch', []):
        # An outage or expiration alone does not clear a documented same-game QB absence.
        if not complete or unavailable_qb(row['player_id'], [row]):
            fresh.setdefault(row['player_id'], row)
    return sorted(fresh.values(), key=lambda row: row['player_id'])


def availability_sources_complete(sources):
    return all(sources.get(key, {}).get('status') == 'available'
               for key in ('injuries', 'depth_charts', 'espn_injuries', 'nfl_weekly_injuries'))

def availability_changed(previous, game, contexts, now, complete=True):
    evidence = effective_game_evidence(game, contexts, now, previous, complete)
    if qb_availability_changed(previous, evidence, contexts, now):
        return True
    saved = previous.get('availability_watch', [])
    def effective(rows):
        return [{key: value for key, value in row.items() if key != 'report_updated_at'} for row in rows]

    if effective(evidence) != effective(saved):
        return True
    if not complete:
        return False
    candidates = [c['player_id'] for side in ('home', 'away')
                  for c in backup_candidates(previous, side, evidence, contexts, now)]
    return sorted(candidates) != sorted(c.get('player_id', '') for c in previous.get('qb_scenarios', []))


def availability_revision_games(current, games, contexts, sources, now):
    """Use the same revision gate in the polling job and the forecast generator."""
    if not contexts:
        return []
    complete = availability_sources_complete(sources)
    previous = {g['game_id']: g for g in current['games']}
    return [
        game for game in games
        if game['game_id'] in previous and kickoff(game) and stamp(kickoff(game)) > stamp(now)
        and availability_changed(previous[game['game_id']], game, contexts, now, complete)
    ]


def apply_official_reports(contexts, snapshot, now):
    """Apply reviewed, game-specific evidence to unambiguous player identities."""
    identities = defaultdict(list)
    for player in contexts:
        key = (player['game_id'], player['team'], normalized(player['name']))
        identities[key].append(player)

    for gid, game in snapshot['games'].items():
        for row in game['reports']:
            observed = row.get('observed_at', snapshot['observed_at'])
            matches = identities[gid, row['team'], normalized(row['name'])]
            if len(matches) != 1 or matches[0]['position'] != row['position']:
                continue
            player = matches[0]
            availability = player['availability']
            if not player['kickoff'] or stamp(now) >= stamp(player['kickoff']) or not within(observed, now):
                continue
            updated = availability.get('report_updated_at')
            if updated and stamp(updated) > stamp(observed):
                continue
            if availability.get('status') == 'Injured Reserve' and not row['designation']:
                availability.update(practice=row['practice'], practice_source=row.get('source', snapshot['source']),
                                    practice_observed_at=observed)
                continue
            status = row['designation'] or 'unknown'
            availability.update(status=status, practice=row['practice'], injury=row['injury'],
                                observed_at=observed, report_updated_at=row.get('published_at'),
                                source=row.get('source', snapshot['source']), blocked=status == 'Out',
                                official_report=True,
                                reason='Official weekly practice and game designation report.')
        for team, names in game.get('inactives', {}).items():
            published = game['inactive_published_at']
            for name in names:
                matches = identities[gid, team, normalized(name)]
                if len(matches) != 1:
                    continue
                player = matches[0]
                if player['kickoff'] and stamp(published) <= stamp(now) < stamp(player['kickoff']):
                    player['availability'].update(
                        inactive=True, inactive_source=game['inactive_source'],
                        inactive_published_at=published, blocked=True,
                        emergency_third_qb=name in game.get('emergency_third_qbs', []))
