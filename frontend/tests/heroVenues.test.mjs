import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { heroVenue } from '../src/heroVenues.ts';
import neutralProfiles from '../src/neutralStadiumProfiles.json' with { type: 'json' };
import { stadiumRenderFor } from '../src/stadiumRenderFor.ts';

const game = (home_team, details = {}) => ({game_id: 'fixture', season: 2026, home_team, ...details});

test('all 32 home teams resolve to 30 stadiums with existing midfield logo assets', () => {
  const logos = readdirSync(new URL('../public/logos', import.meta.url)).filter(file => file.endsWith(".png") && !/^(OAK|SD|STL)\.png$/.test(file));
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


const artwork = (team, season = 2026, details = {}) => {
  const {venue, homeLogo} = heroVenue(game(team, {season, ...details}));
  return stadiumRenderFor(venue.name, season, homeLogo);
};

test('every home venue besides the full Superdome render has one matching bowl asset', () => {
  const teams = readdirSync(new URL('../public/logos', import.meta.url))
    .filter(file => file.endsWith(".png") && !/^(OAK|SD|STL)\.png$/.test(file))
    .map(file => file.slice(0,-4));
  const files = new Set(readdirSync(new URL('../public/stadiums', import.meta.url)));
  const expected = new Set();
  for (const team of teams.filter(team => team !== 'NO')) {
    const render = artwork(team);
    assert.ok(render, `Missing render for ${team}`);
    expected.add(`${render.slug}.webp`);
  }
  assert.equal(expected.size, 29);
  for (const [slug, {venue}] of Object.entries(neutralProfiles)) {
    assert.equal(stadiumRenderFor(venue, 2026, null)?.slug, slug);
    assert.equal(stadiumRenderFor(venue, 2025, null), undefined);
    assert.equal(stadiumRenderFor(venue, 2027, null), undefined);
    expected.add(slug + '.webp');
  }
  expected.add("highmark-1973.webp");
  expected.add("everbank-pre-renovation.webp");
  assert.deepEqual(expected, files);
  assert.equal(artwork('LA'), artwork('LAC'));
  assert.equal(artwork('NYG'), artwork('NYJ'));
  assert.equal(artwork('BUF').surface, 'grass');
  assert.equal(artwork('NYJ').surface, 'turf');
});

test('historic, neutral-site and changed venues skip current venue artwork', () => {
  assert.equal(artwork('BUF', 2025)?.slug, 'highmark-1973');
  assert.equal(artwork('JAX', 2025)?.slug, 'everbank-pre-renovation');
  assert.equal(artwork('BUF', 2013), undefined);
  assert.equal(artwork('LAC', 2026, {venue:'SoFi Stadium', neutral_site:true}), undefined);
  assert.equal(artwork('JAX', 2027), undefined);
  assert.equal(artwork('TEN', 2027), undefined);
});

test('unknown relocated venues preserve the scheduled name without borrowing home art', () => {
  assert.equal(heroVenue(game('ARI', {venue:'Alternate Field'})).venue.name, 'Alternate Field');
  assert.equal(artwork('ARI', 2026, {venue:'Alternate Field'}), undefined);
});
