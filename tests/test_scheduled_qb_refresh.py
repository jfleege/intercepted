import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from scripts import check_pregame
from src.features.injury_updates import (
    apply_official_reports, game_evidence, injury_replacement, replace_qb_features,
)
from src.features.official_injuries import parse_weekly_report

NOW = '2026-12-06T16:00:00Z'
KICKOFF = '2026-12-06T18:00:00Z'
GAME = dict(season=2026, week=13, game_id='2026_13_CIN_CLE', home_team='CLE', away_team='CIN',
            home_projected_qb_id='qb1', home_qb_selection={'status': 'unconfirmed_proxy'},
            gameday='2026-12-06', gametime='13:00')
SLATE = dict(season=2026, week=13, games=[GAME])
SCHEDULE = dict(games={GAME['game_id']: dict(home_team='CLE', away_team='CIN', kickoff=KICKOFF)})
HTML = '''
<title>Official NFL Injury Report for Players - Week 13 of the 2026 Season | NFL.com</title>
<section class="nfl-o-injury-report__unit">
<span class="nfl-c-matchup-strip__team-abbreviation">CIN</span>
<span class="nfl-c-matchup-strip__team-abbreviation">CLE</span>
<a class="nfl-c-matchup-strip__team-fullname">Bengals</a>
<a class="nfl-c-matchup-strip__team-fullname">Browns</a>
<div class="d3-o-section-sub-title">Browns</div>
<table class="d3-o-reports--detailed"><tbody>
<tr><td>Starter</td><td>QB</td><td>Knee</td><td>Limited Participation in Practice</td><td>Out</td></tr>
</tbody></table></section>
'''


class ScheduledQBRefreshTests(TestCase):
    def context(self, player_id, name, rank):
        return dict(game_id=GAME['game_id'], team='CLE', position='QB', player_id=player_id,
                    name=name, kickoff=KICKOFF, availability={'status': 'unknown'},
                    starter={'rank': rank, 'updated_at': NOW, 'source': 'depth'})

    def probe(self, slate, contexts, now=NOW):
        with TemporaryDirectory() as directory:
            output = Path(directory) / 'output'
            inputs = {'predictions.json': slate, 'game_schedule.json': SCHEDULE}
            with (
                patch.dict(os.environ, {'GITHUB_OUTPUT': str(output)}),
                patch.object(check_pregame, 'read', side_effect=lambda path: inputs.get(path.name, {})),
                patch.object(check_pregame, 'utcnow', return_value=now),
                patch.object(check_pregame, 'load_context', return_value=(contexts, [], {}, now)),
                patch.object(check_pregame, 'load_reports', return_value={}),
                patch.object(check_pregame, 'load_transactions', return_value=[]),
            ):
                check_pregame.main()
            return output.read_text()

    def test_scheduled_probe_detects_new_report_then_stays_quiet(self):
        contexts = [self.context('qb1', 'Starter', 1), self.context('qb2', 'Backup', 2)]
        report = parse_weekly_report(HTML, SLATE, 'official', NOW)
        apply_official_reports(contexts, report, NOW)
        self.assertEqual(self.probe(SLATE, contexts), 'refresh=true\n')
        evidence = game_evidence(GAME, contexts, NOW)
        replacement = injury_replacement(GAME, 'home', 'qb1', evidence, contexts, NOW)
        self.assertEqual(replacement['player_id'], 'qb2')
        features = replace_qb_features({}, {'qb_career_attempts': 30}, {'qb_career_attempts': 100}, [])
        self.assertEqual(features['home_qb_projection_missing'], 0)
        self.assertLess(features['qb_experience_diff'], 0)
        published = {**GAME, 'home_projected_qb_id': 'qb2', 'availability_watch': evidence,
                     'home_qb_selection': {'status': 'injury_projected', 'replaces_player_id': 'qb1'}}
        self.assertEqual(self.probe({**SLATE, 'games': [published]}, contexts), 'refresh=false\n')
        self.assertEqual(self.probe(SLATE, contexts, KICKOFF), 'refresh=false\n')

    def test_stale_and_ambiguous_sources_cannot_select_a_replacement(self):
        contexts = [self.context('qb1', 'Starter', 1), self.context('qb2', 'Backup', 2),
                    self.context('qb3', 'Other backup', 2)]
        report = parse_weekly_report(HTML, SLATE, 'official', '2026-12-03T16:00:00Z')
        apply_official_reports(contexts, report, NOW)
        self.assertEqual(self.probe(SLATE, contexts), 'refresh=false\n')
        apply_official_reports(contexts, {**report, 'observed_at': NOW}, NOW)
        self.assertEqual(self.probe(SLATE, contexts), 'refresh=true\n')
        self.assertIsNone(injury_replacement(GAME, 'home', 'qb1', game_evidence(GAME, contexts, NOW), contexts, NOW))
