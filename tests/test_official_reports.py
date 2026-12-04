import unittest
from src.features.injury_updates import apply_official_reports


class OfficialReportsTest(unittest.TestCase):
    def test_practice_and_inactives_keep_distinct_meanings(self):
        observed = '2026-12-03T23:55:00Z'
        player = dict(game_id='game', team='KC', name='Example Player', position='QB',
                      kickoff='2026-12-04T01:15:00Z', availability={'status': 'Questionable'})
        game = {'reports': [dict(name=player['name'], team='KC', position='QB', practice='Full',
                                 designation=None, injury=None)]}
        snapshot = dict(observed_at=observed, source='league', games={'game': game})
        apply_official_reports([player], snapshot, observed)
        self.assertEqual(player['availability']['status'], 'unknown')
        self.assertFalse(player['availability']['blocked'])
        self.assertIsNone(player['availability']['report_updated_at'])
        game.update(inactives={'KC': [player['name']]}, inactive_source='club',
                    inactive_published_at=observed, emergency_third_qbs=[player['name']])
        apply_official_reports([player], snapshot, observed)
        self.assertTrue(player['availability']['inactive'])
        self.assertTrue(player['availability']['emergency_third_qb'])
        self.assertTrue(player['availability']['blocked'])
        self.assertEqual(player['availability']['status'], 'unknown')
        player['availability'] = {}
        apply_official_reports([player], snapshot, player['kickoff'])
        self.assertEqual(player['availability'], {})
