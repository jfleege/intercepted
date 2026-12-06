import assert from 'node:assert/strict';
import test from 'node:test';
import { parseLiveMatchup, parseLiveStats, spotPosition } from '../src/liveMatchup.ts';

const game = {season:2026,week:13,game_date:'2026-12-06',home_team:'ARI',away_team:'PHI'};
const fixture = () => ({season:{year:2026,type:2},week:{number:13},events:[{
  id:'401873104',date:'2026-12-06T21:05Z',
  status:{period:1,displayClock:'1:27',type:{name:'STATUS_IN_PROGRESS',state:'in',completed:false,detail:'1:27 - 1st Quarter'}},
  competitions:[{competitors:[{homeAway:'home',score:'3',team:{abbreviation:'ARI',id:'22'}},{homeAway:'away',score:'7',team:{abbreviation:'PHI',id:'21'}}],
    situation:{possession:'22',down:2,possessionText:'PHI 29',shortDownDistanceText:'2nd & 9',
      lastPlay:{id:'125',text:'Official Timeout',probability:{homeWinPercentage:.4894,awayWinPercentage:.5106,tiePercentage:0}}}}]
}]});

test('maps opponent territory on a fixed field and validates live probability', () => {
  const feed=fixture();
  const live=parseLiveMatchup(feed,game);
  assert.equal(live.homeScore,'3');
  assert.equal(live.possession,'home');
  assert.equal(live.fieldPosition,71);
  assert.equal(live.down,'2nd & 9');
  assert.equal(live.latestPlay,'Official Timeout');
  assert.deepEqual(live.probability,{home:.4894,away:.5106,tie:0});
  assert.equal(spotPosition('ARI 29',game),29);
  assert.equal(spotPosition('50',game),50);
  assert.equal(spotPosition('NYG 25',game),null);
});

test('turnovers follow explicit possession, while kickoffs and halftime suppress ball spot', () => {
  const feed=fixture(), event=feed.events[0], situation=event.competitions[0].situation;
  situation.possession='21';
  assert.equal(parseLiveMatchup(feed,game).possession,'away');
  situation.down=-1;
  assert.equal(parseLiveMatchup(feed,game).fieldPosition,null);
  situation.down=2;
  event.status.type.name='STATUS_HALFTIME';
  assert.equal(parseLiveMatchup(feed,game).possession,null);
  event.status.type={name:'STATUS_FINAL',state:'post',completed:true};
  const final=parseLiveMatchup(feed,game);
  assert.equal(final.state,'final');
  assert.equal(final.probability,null);
  assert.equal(final.fieldPosition,null);
});

test('rejects ambiguous events and drops unsupported probability fields', () => {
  const feed=fixture();
  feed.events[0].competitions[0].situation.lastPlay.probability.homeWinPercentage=94;
  assert.equal(parseLiveMatchup(feed,game).probability,null);
  feed.events.push(feed.events[0]);
  assert.throws(()=>parseLiveMatchup(feed,game),/could not be verified/);
});

test('stats require matching event and both team identities', () => {
  const statistics=[{name:'totalYards',displayValue:'23'}];
  const summary={header:{id:'401873104'},boxscore:{teams:[
    {homeAway:'away',team:{abbreviation:'PHI'},statistics},
    {homeAway:'home',team:{abbreviation:'ARI'},statistics},
  ]}};
  assert.deepEqual(parseLiveStats(summary,'401873104',game),[{label:'Total yards',away:'23',home:'23'}]);
  assert.deepEqual(parseLiveStats(summary,'different',game),[]);
});

test('draws a verified drive and line to gain without carrying the previous drive through a turnover', () => {
  const feed = fixture(), situation = feed.events[0].competitions[0].situation;
  situation.distance = 9;
  situation.lastPlay.end = {team:{id:'22'}};
  situation.lastPlay.drive = {start:{text:'ARI 40'},description:'6 plays, 31 yards, 3:25'};
  const home = parseLiveMatchup(feed,game);
  assert.deepEqual(home.drive,{start:40,summary:'6 plays, 31 yards, 3:25'});
  assert.equal(home.firstDown,80);
  situation.possession = '21';
  assert.equal(parseLiveMatchup(feed,game).drive,null);
  assert.equal(parseLiveMatchup(feed,game).firstDown,62);
  situation.distance = 99;
  assert.equal(parseLiveMatchup(feed,game).firstDown,null);
});
