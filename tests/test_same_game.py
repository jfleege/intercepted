import json
import tempfile
import unittest
from pathlib import Path

from src.ml.same_game import board, combinations, export_record, grade_saved, legs_for, publish, stamp, write_json


class SameGameTests(unittest.TestCase):
    def test_record_counts_all_pregame_options_across_leg_counts(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            saved_at = '2026-11-20T00:00:00+00:00'
            kickoff = '2026-11-20T01:15:00+00:00'
            hit = {'actual': 25, 'threshold': 25}
            missed = {'actual': 0, 'threshold': 25}
            two_leg = [dict(result='hit', legs=[hit, hit]), dict(result='miss', legs=[hit, missed])]
            five_leg = [dict(result='miss', legs=[hit, hit, hit, missed, missed]),
                        dict(result='pending', legs=[]), dict(result='incomplete', legs=[])]
            write_json(root / 'same_game/2026-week-11.json', dict(season=2026, week=11, games={
                'pregame': dict(saved_at=saved_at, kickoff=kickoff, options={'2': two_leg, '5': five_leg}),
                'late': dict(saved_at=kickoff, kickoff=kickoff, options={'2': two_leg}),
            }))
            export_record(root)
            record = json.loads((root / 'same_game_record.json').read_text())
            self.assertEqual(record['weeks'], [dict(season=2026, week=11, hit=1, close=1, off=1, pending=1, excluded=1)])

    def test_rankings_use_distinct_players_and_bounds(self):
        legs = [dict(player_id=str(i), stat='passing_tds', threshold=1, probability=p)
                for i, p in enumerate([.8, .75, .7, .65, .6, .55])]
        legs.append({**legs[0], 'threshold': 2, 'probability': .7})
        picks = combinations(legs, 2)
        self.assertEqual((picks[0]['lower'], picks[0]['upper']), (.55, .75))
        long = combinations(legs, 5)
        self.assertEqual(long[0]['lower'], 0)
        self.assertEqual(len({leg['player_id'] for leg in long[0]['legs']}), 5)
        self.assertEqual(combinations(legs, 10), [])

    def test_availability_and_green_evidence_gate(self):
        game = {'game_id': 'g', 'home_team': 'HOU', 'away_team': 'IND'}
        time = '2026-11-19T18:00:00+00:00'
        report = dict(generated_at=time, kickoff='2026-11-20T01:15:00+00:00', players=[
            dict(player_id=pid, team='HOU', opponent='IND', position='WR', status='available', name=pid, anytime_td_probability=.8)
            for pid in ('a', 'b', 'out')
        ])
        extensions = {('g', row['player_id'], 'HOU', 'IND'): dict(kickoff=report['kickoff'], role_rank=1,
                      availability_evidence={'blocked':row['player_id']=='out'}) for row in report['players']}
        self.assertEqual(board(game, report, extensions, stamp(time), False)['signal'], 'limited')
        result = board(game, report, extensions, stamp(time), True)
        self.assertEqual(result['signal'], 'strong')
        self.assertEqual([leg['player_id'] for leg in result['options']['2'][0]['legs']], ['a', 'b'])
        self.assertEqual(board(game, report, extensions, stamp('2026-11-23T18:00:00+00:00'), True)['signal'], 'none')

    def test_passing_attempts_are_candidate_legs_for_the_selected_qb(self):
        start = '2026-11-20T01:15:00+00:00'
        game = dict(game_id='g', home_team='HOU', away_team='IND',
                    home_qb_selection={'player_id':'qb', 'status':'confirmed'})
        report = dict(kickoff=start, players=[
            dict(player_id='qb', name='QB', team='HOU', opponent='IND', position='QB', status='available'),
        ])
        extension = dict(kickoff=start, kind='passing', attempt_thresholds=[
            dict(threshold=30, probability=.7, basis='conditional_baseline'),
        ])
        legs = legs_for(game, report, {('g','qb','HOU','IND'):extension}, {})
        self.assertEqual([(leg['stat'], leg['threshold'], leg['label']) for leg in legs],
                         [('attempts', 30, '30+ passing attempts')])

    def test_running_back_receiving_is_a_distinct_candidate(self):
        start = '2026-11-20T01:15:00+00:00'
        game = dict(game_id='g', home_team='HOU', away_team='IND')
        report = dict(kickoff=start, players=[
            dict(player_id='rb', name='RB', team='HOU', opponent='IND', position='RB', status='available'),
        ])
        extension = dict(kickoff=start, kind='rushing',
                         thresholds=[dict(threshold=40, probability=.6, basis='conditional_baseline')],
                         receiving_thresholds=[dict(threshold=15, probability=.8, basis='conditional_baseline')])
        legs = legs_for(game, report, {('g','rb','HOU','IND'):extension}, {})
        self.assertEqual([(leg['stat'], leg['label']) for leg in legs],
                         [('rushing_yards','40+ rushing yards'), ('receiving_yards','15+ receiving yards')])
        self.assertEqual(combinations(legs, 2), [])

    def test_competitive_alternates_include_other_markets_and_lines(self):
        kickoff = '2026-11-20T01:15:00+00:00'
        game = dict(game_id='g', home_team='HOU', away_team='IND', home_win_prob_v5_qb_plus=.79)
        report = dict(kickoff=kickoff, players=[
            dict(player_id='a', name='A', team='HOU', opponent='IND', position='RB', status='available',
                 anytime_td_probability=.45, rushing_td_probability=.40, receiving_td_probability=.10),
            dict(player_id='b', name='B', team='IND', opponent='HOU', position='WR', status='available',
                 reception_thresholds=[dict(threshold=4, probability=.78)]),
        ])
        extensions = {
            ('g', 'a', 'HOU', 'IND'): dict(kickoff=kickoff, kind='rushing', thresholds=[
                dict(threshold=25, probability=.91, basis='conditional_baseline'),
                dict(threshold=50, probability=.8, basis='conditional_baseline'),
            ]),
            ('g', 'b', 'IND', 'HOU'): dict(kickoff=kickoff, kind='receiving', thresholds=[
                dict(threshold=25, probability=.86, basis='conditional_baseline'),
            ]),
        }
        legs = legs_for(game, report, extensions, {})
        self.assertTrue({'receptions', 'scoring_tds', 'rushing_tds', 'receiving_tds', 'team_win'}
                        <= {leg['stat'] for leg in legs})
        picks = combinations(legs, 3)
        self.assertEqual(len(picks), 3)
        self.assertEqual(picks[0]['lower'], .56)
        self.assertTrue(all(sum(leg['stat'] == 'team_win' for leg in pick['legs']) == 1 for pick in picks))
        variations = {(leg['stat'], leg['threshold']) for pick in picks[1:] for leg in pick['legs']}
        self.assertIn(('receptions', 4), variations)
        self.assertIn(('rushing_yards', 50), variations)
        for market in ('scoring_tds', 'rushing_tds', 'receiving_tds'):
            (focused,) = combinations(legs, 3, market)
            self.assertTrue(any(leg['stat'] == market for leg in focused['legs']))
            self.assertLess(focused['lower'], picks[0]['lower'])

    def test_receiver_floors_apply_to_both_bundle_search_and_line_preview(self):
        kickoff = '2026-12-03T01:15:00+00:00'
        generated = '2026-12-02T20:00:00+00:00'
        game = dict(game_id='g', home_team='HOU', away_team='IND')
        players = []
        extensions = {}
        for pid, catches, yards in [('lead', 5.1, 60), ('starter', 3.8, 49), ('depth', 1.7, 20)]:
            players.append(dict(
                player_id=pid, name=pid, team='HOU', opponent='IND', position='WR', status='available',
                expected_receptions=catches, expected_yards=yards,
                reception_thresholds=[dict(threshold=line, probability=1 - .1 * line)
                                      for line in (1, 2, 3, 4, 5)],
            ))
            extensions[('g', pid, 'HOU', 'IND')] = dict(
                kickoff=kickoff, kind='receiving',
                thresholds=[dict(threshold=line, probability=p, basis='conditional_baseline')
                            for line, p in [(15, .9), (25, .85), (40, .8), (50, .6)]],
            )
        snapshot = board(game, dict(kickoff=kickoff, generated_at=generated, players=players),
                         extensions, stamp(generated), False)
        lines = snapshot['receiver_lines']
        self.assertEqual([(r['player_id'], r['receptions'][0], r['receiving_yards'][0]) for r in lines],
                         [('lead', 4, 40), ('starter', 3, 40), ('depth', 1, 15)])
        by_player = {row['player_id']: row for row in lines}
        focused = snapshot['market_options']['3']
        for option in [*snapshot['options']['3'], *focused.values()]:
            for leg in option['legs']:
                self.assertIn(leg['threshold'], by_player[leg['player_id']][leg['stat']])
        self.assertEqual(focused['receiving_yards']['lower'], .5)

    def test_team_results_use_final_scores_and_void_a_tie(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / 'same_game/2026-week-11.json'
            leg = dict(player_id='team:IND', team='IND', stat='team_win', threshold=1)
            reception = dict(player_id='wr', team='HOU', stat='receptions', threshold=4)
            saved_game = dict(saved_at='2026-11-20T00:00:00+00:00', kickoff='2026-11-20T01:15:00+00:00',
                              options={'2': [dict(result='pending', legs=[leg])]},
                              market_options={'2': {'receptions': dict(result='pending', legs=[leg, reception])}})
            write_json(path, dict(season=2026, week=11, games={'g': saved_game}))
            game = dict(game_id='g', season=2026, week=11, home_team='HOU', away_team='IND',
                        gameday='2026-11-19', gametime='19:15', home_score=20)
            for away_score, status, actual in [(24, 'hit', 1), (17, 'miss', 0), (20, 'push', None)]:
                schedules = {'g': dict(game, away_score=away_score, result=20-away_score)}
                stats = [dict(season=2026, week=11, team='HOU', player_id='wr', receptions=4)]
                grade_saved(schedules, stats, '2026-11-21T20:00:00+00:00', root)
                saved = json.loads(path.read_text())['games']['g']
                option = saved['options']['2'][0]
                self.assertEqual(option['result'], status)
                self.assertEqual(option['legs'][0].get('actual'), actual)
                focused = saved['market_options']['2']['receptions']
                self.assertEqual(focused['result'], status)
                self.assertEqual(focused['legs'][1]['actual'], 4)

    def test_freeze_and_grade_without_treating_missing_stats_as_zero(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            game = dict(game_id='g', season=2026, week=11, home_team='HOU', away_team='IND',
                        gameday='2026-11-19', gametime='19:15', home_score=20, away_score=10, result=10)
            start = '2026-11-20T01:15:00+00:00'
            time = '2026-11-19T20:00:00+00:00'
            after = '2026-11-21T20:00:00+00:00'
            players = [dict(player_id=pid, team='HOU', opponent='IND', position='WR', status='available', name=pid, anytime_td_probability=.8) for pid in ('a','b')]
            write_json(root / 'predictions.json', dict(season=2026, week=11, games=[game]))
            write_json(root / 'matchup_research.json', dict(season=2026, week=11, games={'g':dict(generated_at=time,kickoff=start,players=players)}))
            publish(root, time, validated=False)
            path = root / 'same_game/2026-week-11.json'
            originally_saved = path.read_text()
            publish(root, after, validated=False)
            self.assertEqual(path.read_text(), originally_saved)
            rows = [dict(season=2026, week=11, team='HOU', player_id=pid, rushing_tds=0, receiving_tds=1) for pid in ('a','b')]
            for stats, expected in [(rows[:1], 'incomplete'), (rows, 'hit')]:
                grade_saved({'g':game}, stats, after, root)
                option = json.loads(path.read_text())['games']['g']['options']['2'][0]
                self.assertEqual(option['result'], expected)
