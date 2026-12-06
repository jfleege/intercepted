import copy
import unittest
from unittest.mock import Mock

from src.ml.kickoff_weather import add_kickoff_weather, kickoff_period

NOW = '2026-12-05T18:00:00Z'
KICKOFF = '2026-12-06T21:25:00Z'
PERIOD = {'startTime': '2026-12-06T16:00:00-05:00', 'endTime': '2026-12-06T17:00:00-05:00',
          'temperature': 35, 'temperatureUnit': 'F', 'shortForecast': 'Partly Sunny'}
CATALOG = {'Gillette Stadium': {'cities': ['Foxborough'], 'coordinates': [42.0909, -71.2643], 'roof': 'outdoor'}}


def game(kickoff=KICKOFF):
    return {'kickoff': kickoff, 'venue': {'id': '3738', 'name': 'Gillette Stadium', 'city': 'Foxborough', 'country': 'USA'}}


class KickoffWeatherTests(unittest.TestCase):
    def test_uses_period_containing_kickoff_and_excludes_end_boundary(self):
        self.assertEqual(kickoff_period([PERIOD], KICKOFF)['temperature_f'], 35)
        self.assertIsNone(kickoff_period([PERIOD], '2026-12-06T22:00:00Z'))
        self.assertIsNone(kickoff_period([PERIOD], '2026-12-06T20:59:00Z'))

    def test_outdoor_fetch_uses_verified_coordinates_and_exact_utc_kickoff(self):
        record = game()
        fetch = Mock(return_value={'summary': 'Cloudy'})
        add_kickoff_weather({'games': {'g': record}}, CATALOG, {}, NOW, fetch)
        fetch.assert_called_once_with([42.0909, -71.2643], KICKOFF, NOW)
        self.assertEqual(record['kickoff_weather']['summary'], 'Cloudy')

    def test_past_unknown_retractable_and_distant_games_do_not_fetch(self):
        fetch = Mock()
        retractable = {'Retractable Field': {'cities': ['Example'], 'roof': 'retractable'}}
        records = {'past': game(NOW), 'distant': game('2026-12-14T18:00:00Z'), 'unknown': game(),
                   'retractable': {'kickoff': KICKOFF, 'venue': {'name': 'Retractable Field', 'city': 'Example'}}}
        records['unknown']['venue']['city'] = 'Different city'
        add_kickoff_weather({'games': records}, CATALOG | retractable, {}, NOW, fetch)
        fetch.assert_not_called()
        self.assertEqual(records['distant']['weather_status'], 'outside_window')
        self.assertEqual(records['retractable']['venue']['roof'], 'retractable')
        self.assertFalse(any('kickoff_weather' in row for row in records.values()))

    def test_cache_reuse_and_kickoff_change(self):
        prior = game()
        prior['kickoff_weather'] = {**kickoff_period([PERIOD], KICKOFF), 'fetched_at': NOW}
        fetch = Mock(side_effect=OSError)
        record = game()
        later = '2026-12-05T18:30:00Z'
        add_kickoff_weather({'games': {'g': record}}, CATALOG, {'g': prior}, later, fetch)
        fetch.assert_not_called()
        self.assertEqual(record['kickoff_weather'], prior['kickoff_weather'])
        changed = game('2026-12-06T21:30:00Z')
        add_kickoff_weather({'games': {'g': changed}}, CATALOG, {'g': prior}, later, fetch)
        fetch.assert_called_once()
        self.assertNotIn('kickoff_weather', changed)
        self.assertEqual(changed['weather_status'], 'unavailable')
        self.assertEqual(prior['venue'], copy.deepcopy(game()['venue']))

    def test_later_release_refreshes_aged_forecast_before_display_expiry(self):
        prior = game()
        prior['kickoff_weather'] = {**kickoff_period([PERIOD], KICKOFF), 'fetched_at': NOW}
        later = '2026-12-05T20:00:00Z'
        updated = {**prior['kickoff_weather'], 'fetched_at': later}
        fetch = Mock(return_value=updated)
        record = game()
        add_kickoff_weather({'games': {'g': record}}, CATALOG, {'g': prior}, later, fetch)
        fetch.assert_called_once_with([42.0909, -71.2643], KICKOFF, later)
        self.assertEqual(record['kickoff_weather'], updated)
