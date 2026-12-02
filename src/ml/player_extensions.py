"""Chronological experimental usage and threshold candidates; no original forecasts rewritten."""
import json
import argparse
import hashlib
import time
from pathlib import Path
from datetime import datetime, timezone
import numpy as np
from src.ml.refresh_performance import ROOT, kickoff, stamp, write_json
from src.ml.projection_features import build_history, player_features, team_summary, KINDS, USAGE, day, running_back_receiving_rows
from src.ml.projection_models import fit_event, predict_event, fit_regression, predict_regression, PLAYER_FEATURES
from src.features.player_pool import matchup_pool

THRESHOLDS = {
 'passing': [150, 175, 200, 225, 250, 275, 300],
 'rushing': [20, 25, 35, 50, 60, 75, 90, 100],
 'receiving': [15, 20, 25, 30, 35, 40, 50, 60, 75, 90, 100],
 'rb_receiving': [10, 15, 20, 25, 30, 35, 40, 50, 60],
}

PASS_ATTEMPT_THRESHOLDS = (20, 25, 30, 35, 40)


def threshold_specs(kind):
 specs = [(kind, line, 'yards') for line in THRESHOLDS[kind]]
 if kind == 'passing':
  specs.extend(('passing_attempts', line, 'opportunities') for line in PASS_ATTEMPT_THRESHOLDS)
 return specs


def predict_thresholds(kind, fitted, role_models, x, role_x):
 rows = []
 for line in THRESHOLDS.get(kind, PASS_ATTEMPT_THRESHOLDS):
  role = role_models.get((kind,line)) if role_x else None
  model = role or fitted.get((kind,line))
  if model:
   probability = float(predict_event(model,[{'x':role_x if role else x}])[0])
   basis = 'role_aware' if role else 'conditional_baseline'
   if rows and probability > rows[-1]['probability']:
    probability, basis = rows[-1]['probability'], rows[-1]['basis']
   rows.append({'threshold':line,'probability':round(probability,6),'basis':basis})
 return rows


