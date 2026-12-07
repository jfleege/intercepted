import Segmented from './Segmented';
import {ForecastMonitor} from './ForecastInsightPanels';
import { usePageActive } from "./pageActivity";
import LoadingSurface from "./LoadingSurface";
import { fetchSnapshot } from "./snapshotCache";
import { useEffect, useRef, useState } from 'react';
import WinnerPerformance from './WinnerPerformance';
import PerformanceMetricCard from './PerformanceMetricCard';
import type { MetricCardProps } from './PerformanceMetricCard';
import { completedWeekMetrics } from './performanceWeeks';
import { MODEL_LABELS } from './predictionModels';
import type { Model } from './predictionModels';
import './PerformanceHub.css';

type Family = 'all'|'winners'|'scoring'|'yardage'|'touchdowns';
type Health = {status:string; reason:string; minimum:number; unit:string; samples:number; windows:{samples:number;model_error:number;baseline_error:number;relative_error:number|null;start:string;end:string}[]};
type RecordRow={season:number;week:number;version:string;kickoff?:string;grade?:string|null;loss?:number|null;family:string;target:string;label:string;prediction:number|null;actual:number|null;error:number|null;status:string};
type WinnerMetrics = {games:number; accuracy:number; brier:number; log_loss:number};
type WinnerWindow = WinnerMetrics & {season:number; weeks:[number,number]};
type WinnerComparison = {latest:WinnerWindow|null; prior:WinnerWindow|null; comparisons:{target:string; model:WinnerMetrics; reference:WinnerMetrics}[]};
type HealthPoint={period:string;error:number;samples:number;games:number;partial?:boolean};
type Group={descriptive_trend?:HealthPoint[];latest_saved?:[number,number]|null;latest_graded?:[number,number]|null;comparison?:WinnerComparison|null;family:string;target:string;version:string;versions:string[];samples:number;games:number;counts:Record<string,number>;error:number|null;baseline_error:number|null;paired_error:number|null;baseline_samples:number;bias:number|null;coverage:number|null;range_width:number|null;range_samples:number;accuracy:number|null;log_loss:number|null;rmse:number|null;health:Health;trend:{n:number;loss:number;label:string;date:string;prediction:number;actual:number}[];calibration:{bin:string;samples:number;predicted:number;observed:number;lower:number;upper:number}[]};
type Payload={schema_version:number;updated_at:string;research_updated_at?:string;research_retained?:boolean;winner_updated_at?:string|null;datasets:{verified:{rows:RecordRow[];groups:Group[]}}};
const labels:Record<string,string>={team_points:'Team points',total:'Game total',margin:'Home margin',passing:'Passing yards',rushing:'Rushing yards',receiving:'Receiving yards',any_td:'1+ rushing/receiving TD',pass_td:'1+ passing TD',receptions:'Receptions'};
const name=(target:string)=>labels[target]??MODEL_LABELS[target.replace('winner:','') as Model]??target;
const number=(v:number|null|undefined,d=2)=>typeof v==='number'&&Number.isFinite(v)?v.toFixed(d):'—';
const percent=(v:number|null|undefined)=>typeof v==='number'?`${(v*100).toFixed(1)}%`:'—';
const statusNames:Record<string,string>={sample_building:'Sample building',version_required:'Multiple versions',baseline_unavailable:'Baseline unavailable',review:'Review flagged',watch:'Watch',monitoring:'Monitoring'};
function useWidth(){const ref=useRef<HTMLDivElement>(null);const [width,setWidth]=useState(400);useEffect(()=>{const node=ref.current;if(!node)return;const observer=new ResizeObserver(([entry])=>setWidth(Math.max(200,entry.contentRect.width)));observer.observe(node);return()=>observer.disconnect();},[]);return {ref,width};}
function Empty({children}:{children:React.ReactNode}){return <p className="ph-empty">{children}</p>;}
function Trend({group}:{group?:Group}){
 const {ref,width}=useWidth();const values=group?.trend??[];const right=width-14,left=46,top=20,bottom=160;
 const max=Math.max(.01,...values.map(v=>v.loss))*1.1;const x=(n:number)=>left+(n-1)/Math.max(1,values.length-1)*(right-left),y=(v:number)=>bottom-v/max*(bottom-top);
 return <div ref={ref}>{!values.length?<Empty>No graded forecasts for this selection yet.</Empty>:<svg className="ph-chart" viewBox={`0 0 ${width} 198`} role="img" aria-label={`${name(group!.target)} cumulative ${group!.family==='touchdowns'?'Brier error':'absolute error'} across ${values.length} graded estimates.`}>{[0,max/2,max].map((v,i)=><g key={i}><line x1={left} x2={right} y1={y(v)} y2={y(v)}/><text x={left-6} y={y(v)+4} textAnchor="end">{number(v,group!.family==='touchdowns'?3:1)}</text></g>)}<polyline className="ph-model-line" points={values.map(v=>`${x(v.n)},${y(v.loss)}`).join(' ')}/>{values.length===1&&<circle className="ph-dot" cx={x(1)} cy={y(values[0].loss)} r="4"/>}<text x={left} y="182">Estimate 1</text><text x={right} y="182" textAnchor="end">{values.length} graded</text></svg>}</div>;
}
function WinnerAccuracy({group}:{group?:Group}){
 const {ref,width}=useWidth();const rows=group?.trend??[];let correct=0,home=0;const points:{n:number;accuracy:number;baseline:number;correct:boolean}[]=[];for(const [i,r] of rows.entries()){correct+=Number((r.prediction>=.5)===!!r.actual);home+=r.actual;points.push({n:i+1,accuracy:correct/(i+1),baseline:home/(i+1),correct:(r.prediction>=.5)===!!r.actual});}const left=43,right=width-16,bottom=158,top=22,x=(n:number)=>left+(n-1)/Math.max(1,points.length-1)*(right-left),y=(v:number)=>bottom-v*(bottom-top);
 return <div ref={ref}>{!points.length?<Empty>Winner trajectories need final, non-tied games.</Empty>:<><svg className="ph-chart" viewBox={`0 0 ${width} 198`} role="img" aria-label={`Cumulative winner accuracy over ${points.length} games. Cyan model, dashed always-home baseline.`}>{[0,.5,1].map(v=><g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)}/><text x={left-6} y={y(v)+4} textAnchor="end">{v*100}%</text></g>)}<polyline className="ph-reference ph-no-fill" points={points.map(p=>`${x(p.n)},${y(p.baseline)}`).join(' ')}/><polyline className="ph-model-line" points={points.map(p=>`${x(p.n)},${y(p.accuracy)}`).join(' ')}/>{points.length===1&&<circle className="ph-dot" cx={x(1)} cy={y(points[0].accuracy)} r="4"/>}<text x={left} y="183">Game 1</text><text x={right} y="183" textAnchor="end">Game {points.length}</text></svg><div className="ph-form">{points.slice(-40).map((p,i)=><span key={i} className={p.correct?'ph-win':'ph-loss'}>{p.correct?'W':'L'}</span>)}</div></>}<p className="ph-muted">Cyan: model. Dashed: always-home pick on the same games. Early samples are descriptive, not evidence of sustained accuracy.</p></div>;
}
function Scatter({rows}:{rows:RecordRow[]}){
 const {ref,width}=useWidth();const points=rows.filter(r=>r.status==='graded'&&r.prediction!=null&&r.actual!=null);const values=points.flatMap(r=>[r.prediction!,r.actual!]);const low=Math.min(0,...values),high=Math.max(1,...values)*1.05,left=44,right=width-16,top=22,bottom=159;const x=(v:number)=>left+(v-low)/(high-low)*(right-left),y=(v:number)=>bottom-(v-low)/(high-low)*(bottom-top);
 return <div ref={ref}>{!points.length?<Empty>Final outcomes will populate this plot.</Empty>:<svg className="ph-chart" viewBox={`0 0 ${width} 202`} role="img" aria-label={`Projected versus actual values for ${points.length} estimates. Hover over a point for the matchup and values.`}>{[low,(low+high)/2,high].map((v,i)=><g key={i}><line x1={left} x2={right} y1={y(v)} y2={y(v)}/><text x={left-6} y={y(v)+4} textAnchor="end">{number(v,0)}</text><text x={x(v)} y="179" textAnchor={i===0?'start':i===2?'end':'middle'}>{number(v,0)}</text></g>)}<line className="ph-reference" x1={left} y1={bottom} x2={right} y2={top}/>{points.map((r,i)=><circle key={i} className="ph-dot" cx={x(r.prediction!)} cy={y(r.actual!)} r="3.5"><title>{r.label}: projected {r.prediction}, actual {r.actual}</title></circle>)}<text x={left} y="13">Actual</text><text x={(left+right)/2} y="198" textAnchor="middle">Projected</text></svg>}</div>;
}
function Calibration({group}:{group?:Group}){
 const {ref,width}=useWidth();const bins=group?.calibration??[];const left=43,right=width-20,top=22,bottom=159,x=(v:number)=>left+v*(right-left),y=(v:number)=>bottom-v*(bottom-top);
 return <div ref={ref}>{!bins.length?<Empty>Probability reliability needs graded event outcomes.</Empty>:<svg className="ph-chart" viewBox={`0 0 ${width} 202`} role="img" aria-label="Predicted and observed event probabilities, with 95% Wilson intervals and bin sample counts.">{[0,.5,1].map(v=><g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)}/><text x={left-6} y={y(v)+4} textAnchor="end">{v*100}%</text><text x={x(v)} y="178" textAnchor={v===0?'start':v===1?'end':'middle'}>{v*100}%</text></g>)}<line className="ph-reference" x1={left} x2={right} y1={bottom} y2={top}/>{bins.map(b=><g key={b.bin}><line className="ph-interval" x1={x(b.predicted)} x2={x(b.predicted)} y1={y(b.lower)} y2={y(b.upper)}/><circle className="ph-dot" cx={x(b.predicted)} cy={y(b.observed)} r="4"><title>{b.bin}: n={b.samples}; predicted {percent(b.predicted)}, observed {percent(b.observed)}; interval {percent(b.lower)}–{percent(b.upper)}</title></circle></g>)}<text x={(left+right)/2} y="198" textAnchor="middle">Predicted probability; observed rate on Y</text></svg>}<div className="ph-table-wrap"><table><thead><tr><th>Bin</th><th>n</th><th>Predicted</th><th>Observed</th><th>95% interval</th></tr></thead><tbody>{bins.map(b=><tr key={b.bin}><td>{b.bin}</td><td>{b.samples}</td><td>{percent(b.predicted)}</td><td>{percent(b.observed)}</td><td>{percent(b.lower)}–{percent(b.upper)}</td></tr>)}</tbody></table></div></div>;
}
function Comparison({groups}:{groups:Group[]}){return <>{groups.length?groups.map(g=>{const max=Math.max(1,g.paired_error??0,g.baseline_error??0);return <div className="ph-comparison" key={g.target}><h3>{name(g.target)}</h3>{g.baseline_samples?<><div className="ph-bar-row"><span>Model</span><div className="ph-track"><i style={{width:`${(g.paired_error??0)/max*100}%`}}/></div><b>{number(g.paired_error,1)}</b></div><div className="ph-bar-row"><span>Baseline</span><div className="ph-track"><i className="ph-baseline-bar" style={{width:`${(g.baseline_error??0)/max*100}%`}}/></div><b>{number(g.baseline_error,1)}</b></div><small>{g.baseline_samples} paired estimates · same outcomes · lower is better</small></>:<p className="ph-muted">No paired baseline was saved for these forecasts.</p>}</div>}):<Empty>No model comparisons are available.</Empty>}</>;}
function Residuals({rows}:{rows:RecordRow[]}){
 const valid=rows.filter(r=>r.status==='graded'&&r.error!=null),bounds=[-80,-40,-20,0,20,40,80],bins=Array.from({length:8},(_,i)=>({label:i===0?'Below −80':i===7?'80 or more':`${bounds[i-1]} to <${bounds[i]}`,count:valid.filter(r=>(i===0||r.error!>=bounds[i-1])&&(i===7||r.error!<bounds[i])).length}));const max=Math.max(1,...bins.map(b=>b.count));
 return !valid.length?<Empty>Prediction-error distribution pending.</Empty>:<div>{bins.map(b=><div className="ph-residual-row" key={b.label}><span>{b.label}</span><div className="ph-track"><i style={{width:`${b.count/max*100}%`}}/></div><b>{b.count}</b></div>)}<p className="ph-muted">Actual − projected. Positive means underprediction. Counts sum to {valid.length}.</p></div>;
}
function HealthComparison({comparison}:{comparison:WinnerComparison}) {
 const metrics=(m:WinnerMetrics)=>[percent(m.accuracy),number(m.brier,4),number(m.log_loss,4)].join(' / ');
 return <div className="ph-health-window">
  <p><b>Accuracy / Brier / Log loss</b></p>
  {[comparison.latest,comparison.prior].map((w,i)=>w && <p key={w.weeks.join('-')}>
   {i===0?'Recent':'Prior'} · {w.season} weeks {w.weeks.join('–')} · {w.games} games<br/>{metrics(w)}
  </p>)}
  {!comparison.latest && <p>Waiting for two consecutive saved weeks with final results in this version.</p>}
  {comparison.comparisons.map(peer=><p key={peer.target}>
   {name(peer.target)} comparison · {peer.model.games} common graded games<br/>
   Updated QB+ {metrics(peer.model)}<br/>{name(peer.target)} {metrics(peer.reference)}
  </p>)}
 </div>;
}
function HealthPanel({groups}:{groups:Group[]}){
 return <section className="ph-panel ph-health">
  <header className="ph-card-header">
   <div><h2>Model health</h2><p>Latest graded weight version per forecast. Recent error is descriptive. Review uses separate paired windows.</p></div>
   <span className="ph-badge">PROVISIONAL POLICY</span>
  </header>
  <div className="ph-health-grid">
   {groups.length ? groups.map(({target, health, version, versions, family, error, baseline_samples, baseline_error, paired_error, counts, comparison, latest_saved, latest_graded, descriptive_trend}) => {
    const building = health.status === 'sample_building' && !health.windows.length && health.minimum > 0;
    const precision = family === 'winners' || family === 'touchdowns' ? 4 : 1;
    const metric = precision===4 ? 'Brier' : 'MAE';
    const [latest, earlier] = descriptive_trend ?? [];
    const direction = latest && earlier ? Math.sign(Number((latest.error - earlier.error).toFixed(precision))) : null;
    const count = (point:HealthPoint) => family==='winners' || family==='scoring'
      ? `${point.games} games` : `${point.samples} appearances`;
    return <div key={target} className="ph-health-item">
     <details>
     <summary><span>{name(target)}</span><b className={`ph-status ph-${health.status}`}>{statusNames[health.status]??health.status}</b></summary>
     <p>{health.status==='version_required'?'Health checks require a sample from a single weight version. The verified report combines versions.':health.reason}</p>
     <small>{health.samples} graded {health.unit} · {health.minimum} required per window · version {version==='all'?versions.length===1?versions[0]:'mixed':version}</small>
     {latest_saved && <p>Saved through {latest_saved[0]} week {latest_saved[1]} · {latest_graded ? `graded through ${latest_graded[0]} week ${latest_graded[1]}` : 'no eligible final outcomes yet'}</p>}
     {health.samples>0 && <p>{family==='winners'||family==='touchdowns'?'Brier':'MAE'} {number(error,precision)}
      {baseline_samples>0 ? <> · paired {number(paired_error,precision)} vs {number(baseline_error,precision)} baseline ({baseline_samples} estimates)</> : <> · no saved paired baseline</>}
     </p>}
     {Object.entries(counts).some(([, count])=>count>0) && <small>{Object.entries(counts).filter(([,count])=>count>0).map(([state,count])=>`${count} ${state.replaceAll('_',' ')}`).join(' · ')}</small>}
     {comparison && <HealthComparison comparison={comparison}/>}
     {health.windows.map((w,i) => {
      const scale = Math.max(w.model_error, w.baseline_error, Number.EPSILON);
      const relative = w.relative_error == null ? null : Number((w.relative_error * 100).toFixed(1));
      const tone = relative == null || relative === 0 ? '' : relative < 0 ? 'ph-positive' : 'ph-negative';
      return <div className="ph-health-window" key={w.start + w.end}>
       <p><b>{i === 0 ? 'Latest window' : 'Prior window'}</b> · {w.start} to {w.end}</p>
       <div className="ph-bar-row"><span>Model</span><div className="ph-track" aria-hidden="true"><i style={{width:`${w.model_error/scale*100}%`}}/></div><b>{number(w.model_error,precision)}</b></div>
       <div className="ph-bar-row"><span>Baseline</span><div className="ph-track" aria-hidden="true"><i className="ph-baseline-bar" style={{width:`${w.baseline_error/scale*100}%`}}/></div><b>{number(w.baseline_error,precision)}</b></div>
       <small>{w.samples} paired {health.unit}{relative != null && <> · <span className={tone}>{relative > 0 ? '+' : ''}{relative.toFixed(1)}% error vs baseline</span></>}</small>
      </div>;
     })}
    </details>
     {latest ? <p>
      <b>{metric} {number(latest.error,precision)}</b> · {latest.period}{latest.partial ? ' (partial)' : ''} · {count(latest)}
      {earlier ? <><br/><span className={direction===1?'ph-negative':direction===-1?'ph-positive':undefined}>
       {direction===1?'Higher error':direction===-1?'Lower error':'Steady error'}</span> vs {number(earlier.error,precision)} · {earlier.period}{earlier.partial ? ' (partial)' : ''} · {count(earlier)}</>
       : <><br/>One graded period for this weight version.</>}
     </p> : <p>{health.samples>0?'Period comparison unavailable in this export.':'No eligible final outcomes for this weight version.'}</p>}
     {building && <div className="ph-health-progress">
      <span>{health.samples} of {health.minimum} graded {health.unit} for the first window</span>
      <progress max={health.minimum} value={health.samples} aria-label={`${name(target)} first window graded sample count`}/>
     </div>}
    </div>;
   }) : <Empty>Health assessment begins when forecasts have been archived and graded.</Empty>}
  </div>
  <details className="ph-policy"><summary>Review policy & sample requirements</summary><p>Provisional rule: request review after error is at least 10% worse than a paired baseline in each of two non-overlapping windows, within the same weight version. Each window needs 100 games for winner/scoring models, 300 appearances for yardage models, or 500 appearances for TD events. Games are never split between windows.</p><p>Winner health uses Brier error versus a neutral 50% reference, not an arbitrary accuracy cutoff. Research uses its saved pregame baseline. Baselines missing from older snapshots are not reconstructed. New model fits restart the sample count; a weekly refit may remain sample-limited.</p><p>These thresholds are monitoring heuristics, not validated statistical tests. A flag asks for data-quality, usage, and calibration investigation. It does not retrain models or replace predictions. Candidate updates need later-game validation before promotion.</p></details></section>;
}
function RangeCoverage({groups}:{groups:Group[]}){
 return <section className="ph-panel">
  <header><div><h2>Prediction range coverage</h2><p>Nominal target 80% · coverage and width together</p></div></header>
  {groups.map(g=><div className="ph-comparison" key={g.target}>
   <h3>{name(g.target)}</h3>
   <div className="ph-bar-row"><span>Coverage</span><div className="ph-track ph-coverage"><i style={{width:`${(g.coverage??0)*100}%`}}/></div><b>{percent(g.coverage)}</b></div>
   <small>{g.range_samples} outcomes · mean width {number(g.range_width,1)} {g.family==='yardage'?'yards':'points'}</small>
  </div>)}
  {!groups.length&&<Empty>Graded ranges will appear here.</Empty>}
 </section>;
}
export default function PerformancePage(){
 const pageActive = usePageActive();
 const [payload,setPayload]=useState<Payload|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0),[family,setFamily]=useState<Family>('all'),[target,setTarget]=useState('total');
 useEffect(()=>{if(!pageActive)return;const controller=new AbortController();fetchSnapshot(`${import.meta.env.BASE_URL}research_performance.json`,{signal:controller.signal,cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('The extended report has not been published. Winner records remain available under Winners.');return r.json();}).then((p:Payload)=>{if(p.schema_version!==1||!p.datasets?.verified)throw Error('Unsupported model report format');setPayload(p);}).catch((e:Error)=>{if(!controller.signal.aborted)setError(e.message);});return()=>controller.abort();},[attempt,pageActive]);
 const content=payload?.datasets.verified,rows=content?.rows??[];
 const groups=content?.groups.filter(g=>g.version==='all')??[];
 const group=(t:string)=>groups.find(g=>g.target===t);
 const targets=family==='scoring'?['team_points','total','margin']:family==='yardage'?['passing','rushing','receiving']:['any_td','pass_td'];
 const activeTarget=targets.includes(target)?target:targets[0];
 const chosen=group(activeTarget),winner=group('winner:v5_qb_plus')??group('winner:v4_qb_plus'),scoring=group('total'),receiving=group('receiving'),td=group('any_td');
 const selectedRows=(t:string)=>rows.filter(r=>r.target===t);
 const versionedHealth = (aggregate:Group):Group => {
  const versions = content?.groups.filter(g=>g.target===aggregate.target && g.version!=='all') ?? [];
  const matching = selectedRows(aggregate.target);
  const newest = matching.reduce<RecordRow|undefined>((best,row)=>{
   if (aggregate.samples>0 && row.status!=='graded') return best;
   return !best || (row.kickoff ?? '') > (best.kickoff ?? '') ? row : best;
  },undefined);
  return versions.find(g=>g.version===newest?.version) ?? versions.find(g=>g.samples>0) ?? aggregate;
 };
 const healthGroups=(family==='all'
  ? ['winner:v5_qb_plus','team_points','total','margin','passing','rushing','receiving','receptions','any_td','pass_td'].map(group).filter((g):g is Group=>!!g)
  : groups.filter(g=>g.family===family)).map(versionedHealth);
 const rangeGroups=(family==='all'?['team_points','total','receiving']:targets).map(group).filter((g):g is Group=>!!g);
 if(!payload&&!error)return <div className="ph-page"><header className="ph-heading"><div><p className="ud-eyebrow">THE MODEL REPORT CARD</p><h1>Every forecast accounted for</h1><p>Original predictions, actual outcomes, and signals worth investigating.</p></div></header><LoadingSurface label="Loading model performance"/></div>;
 const weeks = (g: Group | undefined, measure: 'accuracy' | 'loss' = 'loss') =>
  g ? completedWeekMetrics(rows, selectedRows(g.target), measure) : [];
 const errorTrend = (g: Group | undefined, brier: boolean, deltaUnit?: string): MetricCardProps['trend'] => ({
  points: weeks(g), caption: brier ? 'Weekly Brier score' : 'Weekly absolute error',
  kind: brier ? 'line' : 'bars', direction: 'lower', digits: brier ? 4 : 1, deltaUnit,
 });
 const metricCards: MetricCardProps[] = family === 'all' ? [
  {title:'Winner accuracy', value:percent(winner?.accuracy), context:name(winner?.target??'winner:v5_qb_plus'), samples:`${winner?.games??0} graded games`,
   trend:{points:weeks(winner,'accuracy'),caption:'Weekly accuracy',kind:'line',direction:'higher',digits:1,percent:true,deltaUnit:'pp'}},
  {title:'Total points MAE', value:number(scoring?.error,1), context:'points per game', samples:`${scoring?.samples??0} game totals`, trend:errorTrend(scoring,false,'pts')},
  {title:'Receiving yards MAE', value:number(receiving?.error,1), context:'yards per appearance', samples:`${receiving?.samples??0} appearances`, trend:errorTrend(receiving,false,'yds')},
  {title:'Scoring TD Brier', value:number(td?.error,4), context:'probability error', samples:`${td?.samples??0} event outcomes`, trend:errorTrend(td,true)},
 ] : [
  {title:'Graded forecasts', value:String(chosen?.samples??0), context:`${chosen?.games??0} completed games`},
  {title:family==='touchdowns'?'Brier error':'Mean absolute error', value:number(chosen?.error,family==='touchdowns'?4:1), context:name(activeTarget), trend:errorTrend(chosen,family==='touchdowns',family==='yardage'?'yds':family==='scoring'?'pts':undefined)},
  {title:'Paired baseline error', value:number(chosen?.baseline_error,family==='touchdowns'?4:1), context:`${chosen?.baseline_samples??0} saved baseline comparisons`},
  {title:family==='touchdowns'?'Log loss':'80% range coverage', value:family==='touchdowns'?number(chosen?.log_loss,4):percent(chosen?.coverage), context:family==='touchdowns'?'Probability quality':`${chosen?.range_samples??0} graded ranges`},
 ];
 return <div className="ph-page"><header className="ph-heading"><div><p className="ud-eyebrow">THE MODEL REPORT CARD</p><h1>Every forecast accounted for</h1><p>Original predictions, actual outcomes, and signals worth investigating.</p></div><span className="ph-badge">{payload?new Date(payload.updated_at).toLocaleString():'MODEL EVALUATION'}</span></header>
 {payload && <p className="ph-muted">Winner results {payload.winner_updated_at ? new Date(payload.winner_updated_at).toLocaleString() : 'timestamp unavailable'} · Research evaluated {new Date(payload.research_updated_at ?? payload.updated_at).toLocaleString()} {payload.research_retained && ' · Last verified research retained after a grading failure.'}</p>}
 <ForecastMonitor/>
 <div className="ph-toolbar"><Segmented className="ph-family" aria-label="Forecast family">{([['all','Overview'],['winners','Winners'],['scoring','Scoring'],['yardage','Player yards'],['touchdowns','Touchdowns']] as [Family,string][]).map(([v,label])=><button type="button" key={v} aria-pressed={family===v} onClick={()=>setFamily(v)}>{label}</button>)}</Segmented></div>
 {error&&<p className="ph-notice" role="alert">{error} <button type="button" onClick={()=>{setError('');setAttempt(v=>v+1);}}>Retry</button></p>}
 <div className="ph-kpi-heading">
  <h2>Verified pregame</h2>
  {family!=='all'&&family!=='winners'&&<label>Forecast<select aria-label="Research forecast" value={activeTarget} onChange={e=>setTarget(e.target.value)}>{targets.map(t=><option key={t} value={t}>{name(t)}</option>)}</select></label>}
 </div>
 <p className="ph-notice">First eligible pregame forecast per game and target, across weight versions. Only final outcomes grade. Player forecasts require a recorded appearance.</p>
 {family==='winners'?<><HealthPanel groups={healthGroups}/><WinnerPerformance/></>:<>
 {family==='all'&&<p className="ph-muted ph-week-note">Headline metrics use all graded forecasts. Weekly comparisons use completed weeks.</p>}
 <div className={`ph-kpis${family==='all'?' ph-kpis-overview':''}`}>
  {metricCards.map(metric=><PerformanceMetricCard key={metric.title} {...metric}/>)}
 </div>
 <HealthPanel groups={healthGroups}/>
 <div className={`ph-grid ph-chart-grid${family==='all'?' ph-chart-overview':''}`}>
 {family==='all'&&<section className="ph-panel"><header><div><h2>Winner model trajectory</h2><p>{name(winner?.target??'winner:v5_qb_plus')} · cumulative accuracy and recent form</p></div></header><WinnerAccuracy group={winner}/></section>}
 {(family==='all'||family==='scoring')&&<><section className="ph-panel"><header><div><h2>Projected vs actual points</h2><p>{name(family==='all'?'total':activeTarget)} · one point per graded forecast</p></div></header><Scatter rows={selectedRows(family==='all'?'total':activeTarget)}/></section><section className="ph-panel"><header><div><h2>Scoring error trend</h2><p>Cumulative mean absolute error · lower is better</p></div></header><Trend group={family==='all'?scoring:chosen}/><p className="ph-muted">The trend combines verified forecasts across weight versions.</p></section></>}
 {(family==='all'||family==='yardage')&&<section className="ph-panel"><header><div><h2>Yardage error by model</h2><p>MAE in yards · paired forecasts only · each category has its own scale</p></div></header><Comparison groups={['passing','rushing','receiving'].map(group).filter((g):g is Group=>!!g)}/></section>}
 {(family==='all'||family==='touchdowns')&&<section className="ph-panel ph-td-calibration"><header><div><h2>Touchdown calibration</h2><p>{name(family==='all'?'any_td':activeTarget)} · 95% observed-rate intervals</p></div></header><Calibration group={family==='all'?td:chosen}/><p className="ph-muted">Small bins have wide uncertainty. Passing TDs and rushing/receiving TDs are separate events.</p></section>}
 {(family==='all'||family==='yardage')&&<div className="ph-chart-stack">
  <section className="ph-panel"><header><div><h2>Forecast error distribution</h2><p>{name(family==='all'?'receiving':activeTarget)} · signed error distribution</p></div></header><Residuals rows={selectedRows(family==='all'?'receiving':activeTarget)}/></section>
  <RangeCoverage groups={rangeGroups}/>
 </div>}
 {family==='scoring'&&<RangeCoverage groups={rangeGroups}/>}
 {family==='yardage'&&<section className="ph-panel"><h2>Yardage error over time</h2><Trend group={chosen}/><p className="ph-muted">Signed bias {number(chosen?.bias,1)} yards · RMSE {number(chosen?.rmse,1)} yards</p></section>}
 {family==='touchdowns'&&<section className="ph-panel"><h2>Probability error over time</h2><Trend group={chosen}/><p className="ph-muted">Brier error on graded appearances; lower is better.</p></section>}
 </div>
 </>}
 <p className="ph-footnote">Research baselines: recent appearances for yards; saved recent scoring/opponent averages for points; saved smoothed event rates for TDs. Older unsaved baselines remain unavailable. Stat corrections revise outcomes and grades while retaining the original forecast and evidence.</p>
 </div>;
}
