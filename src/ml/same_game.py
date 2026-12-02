"""Publish and grade saved same-game combinations on the existing refresh workflow."""
import argparse
import json
import math
from collections import defaultdict
from datetime import timedelta

from src.ml.refresh_performance import ROOT, normalize_result, stamp, utcnow, write_json
from src.ml.projection_features import team_name

PUBLIC = ROOT / 'frontend/public'
MAX_AGE = timedelta(hours=72)
MIN_BOUND = .55
MIN_GAMES = 30
# Keep varied alternatives close to the best bundle's sum of marginal probabilities.
MAX_ALTERNATIVE_GAP = .25
TD_EVENTS = {
    'passing_td_probability': ('passing_tds', 1, '1+ passing TD'),
    'passing_two_td_probability': ('passing_tds', 2, '2+ passing TD'),
    'anytime_td_probability': ('scoring_tds', 1, 'Anytime TD (rush/receiving)'),
    'rushing_td_probability': ('rushing_tds', 1, '1+ rushing TD'),
    'receiving_td_probability': ('receiving_tds', 1, '1+ receiving TD'),
}


def number(value):
    return type(value) in (int, float) and math.isfinite(value)


def timestamp(value):
    try:
        return stamp(value) if value else None
    except ValueError:
        return None


def fresh(value, now):
    observed = timestamp(value)
    return observed is not None and timedelta(0) <= now - observed <= MAX_AGE


def read(path):
    return json.loads(path.read_text()) if path.exists() else {}


def receiver_line_minimums(player):
    # Each market uses its own projected workload so receiving backs and tight
    # ends can qualify without inheriting a wide receiver's line.
    receptions = player.get('expected_receptions')
    yards = player.get('expected_receiving_yards' if player['position'] == 'RB' else 'expected_yards')
    receptions = receptions if number(receptions) else 0
    yards = yards if number(yards) else 0
    catch_minimum = 4 if receptions >= 5 else 3 if receptions >= 3.5 else 2 if receptions >= 2.5 else 1
    yard_minimum = 40 if yards >= 45 else 25 if yards >= 30 else 15 if yards >= 15 else 10
    return {'receptions': catch_minimum, 'receiving_yards': yard_minimum}


def legs_for(game, report, extensions, contexts):
    candidates = []
    for player in report['players']:
        team = player['team']
        if team not in (game['home_team'], game['away_team']) or player['status'] != 'available':
            continue
        side = 'home' if team == game['home_team'] else 'away'
        opponent = game['away_team' if side == 'home' else 'home_team']
        if player['opponent'] != opponent:
            continue
        player_id = player['player_id']
        key = (game['game_id'], player_id, team, opponent)
        extension = extensions.get(key, {})
        context = contexts.get(key, {})
        if timestamp(extension.get('kickoff')) != stamp(report['kickoff']):
            extension = {}
        if timestamp(context.get('kickoff')) != timestamp(report['kickoff']):
            context = {}
        availability = context.get('availability') or extension.get('availability_evidence') or {}
        if availability.get('blocked') or availability.get('status') in ('Out', 'Injured Reserve', 'Doubtful', 'Questionable'):
            continue
        qb = game.get(f'{side}_qb_selection') or {}
        if player['position'] == 'QB' and qb.get('player_id') != player_id:
            continue
        role_verified = qb.get('status') == 'confirmed' if player['position'] == 'QB' else (context['starter'].get('rank') if context.get('starter') else extension.get('role_rank')) == 1
        options = [(stat, line, label, player.get(key)) for key, (stat, line, label) in TD_EVENTS.items()
                   if stat != 'passing_tds' or player['position'] == 'QB']
        if player['position'] in ('RB', 'WR', 'TE'):
            for row in player.get('reception_thresholds', []):
                line = row['threshold']
                if number(line) and line > 0:
                    options.append(('receptions', line, f'{line:g}+ receptions', row['probability']))
        kind = extension.get('kind')
        if kind in ('passing', 'rushing', 'receiving'):
            markets = [('thresholds', f'{kind}_yards', f'{kind} yards')]
            if player['position'] == 'RB' and kind == 'rushing':
                markets.append(('receiving_thresholds', 'receiving_yards', 'receiving yards'))
            if player['position'] == 'QB' and kind == 'passing':
                markets.append(('attempt_thresholds', 'attempts', 'passing attempts'))
            for field, stat, unit in markets:
                for row in extension.get(field, []):
                    line = row['threshold']
                    if number(line) and line > 0 and row['basis'] in ('role_aware', 'conditional_baseline'):
                        options.append((stat, line, f'{line:g}+ {unit}', row['probability']))
        minimums = receiver_line_minimums(player) if player['position'] in ('RB', 'WR', 'TE') else {}
        for stat, line, label, probability in options:
            if line >= minimums.get(stat, 0) and number(probability) and 0 < probability <= 1:
                candidates.append(dict(player_id=player_id, name=player['name'], team=team, stat=stat, threshold=line,
                                       label=label, probability=probability, role_verified=role_verified))
    home_prob = game.get('home_win_prob_v5_qb_plus')
    if number(home_prob) and 0 <= home_prob <= 1:
        for side, probability in [('home', home_prob), ('away', 1 - home_prob)]:
            team = game[f'{side}_team']
            if probability > 0:
                candidates.append(dict(player_id=f'team:{team}', name=team, team=team, stat='team_win',
                                       threshold=1, label='To win', probability=probability, role_verified=True))
    return candidates


