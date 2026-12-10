import test from 'node:test';
import assert from 'node:assert/strict';
import { regularParlayEstimate, sameGameBookQuote } from '../src/sameGameBookQuote.ts';

test('reception thresholds bind only to the chosen book and exact saved line', () => {
  const id = '2026_14_NO_CAR', kickoff = '2026-12-13T18:00:00Z';
  const saved = '2026-12-12T18:00:00Z';
  const leg = {stat:'receptions',threshold:1,player_id:'tt',name:'Tommy Tremble',team:'CAR',label:'1+ receptions',probability:.919};
  const market = {key:'player_receptions_alternate',last_update:saved,outcomes:[
    {description:'Tommy Tremble',name:'Over',point:.5,price:-220},
    {description:'Tommy Tremble',name:'Over',point:1.5,price:-140},
  ]};
  const feeds = {games:null,props:{games:{[id]:{
    kickoff,home_team:'CAR',away_team:'NO',observed_at:saved,by_book:{betrivers:[market]},
  }}}};
  const get = (l, book, now=Date.parse(saved)) => sameGameBookQuote(l,id,kickoff,book,feeds,now);
  assert.equal(get(leg,'betrivers').odds,-220);
  assert.equal(get({...leg,threshold:2},'betrivers').odds,-140);
  assert.equal(get({...leg,threshold:3},'betrivers'),null);
  assert.equal(get(leg,'fanduel'),null);
  assert.equal(get(leg,'betrivers',Date.parse(kickoff)),null);
  assert.equal(get({...leg,stat:'receiving_tds'},'betrivers'),null);
});

test('regular parlay returns include stake and require every valid leg', () => {
  const legs = [{odds:-200},{odds:120}];
  const estimate = regularParlayEstimate(legs,10);
  assert.equal(estimate.returned.toFixed(2),'33.00');
  assert.equal(estimate.profit.toFixed(2),'23.00');
  assert.equal(regularParlayEstimate([legs[0],null],10),null);
  assert.equal(regularParlayEstimate(legs,0),null);
});
