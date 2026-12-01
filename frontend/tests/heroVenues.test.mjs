import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { heroVenue } from '../src/heroVenues.ts';

const game = (home_team, details = {}) => ({game_id: 'fixture', season: 2026, home_team, ...details});

test('all 32 home teams resolve to 30 stadiums with existing midfield logo assets', () => {
  const logos = readdirSync(new URL('../public/logos', import.meta.url)).filter(file => !/^(OAK|SD|STL)\.png$/.test(file));
  const views = logos.map(file => heroVenue(game(file.slice(0, -4))));
  assert.equal(views.length, 32);
  assert.equal(new Set(views.map(view => view.venue.name)).size, 30);
  assert.ok(views.every(view => logos.includes(`${view.homeLogo}.png`) && view.venue.name));
  assert.equal(heroVenue(game('LA')).venue, heroVenue(game('LAC')).venue);
  assert.notEqual(heroVenue(game('NYG')).homeLogo, heroVenue(game('NYJ')).homeLogo);
});

test('international and neutral games use the scheduled venue without a home logo', () => {
  const archive = heroVenue(game('JAX', {game_id:'2026_06_HOU_JAX'}));
  assert.equal(archive.venue.name, 'Wembley Stadium');
  assert.equal(archive.homeLogo, null);
  const future = heroVenue(game('NYG', {venue:'Wembley Stadium',neutral_site:true}));
  assert.equal(future.venue, archive.venue);
  assert.equal(heroVenue(game('BUF', {venue:'New Venue',neutral_site:true})).venue.name, 'New Venue');
  assert.equal(heroVenue(game('BUF', {season:2025})).venue.name, 'Highmark Stadium (1973)');
});