def leg_group(leg):
    return 'team_win' if leg['stat'] == 'team_win' else leg['player_id']


def leg_key(leg):
    return (leg['player_id'], leg['stat'], leg['threshold'])


def market_key(leg):
    return (leg['stat'], leg['threshold'])


def option_for(legs):
    total = math.fsum(leg['probability'] for leg in legs)
    return dict(legs=legs, lower=round(max(0, total - len(legs) + 1), 6),
                upper=round(min(leg['probability'] for leg in legs), 6), result='pending')


def combinations(candidates, count, market=None):
    # One leg per player and at most one team winner. Selecting the largest
    # available marginal within each group gives the best lower bound.
    ordered = sorted(candidates, key=lambda leg: (-leg['probability'], leg_key(leg)))
    pool = {}
    for leg in ordered:
        pool.setdefault(leg_group(leg), leg)
    best = list(pool.values())[:count]
    if len(best) < count:
        return []

    def total(legs):
        return math.fsum(leg['probability'] for leg in legs)

    def with_leg(leg):
        remaining = [other for group, other in pool.items() if group != leg_group(leg)]
        return sorted([leg, *remaining[:count - 1]], key=lambda row: (-row['probability'], leg_key(row)))

    if market is not None:
        focused = max((with_leg(leg) for leg in ordered if leg['stat'] == market), key=total, default=None)
        return [option_for(focused)] if focused else []

    best_total = total(best)
    selected = [best]
    # Force in each candidate once to retain higher lines and secondary markets
    # for a player, then complete that bundle with its best eligible legs.
    alternatives = {}
    for leg in ordered:
        bundle = with_leg(leg)
        key = tuple(leg_key(row) for row in bundle)
        alternatives[key] = bundle
    del alternatives[tuple(leg_key(leg) for leg in best)]
    while alternatives and len(selected) < 3:
        seen_markets = {market_key(leg) for bundle in selected for leg in bundle}
        seen_stats = {stat for stat, _ in seen_markets}
        seen_legs = {leg_key(leg) for bundle in selected for leg in bundle}

        def rank(bundle):
            gap = best_total - total(bundle)
            novel_markets = {market_key(leg) for leg in bundle} - seen_markets
            novel_legs = {leg_key(leg) for leg in bundle} - seen_legs
            # Prefer a new stat, then a new line, among competitive alternatives.
            if gap <= MAX_ALTERNATIVE_GAP:
                return (True, len({stat for stat, _ in novel_markets} - seen_stats),
                        len(novel_markets), len(novel_legs), -gap)
            return (False, 0, 0, 0, -gap)

        key = max(alternatives, key=lambda key: rank(alternatives[key]))
        selected.append(alternatives.pop(key))
    return [option_for(legs) for legs in selected]


