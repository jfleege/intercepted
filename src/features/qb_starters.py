"""Game-scoped, sourced starter reports override the explicitly unconfirmed passer proxy."""
import json
from datetime import timedelta
from src.ml.refresh_performance import ROOT, ALIASES, kickoff, stamp
from src.features.roster_transactions import active_transactions, assigned_team


def load_reports(root=ROOT):
    path = root / 'data/inputs/qb_starters.json'
    payload = json.loads(path.read_text()) if path.exists() else {'schema_version': 1, 'games': {}}
    if payload.get('schema_version') != 1 or not isinstance(payload.get('games'), dict):
        raise ValueError('Unsupported starter report schema')
    return payload['games']


def current_report(game, team, reports, now):
    report = reports.get(game['game_id'], {}).get(team)
    if not report:
        return None
    if team not in (game['home_team'], game['away_team']):
        raise ValueError('Starter report team is not in this matchup')
    if not report.get('name') or report.get('status') not in ('reported_expected', 'confirmed'):
        raise ValueError('Starter report requires a player name and explicit status')
    if not str(report.get('source', '')).startswith('https://'):
        raise ValueError('Starter report requires an HTTPS source')
    observed = stamp(report['observed_at'])
    start = kickoff(game)
    if not start or observed >= stamp(start):
        return None  # Late evidence must not change pregame assumptions.
    if stamp(start) - observed > timedelta(days=7):
        return None
    if observed > stamp(now):
        raise ValueError('Starter report observation time is in the future')
    return report


def annotate_ngs_limit(selection, history, exclusions, team, season, week):
    omissions = [r for r in exclusions if r['team'] == team and r['season'] == season and r['week'] < week and r['player_id'] == selection['player_id']]
    available = [r for r in history if r['player_gsis_id'] == selection['player_id']]
    if not omissions or not available:
        return selection
    omission = max(omissions, key=lambda r: (r['season'],r['week']))
    latest = max(available, key=lambda r: (r['season'],r['week']))
    if (latest['season'], latest['week']) >= (omission['season'], omission['week']):
        return selection
    return {**selection, 'ngs_through_season': latest['season'], 'ngs_through_week': latest['week'],
            'ngs_exclusion': dict(omission),
            'ngs_coverage_note': f"Low-volume Week {omission['week']} NGS omitted; using this QB's available tracking history through {latest['season']} Week {latest['week']}"}


def resolve_qb(game, team, ngs_rows, reports, now, coverage_exclusions=(), transactions=()):
    season, week = game['season'], game['week']
    history = [r for r in ngs_rows if r.get('player_gsis_id') and (r.get('attempts') or 0) > 0
               and (r['season'] < season or (r['season'] == season and r['week'] < week))]
    report = current_report(game, team, reports, now)
    moves = active_transactions(transactions, season, now)
    if report:
        matches = [r for r in history if r.get('player_display_name') == report['name']
                   and (r['season'] == season or r['player_gsis_id'] == report.get('player_id'))
                   and ALIASES.get(r['team_abbr'], r['team_abbr']) == team]
        if not matches:
            acquired_ids = {r['player_id'] for r in moves if r['to_team'] == team and r['name'] == report['name']}
            matches = [r for r in history if r['player_gsis_id'] in acquired_ids
                       and r.get('player_display_name') == report['name']]
        ids = {r['player_gsis_id'] for r in matches}
        if not ids and report.get('player_id') and report.get('allow_missing_history') is True:
            if any(r['player_gsis_id'] == report['player_id'] for r in history) or assigned_team(report['player_id'], team, moves) != team:
                raise ValueError('Starter report name and historical identity disagree')
            return {'player_id': report['player_id'], 'name': report['name'], 'status': report['status'],
                    'source': report['source'], 'observed_at': report['observed_at'],
                    'history_status': 'insufficient_history',
                    'ngs_coverage_note': 'No qualified prior NFL tracking history for this starter. QB models use their trained missing-input treatment; this is not a player-specific QB assessment.'}
        if len(ids) != 1:
            raise ValueError(f"Cannot uniquely resolve reported QB {report['name']} for {team}; refusing a cosmetic name change")
        player_id = ids.pop()
        if report.get('player_id') and report['player_id'] != player_id:
            raise ValueError('Starter report player ID and name disagree')
        if assigned_team(player_id, team, moves) != team:
            raise ValueError('Starter report selects a quarterback traded to another team')
        return annotate_ngs_limit({'player_id': player_id, 'name': report['name'], 'status': report['status'],
                'source': report['source'], 'observed_at': report['observed_at']}, history, coverage_exclusions, team, season, week)
    candidates = [r for r in history if r['season'] == season and ALIASES.get(r['team_abbr'], r['team_abbr']) == team
                  and assigned_team(r['player_gsis_id'], team, moves) == team]
    omissions = [r for r in coverage_exclusions if r['team'] == team and r['season'] == season and r['week'] < week
                 and assigned_team(r['player_id'], team, moves) == team]
    latest_omission = max(omissions, key=lambda r: r['week']) if omissions else None
    if latest_omission and latest_omission['week'] > max((r['week'] for r in candidates), default=0):
        historical = [r for r in history if r['player_gsis_id'] == latest_omission['player_id']]
        if not historical:
            raise ValueError('Qualified NGS exclusion has no matching player history')
        latest_stats = max(historical, key=lambda r: (r['season'], r['week']))
        return {'player_id': latest_omission['player_id'], 'name': latest_omission['name'], 'status': 'unconfirmed_proxy',
                'source': 'Latest completed-game primary passer: reconciled player/team box score and schedule QB ID; not a starter announcement',
                'observed_at': now, 'selection_method': 'completed_box_score', 'previous_game_id': latest_omission['game_id'],
                'ngs_through_season': latest_stats['season'], 'ngs_through_week': latest_stats['week'],
                'ngs_exclusion': dict(latest_omission),
                'ngs_coverage_note': f"Low-volume Week {latest_omission['week']} NGS omitted; using this QB's available tracking history through {latest_stats['season']} Week {latest_stats['week']}"}
    if not candidates:
        return {'player_id': None, 'name': None, 'status': 'unknown', 'source': 'No prior-week passer', 'observed_at': now}
    row = max(candidates, key=lambda r: (r['week'], r['attempts'], r['player_gsis_id']))
    return {'player_id': row['player_gsis_id'], 'name': row['player_display_name'], 'status': 'unconfirmed_proxy',
            'source': 'Latest prior-week primary passer; not a starter announcement', 'observed_at': now}


