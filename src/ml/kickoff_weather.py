"""NWS point forecasts for verified outdoor venue coordinates."""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from urllib.request import Request, urlopen

from src.ml.refresh_performance import stamp

CACHE_AGE = timedelta(hours=3)
DISPLAY_AGE = timedelta(hours=18)
FORECAST_WINDOW = timedelta(days=7)
NWS = 'https://api.weather.gov'


def read_nws(url):
    request = Request(url, headers={
        'User-Agent': 'Intercepted (https://github.com/jfleege/intercepted)',
        'Accept': 'application/geo+json',
    })
    with urlopen(request, timeout=8) as response:
        return json.load(response)


def kickoff_period(periods, kickoff):
    """Match the actual kickoff instant, including minute offsets and DST."""
    target = stamp(kickoff)
    for period in periods:
        try:
            if not stamp(period['startTime']) <= target < stamp(period['endTime']):
                continue
            temperature, summary = period['temperature'], period['shortForecast']
            if type(temperature) not in (float, int) or period['temperatureUnit'] != 'F' or not isinstance(summary, str) or not summary.strip():
                continue
            return {'temperature_f': round(temperature), 'summary': summary.strip(),
                    'valid_from': period['startTime'], 'valid_to': period['endTime']}
        except (KeyError, TypeError, ValueError, OverflowError):
            continue
    return None


def fetch_weather(coordinates, kickoff, now):
    latitude, longitude = coordinates
    point = read_nws(f'{NWS}/points/{latitude},{longitude}')
    source = point['properties']['forecastHourly']
    if not re.fullmatch(r'https://api\.weather\.gov/gridpoints/[A-Z]+/\d+,\d+/forecast/hourly', source):
        raise ValueError('Unrecognized NWS hourly forecast URL')
    properties = read_nws(source)['properties']
    period = kickoff_period(properties['periods'], kickoff)
    if period:
        return {**period, 'source': source, 'fetched_at': now}
    return None


def cached_forecast(record, previous, now):
    if (record['kickoff'], record['venue'].get('id')) != (previous.get('kickoff'), previous.get('venue', {}).get('id')):
        return None
    weather = previous.get('kickoff_weather')
    if not weather:
        return None
    try:
        start = stamp(record['kickoff'])
        age = stamp(now) - stamp(weather['fetched_at'])
        if timedelta(0) <= age <= DISPLAY_AGE and stamp(weather['valid_from']) <= start < stamp(weather['valid_to']):
            return weather
    except (KeyError, TypeError, ValueError):
        pass
    return None


def add_kickoff_weather(schedule, catalog, previous, now, fetch=fetch_weather):
    def enrich(item):
        gid, game = item
        venue = game.get('venue')
        if not venue:
            return
        metadata = catalog.get(venue['name'], {})
        if venue.get('city', '').casefold() not in {city.casefold() for city in metadata.get('cities', [])}:
            return
        venue['roof'] = metadata['roof']
        if venue['roof'] != 'outdoor':
            return
        lead = stamp(game['kickoff']) - stamp(now)
        if lead <= timedelta(0):
            return
        coords = metadata.get('coordinates') if venue.get('country') == 'USA' else None
        if not coords:
            return
        if lead > FORECAST_WINDOW:
            game['weather_status'] = 'outside_window'
            return
        cached = cached_forecast(game, previous.get(gid, {}), now)
        weather = cached
        if not cached or stamp(now) - stamp(cached['fetched_at']) >= CACHE_AGE:
            try:
                weather = fetch(coords, game['kickoff'], now)
            except (OSError, ValueError, KeyError, TypeError):
                # Keep a recent, kickoff-matched forecast through temporary provider outages.
                weather = cached
        if weather:
            game['kickoff_weather'] = weather
        else:
            game['weather_status'] = 'unavailable'

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(enrich, schedule['games'].items()))
