import InterfaceIcon from './InterfaceIcon';
import AnimatedNumber from './AnimatedNumber';
import PlayerForecastTrends from './PlayerForecastTrends';
import { fetchSnapshot } from "./snapshotCache";
import { useEffect, useId, useRef, useState } from 'react';
import { MODEL_LABELS, MODEL_ORDER } from './predictionModels';
import type { Model } from './predictionModels';
import type { PredictionData } from './forecastTypes';
import { modelAgreement, sameGameRecord, seasonRecord } from './dashboardMetrics';
import type { PerformanceFeed, SameGameRecordFeed } from './dashboardMetrics';
import './DashboardMetrics.css';

function AccuracyChart({ values }: { values: number[] }) {
  const id = useId();
  const points = values.map((value, i) => `${8 + i / Math.max(1, values.length - 1) * 204},${70 - value * 60}`);
  return <svg className="pulse-chart" viewBox="0 0 220 80" role="img" aria-label={`Cumulative accuracy over ${values.length} graded games`}>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#69cfff" stopOpacity=".25"/><stop offset="1" stopColor="#69cfff" stopOpacity="0"/></linearGradient></defs>
    {[10, 40, 70].map(y => <line key={y} x1="8" x2="212" y1={y} y2={y} className="pulse-guide"/>)}
    {points.length > 1 && <><polygon points={`8,78 ${points.join(' ')} 212,78`} fill={`url(#${id})`}/><polyline points={points.join(' ')} fill="none" stroke="#73d0ff" strokeWidth="2" strokeLinejoin="round"/></>}
    {values.map((v, i) => <circle key={i} cx={8 + i / Math.max(1, values.length - 1) * 204} cy={70 - v * 60} r={i === values.length - 1 ? 3 : 1.6} fill="#a5e3ff"/>)}
    {!values.length && <text x="110" y="43" textAnchor="middle" className="pulse-empty">Awaiting final scores</text>}
  </svg>;
}

function SameGameChart({ hit, close, off, graded }: ReturnType<typeof sameGameRecord>) {
  const segments = [
    { label: 'All legs hit', count: hit, color: 'hit' },
    { label: 'One leg missed', count: close, color: 'close' },
    { label: '2+ legs missed', count: off, color: 'off' },
  ];
  const arc = 'M16 79a64 64 0 0 1 128 0';
  let offset = 0;
  return <div className="pulse-sgp-visual">
    <svg className="pulse-sgp-chart" viewBox="0 0 160 89" aria-hidden="true">
      <path d={arc} className="pulse-sgp-track"/>
      {segments.filter(({ count }) => count > 0).map(({ color, count }, index) => {
        const length = count / graded * 100;
        const gap = index ? Math.min(1.8, length / 2) : 0;
        const start = offset + gap;
        offset += length;
        return <path key={color} className={`pulse-sgp-${color}`} d={arc} pathLength="100"
          strokeDasharray={`${length - gap} 100`} strokeDashoffset={-start}/>;
      })}
    </svg>
    <ul className="pulse-sgp-legend">
      {segments.map(({ color, label, count }) => <li key={color}><i className={`pulse-sgp-${color}`} aria-hidden="true"/><span>{label}</span><b>{count}</b></li>)}
    </ul>
  </div>;
}

function PriorWeek({ week, priorWeek, priorRate, delta }: { week: number; priorWeek: number; priorRate: number; delta: number }) {
  return <span className="pulse-prior">Prior W{priorWeek} {(priorRate * 100).toFixed(1)}% <span className={delta > 0 ? 'pulse-positive' : delta < 0 ? 'pulse-negative' : ''}>
    {delta > 0 ? '+' : ''}{(delta * 100).toFixed(1)} pp in W{week}
  </span></span>;
}