def board(game, report, extensions, now, validated, contexts=None):
    if not report or not fresh(report.get('generated_at'), now):
        return dict(signal='none', reason='Fresh pregame player projections are unavailable.', options={})
    candidates = legs_for(game, report, extensions, contexts or {})
    options = {str(count): combos for count in range(2, 11) if (combos := combinations(candidates, count))}
    top = options.get('2', [None])[0]
    if top is None:
        return dict(signal='none', reason='Fewer than two compatible legs have usable forecasts.', options={})
    qualifies = top['lower'] >= MIN_BOUND and all(leg['role_verified'] for leg in top['legs'])
    # Keep historical player-only evidence separate from bundles with a team-win leg.
    has_team_leg = any(leg['stat'] == 'team_win' for leg in top['legs'])
    strong = qualifies and validated and not has_team_leg
    reason = ('The leading two-leg option passed the bounds, role and historical checks.' if strong else
              'The leading two-leg option includes an Updated QB+ team-win forecast.' if has_team_leg else
              'The leading two-leg option needs more graded games to validate the signal.' if qualifies else
              'The leading two-leg option has a lower bound below 55% or a role without first-unit evidence.')
    markets = sorted({leg['stat'] for leg in candidates})
    market_options = {
        count: {market: combinations(candidates, int(count), market)[0] for market in markets}
        for count in options
    }
    receivers = {}
    for leg in candidates:
        stat = leg['stat']
        if stat not in ('receptions', 'receiving_yards'):
            continue
        player_id = leg['player_id']
        receiver = receivers.setdefault(player_id, dict(player_id=player_id, name=leg['name'], team=leg['team'],
                                                        receptions=[], receiving_yards=[]))
        receiver[stat].append(leg['threshold'])
    # Use the pregame workload to order the line preview, independently of the selected bundle.
    def projected_receptions(player):
        expected = player.get('expected_receptions')
        return expected if number(expected) else 0

    receiver_lines = []
    for player in sorted(report['players'], key=projected_receptions, reverse=True):
        if receiver := receivers.pop(player['player_id'], None):
            for stat in ('receptions', 'receiving_yards'):
                receiver[stat] = sorted(set(receiver[stat]))
            receiver_lines.append(receiver)
    return dict(signal='strong' if strong else 'limited', reason=reason, options=options,
                market_options=market_options, receiver_lines=receiver_lines, eligible_for_validation=qualifies and not has_team_leg,
                forecast_at=report['generated_at'])


def signal_evidence(root):
    grades = []
    for path in (root / 'same_game').glob('*.json'):
        for row in read(path).get('games', {}).values():
            if row.get('eligible_for_validation'):
                status = row['options']['2'][0]['result']
                if status in ('hit', 'miss'):
                    grades.append(status == 'hit')
    n = len(grades)
    if n < MIN_GAMES:
        return False
    p = sum(grades) / n
    z = 1.96
    lower = (p + z*z/(2*n) - z * math.sqrt(p*(1-p)/n + z*z/(4*n*n))) / (1+z*z/n)
    return lower >= .5


def export_record(root=PUBLIC):
    weeks = []
    for path in (root / 'same_game').glob('*.json'):
        payload = read(path)
        counts = dict(hit=0, close=0, off=0, pending=0, excluded=0)
        for game in payload['games'].values():
            saved_at = timestamp(game.get('saved_at'))
            kickoff = timestamp(game.get('kickoff'))
            if not saved_at or not kickoff or saved_at >= kickoff:
                continue
            for options in game['options'].values():
                for option in options:
                    result = option['result']
                    if result in ('hit', 'pending'):
                        counts[result] += 1
                    elif result == 'miss' and all(number(leg.get('actual')) for leg in option['legs']):
                        missed = sum(leg['actual'] < leg['threshold'] for leg in option['legs'])
                        counts['close' if missed == 1 else 'off'] += 1
                    else:
                        counts['excluded'] += 1
        if any(counts.values()):
            weeks.append(dict(season=payload['season'], week=payload['week'], **counts))
    weeks.sort(key=lambda row: (row['season'], row['week']))
    write_json(root / 'same_game_record.json', dict(schema_version=1, weeks=weeks))