def changed_report_games(current, schedules, reports, now):
    """Only explicit new reports can revise an already-published slate; never started games."""
    by_id = {g['game_id']: g for g in schedules}
    changed = []
    for old in current['games']:
        game = by_id.get(old['game_id'])
        if not game or not kickoff(game) or stamp(kickoff(game)) <= stamp(now):
            continue
        for side in ('home', 'away'):
            team = game[f'{side}_team']
            report = current_report(game, team, reports, now)
            selection = old.get(f'{side}_qb_selection', {})
            applied = selection.get('starter_report', selection)
            if report and ((applied.get('name') or old.get(f'{side}_projected_qb_name')) != report['name']
                           or any(applied.get(key) != report[key]
                                  for key in ('observed_at', 'status', 'source'))):
                changed.append(game)
                break
    return changed


def merge_revisions(current, regenerated, schedules, now):
    by_id = {g['game_id']: g for g in schedules}
    replacement = {g['game_id']: g for g in regenerated['games']
                   if g['game_id'] in by_id and kickoff(by_id[g['game_id']]) and stamp(kickoff(by_id[g['game_id']])) > stamp(now)}
    for game in current['games']:
        revised = replacement.get(game['game_id'])
        if revised is not None and 'home_win_prob_v4_a' in game:
            replacement[game['game_id']] = {**revised, 'home_win_prob_v4_a': game['home_win_prob_v4_a']}
    result = {**current, 'generated_at': now, 'revision_reason': 'Sourced starter, roster or availability update',
              'games': [replacement.get(g['game_id'], g) for g in current['games']]}
    if 'qb_coverage' in current or 'qb_coverage' in regenerated:
        from src.features.qb_coverage import coverage_metadata
        result['qb_coverage'] = coverage_metadata(result['games'], regenerated.get('qb_coverage', {}).get('exclusions', []))
    result['count'] = len(result['games'])
    return result


def watch_players(game, side, candidates):
    """Use exactly the QB whose features the prediction used, never a recent-production substitute."""
    player_id = game.get(f'{side}_projected_qb_id')
    name = game.get(f'{side}_projected_qb_name')
    matching = [p for p in candidates if p['position'] == 'QB'
                and (p['player_id'] == player_id if player_id else p['name'] == name)]
    if len(matching) > 1:
        raise ValueError('Ambiguous player-card QB identity')
    qbs = [{**p, 'qb_status': game.get(f'{side}_qb_selection', {}).get('status', 'unconfirmed_proxy')} for p in matching]
    skill = sorted([p for p in candidates if p['position'] in ('RB', 'WR', 'TE')],
                   key=lambda p: (p['last_game_week'], p['recent_average']), reverse=True)
    return qbs + skill[:3]