def run(cache):
 import polars as pl
 now=datetime.now(timezone.utc).isoformat()
 slate=json.loads((ROOT/'frontend/public/predictions.json').read_text())
 if slate['season']<2026:raise ValueError('Extension evaluation requires forecasts after the fixed 2025 development year')
 def source(name):
  historical=cache/f'{name}-through-{slate["season"]-1}.parquet';current=cache/f'{name}-{slate["season"]}.parquet'
  paths=[historical,current] if historical.exists() and current.exists() else [cache/f'{name}.parquet']
  return [row for path in paths for row in pl.read_parquet(path).to_dicts()]
 schedules=source('schedules')
 players=source('players')
 # Only records earlier than the active forecast week are admitted.
 _,rows,teams,histories=build_history(schedules,players,slate['season'],slate['week'],now)
 lookup={(r['player_id'],int(r['season']),int(r['week'])):r for r in players}
 for r in rows:r['opportunities']=float(lookup[(r['player_id'],r['season'],r['week'])].get(USAGE[r['kind']]) or 0)
 watch=json.loads((ROOT/'frontend/public/players_watch.json').read_text())
 contexts=json.loads((ROOT/'frontend/public/forecast_insights.json').read_text())
 directory=json.loads((ROOT/'frontend/public/player_intelligence.json').read_text())
 latest={p['player_id']:max((h['game_id'] for h in p.get('history',[])),default=None) for p in directory.get('players',[])}
 from src.features.pregame_roles import Roles
 import nflreadpy as nfl
 depth_path=cache/'timestamped-depth.parquet'
 if not depth_path.exists() or time.time()-depth_path.stat().st_mtime>86400:nfl.load_depth_charts([2025,slate['season']]).write_parquet(depth_path)
 roles=Roles(pl.read_parquet(depth_path).to_dicts())
 schedule_by_id={g['game_id']:g for g in schedules}
 role_columns=PLAYER_FEATURES+['depth_rank']
 rows.extend({**row, 'kind':'rb_receiving'} for row in running_back_receiving_rows(rows))
 for row in rows:
  raw=lookup[(row['player_id'],row['season'],row['week'])]
  g=schedule_by_id[row['game_id']]
  role=roles.lookup(raw.get('team',raw.get('recent_team')),row['player_id'],kickoff(g),row['position'])
  row['role_x']={**row['x'],'depth_rank':role['rank']} if role else None
 fitted={};validation=[];role_fitted={};role_thresholds={}
 for kind in THRESHOLDS:
  group=[r for r in rows if r['kind']==kind]
  train=[r for r in group if r['season']<=2023]
  cal=[r for r in group if r['season']==2024]
  test=[r for r in group if r['season']==2025]
  if min(len(train),len(cal),len(test))<100:continue
  if kind != 'rb_receiving':
   usage=fit_regression(train,cal,PLAYER_FEATURES,'opportunities')
   pred=predict_regression(usage,test);y=np.array([r['opportunities'] for r in test]);base=np.array([r['x']['recent_usage'] for r in test])
   mae=float(np.mean(abs(pred-y)));baseline=float(np.mean(abs(base-y)))
   validation.append({'kind':kind,'target':'usage','samples':len(test),'mae':mae,'baseline_mae':baseline,'promoted':mae<baseline})
   fitted[(kind,'usage')]=usage if mae<baseline else None
  role_rows=[{**r,'x':r['role_x']} for r in group if r.get('role_x')]
  role_train=[r for r in role_rows if r['season']==2025 and r['week']<=12]
  role_cal=[r for r in role_rows if r['season']==2025 and r['week']>12]
  role_test=[r for r in role_rows if r['season']==slate['season']]
  if kind != 'rb_receiving' and min(len(role_train),len(role_cal),len(role_test))>=40:
   candidate=fit_regression(role_train,role_cal,role_columns,'opportunities')
   role_blind=fit_regression(role_train,role_cal,PLAYER_FEATURES,'opportunities')
   blind_error=float(np.mean(abs(predict_regression(role_blind,role_test)-np.array([r['opportunities'] for r in role_test]))))
   rp=predict_regression(candidate,role_test)
   regular=predict_regression(usage,[{**r,'x':{k:r['x'][k] for k in PLAYER_FEATURES}} for r in role_test])
   ry=np.array([r['opportunities'] for r in role_test]);recent=np.array([r['x']['recent_usage'] for r in role_test])
   error=float(np.mean(abs(rp-ry)));regular_error=float(np.mean(abs(regular-ry)));recent_error=float(np.mean(abs(recent-ry)))
   promoted=error<min(regular_error,recent_error,blind_error)
   role_fitted[kind]=candidate if promoted else None
   validation.append({'kind':kind,'target':'role_usage','samples':len(role_test),'mae':error,'baseline_mae':recent_error,'regular_usage_mae':regular_error,'role_blind_mae':blind_error,'promoted':promoted,'fit':'2025 through W12','calibration':'2025 W13–18','evaluation':f'{slate["season"]} completed weeks; development gate, not prospective validation'})
  for stat,threshold,actual_field in threshold_specs(kind):
   for r in group:r['threshold_event']=int(r[actual_field]>=threshold)
   if any(len({r['threshold_event'] for r in subset})<2 for subset in (train,cal)):continue
   model=fit_event(train,cal,'threshold_event');p=predict_event(model,test)
   actual=np.array([r['threshold_event'] for r in test]);rate=np.mean([r['threshold_event'] for r in cal])
   brier=float(np.mean((p-actual)**2));baseline=float(np.mean((rate-actual)**2))
   validation.append({'kind':stat,'target':threshold,'samples':len(test),'brier':brier,'baseline_brier':baseline,'promoted':brier<baseline})
   fitted[(stat,threshold)]=model if brier<baseline else None
   if min(len(role_train),len(role_cal),len(role_test))>=40:
    for subset in [role_train,role_cal,role_test]:
     for r in subset:r['threshold_event']=int(r[actual_field]>=threshold)
    if all(len({r['threshold_event'] for r in subset})==2 for subset in [role_train,role_cal]):
     candidate=fit_event(role_train,role_cal,'threshold_event',role_columns)
     role_blind=fit_event(role_train,role_cal,'threshold_event')
     blind_error=float(np.mean((predict_event(role_blind,role_test)-np.array([r['threshold_event'] for r in role_test]))**2))
     rp=predict_event(candidate,role_test);actual=np.array([r['threshold_event'] for r in role_test])
     standard=predict_event(model,[{**r,'x':{k:r['x'][k] for k in PLAYER_FEATURES}} for r in role_test])
     error=float(np.mean((rp-actual)**2));standard_error=float(np.mean((standard-actual)**2));rate=np.mean([r['threshold_event'] for r in role_cal]);baseline_error=float(np.mean((rate-actual)**2))
     promoted=error<min(standard_error,baseline_error,blind_error)
     role_thresholds[(stat,threshold)]=candidate if promoted else None
     validation.append({'kind':stat,'target':f'role_threshold_{threshold}','samples':len(role_test),'brier':error,'baseline_brier':baseline_error,'regular_brier':standard_error,'role_blind_brier':blind_error,'promoted':promoted})
 now=datetime.now(timezone.utc).isoformat()
 games={r['game_id']:r for r in schedules};output=[]
 slate_games={g['game_id']:g for g in slate['games']}
 for gid,game in watch.get('games',{}).items():
  g=games.get(gid)
  if not g or gid not in slate_games or stamp(kickoff(g))<=stamp(now):continue
  for side,other in [('home','away'),('away','home')]:
   team=g[f'{side}_team'];opp=g[f'{other}_team']
   own=team_summary(teams,team,slate['season'],day(g));opponent=team_summary(teams,opp,slate['season'],day(g))
   for player in matchup_pool(slate_games[gid], side, game):
    kind=KINDS.get(player['position']);history=histories.get(player['player_id'],[])
    if not kind:continue
    # Do not publish from an older cache when the public directory has newer appearances.
    current_games={r['game_id'] for r in rows if r['player_id']==player['player_id']}
    if latest.get(player['player_id']) and latest[player['player_id']] not in current_games:continue
    x=player_features(history,kind,player['position'],slate['season'],own,opponent,side=='home',slate['week'])
    if not x:continue
    contexts_for=[c for c in contexts.get('players',[]) if c['game_id']==gid and c['player_id']==player['player_id']]
    from src.features.player_context import within
    c=contexts_for[0] if len(contexts_for)==1 else None
    if c and (c.get('team')!=team or c.get('opponent')!=opp or not c.get('kickoff') or stamp(c['kickoff'])!=stamp(kickoff(g))):c=None
    out=bool(c and contexts.get('season')==slate['season'] and contexts.get('week')==slate['week'] and within(contexts.get('exported_at'),now) and c['availability']['status']=='Out' and c['availability']['blocked'] and within(c['availability'].get('observed_at'),now))
    model=fitted.get((kind,'usage'))
    role_model=role_fitted.get(kind)
    role_current=bool(c and contexts.get('season')==slate['season'] and contexts.get('week')==slate['week'] and c.get('team')==team and c.get('opponent')==opp and stamp(c.get('kickoff'))==stamp(kickoff(g)) and within(contexts.get('exported_at'),now) and within(c['starter'].get('updated_at'),now) and (c['starter'].get('rank') is not None or c['starter'].get('status')=='confirmed'))
    role_rank=1 if role_current and c['starter'].get('status')=='confirmed' else c['starter']['rank'] if role_current else None
    role_x={**x,'depth_rank':role_rank} if role_current else None
    role_usage=float(predict_regression(role_model,[{'x':role_x}])[0]) if role_model and role_x else None
    thresholds=predict_thresholds(kind,fitted,role_thresholds,x,role_x) if not out else []
    attempt_thresholds=predict_thresholds('passing_attempts',fitted,role_thresholds,x,role_x) if kind=='passing' and not out else []
    receiving_thresholds=[]
    if kind=='rushing' and not out:
     receiving_x=player_features(history,'receiving',player['position'],slate['season'],own,opponent,side=='home',slate['week'])
     receiving_role_x={**receiving_x,'depth_rank':role_rank} if role_current else None
     receiving_thresholds=predict_thresholds('rb_receiving',fitted,role_thresholds,receiving_x,receiving_role_x)
    output.append({'game_id':gid,'player_id':player['player_id'],'team':team,'opponent':opp,'kickoff':kickoff(g),'kind':kind,'usage_field':USAGE[kind], 'usage':0 if out else round(role_usage,1) if role_usage is not None else round(float(predict_regression(model,[{'x':x}])[0]),1) if model else None,'usage_status':'reported_out' if out else 'role_aware_conditional' if role_usage is not None else 'conditional_model' if model else 'baseline_not_beaten','baseline_usage':x['recent_usage'],'thresholds':thresholds,**({'attempt_thresholds':attempt_thresholds} if kind=='passing' else {}),**({'receiving_thresholds':receiving_thresholds} if kind=='rushing' else {}),'role_adjustment':'Timestamped depth-rank model passed development gate' if role_usage is not None else 'Role candidate not promoted or fresh unambiguous role evidence unavailable; base estimate retained', 'role_rank':role_rank,'role_evidence':c['starter'] if role_current else None,'availability_evidence':c['availability'] if c else None})
 now=datetime.now(timezone.utc).isoformat()
 output=[p for p in output if stamp(p['kickoff'])>stamp(now)]
 report={'schema_version':1,'season':slate['season'],'week':slate['week'],'generated_at':now,'version':'player-extensions:'+hashlib.sha256(Path(__file__).read_bytes()+(ROOT/'src/features/pregame_roles.py').read_bytes()+(ROOT/'src/ml/projection_models.py').read_bytes()+(ROOT/'src/ml/projection_features.py').read_bytes()+json.dumps(validation,sort_keys=True).encode()).hexdigest()[:16],'policy':'Experimental conditional-on-appearing estimates. Base models fit through 2023, calibrate 2024, evaluate 2025. Timestamped role candidates fit 2025 through W12, calibrate W13–18, evaluate completed current-season appearances. Development gates, not independent prospective validation. No heuristic injury penalties or inferred participation probabilities. Original forecasts unchanged. Thresholds use the observed yardage or passing-attempt count >= target; unsupported targets unavailable.','validation':validation,'players':output}
 archive=ROOT/'data/tracking/player_extensions'/f"{hashlib.sha256(json.dumps(report,sort_keys=True).encode()).hexdigest()}.json"
 if not archive.exists():write_json(archive,report)
 write_json(ROOT/'frontend/public/player_extensions.json',report)
 print(json.dumps({'players':len(output),'validation':validation},indent=2))

if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--cache',type=Path,default=ROOT/'data/raw/research');args=parser.parse_args();run(args.cache)