export default function DashboardMetrics({ data }: { data: PredictionData | null }) {
  const [feed, setFeed] = useState<PerformanceFeed | null>(null);
  const [failed, setFailed] = useState(false);
  const [sameGameFeed, setSameGameFeed] = useState<SameGameRecordFeed | null>(null);
  const [sameGameFailed, setSameGameFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [recordModel, setRecordModel] = useState<Model>('v5_qb_plus');
  const [sameGameWeek, setSameGameWeek] = useState<number | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const railId = useId();
  const [scrollEdges, setScrollEdges] = useState({ start: true, end: false });
  useEffect(() => {
    const element = rail.current;
    if (!element) return;
    const updateEdges = () => setScrollEdges({
      start: element.scrollLeft <= 1,
      end: element.scrollLeft >= element.scrollWidth - element.clientWidth - 1,
    });
    const observer = new ResizeObserver(updateEdges);
    observer.observe(element);
    element.addEventListener('scroll', updateEdges, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', updateEdges);
    };
  }, []);

  function scrollCards(direction: number) {
    const element = rail.current;
    const first = element?.children[0];
    const second = element?.children[1];
    if (!element || !(first instanceof HTMLElement) || !(second instanceof HTMLElement)) return;
    element.scrollBy({ left: (second.offsetLeft - first.offsetLeft) * direction });
  }

  useEffect(() => {
    const controller = new AbortController();
    fetchSnapshot(`${import.meta.env.BASE_URL}performance.json`, { signal: controller.signal, cache: 'no-cache' })
      .then(response => { if (!response.ok) throw Error('Results unavailable'); return response.json(); })
      .then((value: PerformanceFeed) => {
        if (value.schema_version !== 1 || !value.datasets?.verified) throw Error('Unsupported results');
        if (!controller.signal.aborted) { setFeed(value); setFailed(false); }
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    fetchSnapshot(`${import.meta.env.BASE_URL}same_game_record.json`, { signal: controller.signal, cache: 'no-cache' })
      .then(response => { if (!response.ok) throw Error('Same-game results unavailable'); return response.json(); })
      .then((value: SameGameRecordFeed) => {
        if (value.schema_version !== 1 || !Array.isArray(value.weeks)) throw Error('Unsupported same-game results');
        if (!controller.signal.aborted) { setSameGameFeed(value); setSameGameFailed(false); }
      }).catch(() => { if (!controller.signal.aborted) setSameGameFailed(true); });
    return () => controller.abort();
  }, [attempt]);
  const record = seasonRecord(feed?.datasets.verified[recordModel]?.rows ?? [], data?.season ?? 0, data?.week ?? 0);
  const sameGameWeeks = sameGameFeed?.weeks ?? [];
  const selectedWeek = sameGameWeeks.some(row => row.season === data?.season && row.week <= data.week && row.week === sameGameWeek) ? sameGameWeek : null;
  const sameGame = sameGameRecord(sameGameWeeks, data?.season ?? 0, data?.week ?? 0, selectedWeek);
  const sameGameStatus = sameGameFailed ? 'Results unavailable' : !sameGameFeed || !data ? 'Loading saved picks…'
    : [`${sameGame.graded} graded`, `${sameGame.pending} pending`, sameGame.excluded ? `${sameGame.excluded} ungraded` : null].filter(Boolean).join(' · ');
  const agreement = modelAgreement(data?.games ?? []);
  const ready = !!feed && !!data;
  const maxWeek = Math.max(1, ...record.weekly.map(w => w.total));
  const status = failed ? 'Results unavailable' : !ready ? 'Loading verified record…' : `${record.graded} graded · ${record.pending} pending${record.excluded ? ` · ${record.excluded} ties/voids` : ''}`;
  return <section className="season-pulse" aria-label="Dashboard season metrics">
    <div className="pulse-heading"><span>SEASON PULSE <b> / {data?.season ?? '—'}</b></span>
      <div className="pulse-tools">
        <label><span className="sr-only">Record model</span><select aria-label="Record model" value={recordModel} onChange={event => setRecordModel(event.target.value as Model)}>{MODEL_ORDER.map(model => <option key={model} value={model}>{MODEL_LABELS[model]}</option>)}</select></label>
        <div className="pulse-navigation" role="group" aria-label="Season Pulse scroll controls">
          <button type="button" aria-controls={railId} aria-label="Scroll Season Pulse left" disabled={scrollEdges.start} onClick={() => scrollCards(-1)}><InterfaceIcon name="chevron-left" size={14}/></button>
          <button type="button" aria-controls={railId} aria-label="Scroll Season Pulse right" disabled={scrollEdges.end} onClick={() => scrollCards(1)}><InterfaceIcon name="chevron-right" size={14}/></button>
        </div>
      </div>
    </div>
    <div ref={rail} id={railId} className="pulse-grid" tabIndex={0} role="group" aria-label="Scrollable Season Pulse cards">
      <article className="pulse-card">
        <div className="pulse-card-top"><h3>Model accuracy</h3><span className="pulse-badge">VERIFIED</span></div>
        <div className="pulse-card-main"><div><strong className="pulse-value"><AnimatedNumber value={ready && record.accuracy !== null ? record.accuracy * 100 : null} decimals={1} suffix="%"/></strong>
          <p className="pulse-support">{ready && record.graded ? `${record.correct}W – ${record.incorrect}L` : 'No graded games yet'}</p></div>
          <div className="pulse-visual"><AccuracyChart values={record.trend}/><span>Cumulative · game by game</span></div>
        </div>
        <div className="pulse-card-foot"><span>{status}</span>{record.delta !== null && record.priorRate !== null && record.latestWeek !== undefined && record.priorWeek !== undefined &&
          <PriorWeek week={record.latestWeek} priorWeek={record.priorWeek} priorRate={record.priorRate} delta={record.delta}/>}</div>
        <div className="pulse-form" aria-label="Last 14 graded results">{record.form.map(row => <span key={row.gameId} className={row.correct ? 'won' : 'lost'} title={`${row.gameId}: ${row.correct ? 'Correct' : 'Incorrect'}`}><span className="sr-only">{row.gameId}: </span>{row.correct ? 'W' : 'L'}</span>)}</div>
      </article>
      <article className="pulse-card">
        <div className="pulse-card-top"><h3>Forecasts this season</h3><span className="pulse-badge">THROUGH W{data?.week ?? '—'}</span></div>
        <div className="pulse-card-main"><div><strong className="pulse-value"><AnimatedNumber value={ready ? record.total : null}/></strong><p className="pulse-support">{MODEL_LABELS[recordModel]}</p></div>
          <div className="pulse-visual"><div className="pulse-week-bars" role="img" aria-label={record.weekly.map(w => `Week ${w.week}: ${w.total} forecasts, ${w.correct + w.incorrect} graded`).join('; ') || 'No saved forecasts'}>
            {record.weekly.map(w => <div className="pulse-week" key={w.week}><div className="pulse-week-column" title={`Week ${w.week}: ${w.total} forecasts, ${w.correct + w.incorrect} graded`} style={{height: `${w.total / maxWeek * 64}px`}}><span style={{height:`${(w.correct + w.incorrect) / w.total * 100}%`}}/></div><small>W{w.week}</small></div>)}
          </div><span><i className="pulse-legend"/> Graded <i className="pulse-legend pending"/> Pending / other</span></div>
        </div>
        <div className="pulse-card-foot"><span>Unique saved games · {data?.season ?? '—'}</span><a href="#performance">View record <InterfaceIcon name="external" size="1em"/></a></div>
      </article>
      <article className="pulse-card">
        <div className="pulse-card-top"><h3>Model agreement</h3><span className="pulse-badge">WEEK {data?.week ?? '—'}</span></div>
        <div className="pulse-card-main"><div><strong className="pulse-value"><AnimatedNumber value={agreement.rate === null ? null : agreement.rate * 100} decimals={1} suffix="%"/></strong><p className="pulse-support">{agreement.total ? `${agreement.unanimous} / ${agreement.total} unanimous picks` : 'Need two saved models'}</p></div>
          <div className="pulse-visual"><div className="pulse-consensus" role="img" aria-label={`Pick consensus by matchup, ${agreement.models.length} models. ${agreement.points.map(p => `${p.away} at ${p.home}: ${p.pick ? `${p.votes} of ${p.total} pick ${p.pick}` : 'even split'}`).join('; ')}`}>
            {agreement.points.map(p => <span className={p.share === 1 ? 'unanimous' : ''} key={p.gameId} style={{height:`${p.share * 64}px`}} title={`${p.away} @ ${p.home}: ${p.pick ? `${p.votes}/${p.total} pick ${p.pick}` : 'Even split'}`}/>)}
          </div><span>Pick consensus by matchup</span></div>
        </div>
        <div className="pulse-card-foot"><span>{agreement.models.length} saved models · same winner</span><span>Agreement ≠ confidence</span></div>
      </article>
      <article className="pulse-card">
        <div className="pulse-card-top"><h3>Same-game parlay hit rate</h3>
          <select className="pulse-week-select" aria-label="Same-game parlay period" value={selectedWeek ?? ''} onChange={event => setSameGameWeek(event.target.value ? Number(event.target.value) : null)}>
            <option value="">Season to date</option>
            {sameGame.available.map(row => <option key={row.week} value={row.week}>Week {row.week}</option>)}
          </select>
        </div>
        <div className="pulse-card-main">
          <div><strong className="pulse-value"><AnimatedNumber value={sameGame.rate === null ? null : sameGame.rate * 100} decimals={1} suffix="%"/></strong>
            <p className="pulse-support">{sameGame.graded ? `${sameGame.hit} of ${sameGame.graded} hit every leg` : 'No graded picks'}</p>
            <p className="pulse-support">All saved pregame options</p></div>
          <SameGameChart {...sameGame}/>
        </div>
        <div className="pulse-card-foot"><span>{sameGameStatus}</span>{sameGame.comparison && <PriorWeek {...sameGame.comparison}/>}</div>
      </article>
      <article className="pulse-card">
        <div className="pulse-card-top"><h3>Accuracy by confidence</h3><span className="pulse-badge">VERIFIED</span></div>
        <div className="pulse-card-main pulse-confidence-main">
          <div className="pulse-breakdown pulse-confidence">
            {record.confidenceBands.map(band => {
              const rate = band.total ? band.correct / band.total * 100 : null;
              return <div key={band.label}><span>{band.label}</span>
                <div className="pulse-confidence-track" aria-hidden="true"><i style={{ width: `${rate ?? 0}%` }}/></div>
                <b>{rate === null ? '—' : `${rate.toFixed(1)}%`}</b><small>{band.correct}/{band.total} correct</small>
              </div>;
            })}
          </div>
        </div>
        <div className="pulse-card-foot"><span>{MODEL_LABELS[recordModel]}</span><span>Pregame chance assigned to the pick</span></div>
      </article>
      <PlayerForecastTrends season={data?.season ?? 0} throughWeek={data?.week ?? 0}/>
    </div>
    {(failed || sameGameFailed) && <p className="pulse-error" role="status">Some saved results could not load. <button type="button" onClick={() => setAttempt(n => n + 1)}>Retry</button></p>}
  </section>;
}
