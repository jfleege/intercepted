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
