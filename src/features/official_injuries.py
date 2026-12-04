"""Read the NFL's season- and week-specific regular-season injury tables."""
import re
from urllib.request import Request, urlopen

from bs4 import BeautifulSoup

from src.features.injury_updates import normalized
from src.ml.refresh_performance import ALIASES, utcnow


def parse_weekly_report(html, predictions, source, observed_at):
    page = BeautifulSoup(html, 'html.parser')
    season, week = predictions['season'], predictions['week']
    if not page.title or f'Week {week} of the {season} Season' not in page.title.get_text():
        raise ValueError('NFL injury report does not match the target slate')
    by_matchup = {(g['away_team'], g['home_team']): g['game_id'] for g in predictions['games']}
    games = {}
    for unit in page.select('.nfl-o-injury-report__unit'):
        abbreviations = [node.get_text(strip=True) for node in unit.select('.nfl-c-matchup-strip__team-abbreviation')]
        matchup = tuple('ARI' if team == 'AZ' else ALIASES.get(team, team) for team in abbreviations)
        if matchup not in by_matchup:
            continue
        gid = by_matchup[matchup]
        names = [node.get_text(strip=True) for node in unit.select('.nfl-c-matchup-strip__team-fullname')]
        if gid in games or len(names) != 2 or len(set(names)) != 2:
            raise ValueError('Ambiguous matchup in NFL injury report')
        teams = dict(zip(names, matchup))
        rows = []
        identities = set()
        for table in unit.select('table.d3-o-reports--detailed'):
            title = table.find_previous(class_='d3-o-section-sub-title')
            if not title or title.get_text(strip=True) not in teams:
                raise ValueError('Unrecognized team injury table')
            team = teams[title.get_text(strip=True)]
            for record in table.select('tbody tr'):
                player, position, injury, practice, status = [
                    cell.get_text(' ', strip=True) for cell in record.select('td')]
                if not player or not position:
                    raise ValueError('Incomplete NFL player injury row')
                key = (team, normalized(player), position)
                if key in identities:
                    raise ValueError('Duplicate NFL player injury row')
                identities.add(key)
                rows.append(dict(name=player, position=position, team=team, injury=injury or None,
                                 practice=practice or None, designation=status or None))
        games[gid] = {'reports': rows}
    if not games:
        raise ValueError('NFL injury report returned no matching games')
    return dict(source=source, observed_at=observed_at, games=games)


def fetch_weekly_report(predictions, now=None):
    season, week = predictions['season'], predictions['week']
    source = f'https://www.nfl.com/injuries/league/{season}/REG{week}'
    try:
        with urlopen(Request(source, headers={'User-Agent': 'Intercepted/1.0'}), timeout=15) as response:
            if not re.fullmatch(r'https://www\.nfl\.com/injuries/league/\d{4}/REG\d+/?', response.geturl()):
                raise ValueError('NFL injury report redirected away from the weekly tables')
            html = response.read()
        return parse_weekly_report(html, predictions, source, now or utcnow()), None
    except (OSError, ValueError) as error:
        return {}, type(error).__name__