def publish(root=PUBLIC, clock=None, validated=None):
    now = stamp(clock or utcnow())
    slate = read(root / 'predictions.json')
    if not slate:
        return
    season, week = slate['season'], slate['week']
    path = root / 'same_game' / f'{season}-week-{week}.json'
    old = read(path).get('games', {})
    research = read(root / 'matchup_research.json')
    extended = read(root / 'player_extensions.json')
    insights = read(root / 'forecast_insights.json')
    identity = (season, week)
    reports = research.get('games', {}) if (research.get('season'), research.get('week')) == identity else {}
    extensions = {}
    if (extended.get('season'), extended.get('week')) == identity and fresh(extended.get('generated_at'), now):
        extensions = {(e['game_id'], e['player_id'], e['team'], e['opponent']): e for e in extended['players']}
    contexts = {}
    if (insights.get('season'), insights.get('week')) == identity and fresh(insights.get('exported_at'), now):
        contexts = {(c['game_id'], c['player_id'], c['team'], c['opponent']): c for c in insights.get('players', [])}
    validated = signal_evidence(root) if validated is None else validated
    games = dict(old)
    for game in slate['games']:
        gid = game['game_id']
        report = reports.get(gid)
        start = timestamp(report.get('kickoff')) if report else None
        saved_start = timestamp(old.get(gid, {}).get('kickoff'))
        if (saved_start and now >= saved_start) or (start and now >= start):
            continue
        if start is None:
            continue
        snapshot = board(game, report, extensions, now, validated, contexts)
        games[gid] = dict(snapshot, kickoff=report['kickoff'], saved_at=now.isoformat())
    write_json(path, dict(season=season, week=week, games=games))
    export_record(root)


def grade_saved(schedules, stats, now, root=PUBLIC):
    index = defaultdict(list)
    for row in stats:
        if row.get('season_type', 'REG') == 'REG':
            index[(row['season'], row['week'], team_name(row.get('team', row.get('recent_team'))), row.get('player_id'))].append(row)
    for path in (root / 'same_game').glob('*.json'):
        payload = read(path)
        changed = False
        for gid, game in payload['games'].items():
            source = schedules.get(gid)
            if not source or not stamp(game['saved_at']) < stamp(game['kickoff']):
                continue
            game_result = normalize_result(source, now)
            result = game_result['status']
            if result not in ('final', 'cancelled'):
                continue
            home_score, away_score = game_result['home_score'], game_result['away_score']
            tied = result == 'final' and home_score == away_score
            scores = {game_result['home_team']: home_score, game_result['away_team']: away_score}
            focused_options = [list(markets.values()) for markets in game.get('market_options', {}).values()]
            for options in [*game['options'].values(), *focused_options]:
                for option in options:
                    for leg in option['legs']:
                        matches = index[(source['season'], source['week'], leg['team'], leg['player_id'])]
                        stats_row = matches[0] if len(matches) == 1 else {}
                        if leg['stat'] == 'team_win':
                            team_score = scores.get(leg['team'])
                            actual = int(team_score == max(scores.values())) if result == 'final' and not tied and number(team_score) else None
                            if tied and 'actual' in leg:
                                del leg['actual']
                                changed = True
                        elif leg['stat'] == 'scoring_tds':
                            values = [stats_row.get(stat) for stat in ('rushing_tds', 'receiving_tds')]
                            actual = sum(values) if all(number(value) for value in values) else None
                        else:
                            actual = stats_row.get(leg['stat'])
                        if result == 'final' and number(actual) and leg.get('actual') != actual:
                            leg['actual'] = actual
                            changed = True
                    legs = option['legs']
                    if result == 'cancelled':
                        status = 'cancelled'
                    elif tied and any(leg['stat'] == 'team_win' for leg in legs):
                        status = 'push'
                    elif any('actual' not in leg for leg in legs):
                        status = 'incomplete'
                    else:
                        status = 'hit' if all(l['actual'] >= l['threshold'] for l in legs) else 'miss'
                    if option['result'] != status:
                        option['result'] = status
                        changed = True
        if changed:
            write_json(path, payload)
    export_record(root)


def grade_archive(root=PUBLIC):
    import nflreadpy as nfl

    years = sorted({read(path)['season'] for path in (root / 'same_game').glob('*.json')})
    if not years:
        return
    schedules = {row['game_id']: row for row in nfl.load_schedules(years).to_dicts()}
    stats = nfl.load_player_stats(seasons=years, summary_level='week').to_dicts()
    grade_saved(schedules, stats, utcnow(), root)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--grade', action='store_true', help='Grade archived options from final player stats.')
    if parser.parse_args().grade:
        grade_archive()
    else:
        publish()
