import './ParlayLegs.css';

type Leg = {
  id: string; context?: string; name: string; market: string;
  probability: number | null; actual?: number;
  quote?: {price: string; detail?: string; title?: string};
};

export default function ParlayLegs({legs}: {legs: Leg[]}) {
  return <ul className="parlay-legs">{legs.map(leg => <li key={leg.id} className={leg.quote ? "parlay-leg-with-quote" : undefined}>
    <div className="parlay-leg-main">
    {leg.context && <small>{leg.context}</small>}
    <strong>{leg.name} · {leg.market}</strong>
    <small>{leg.probability == null ? 'Model likelihood unavailable' : `${(leg.probability*100).toFixed(1)}% model likelihood`}
      {leg.actual != null && ` · Actual ${leg.actual}`}
    </small>
    </div>
    {leg.quote && <div className="parlay-leg-quote" title={leg.quote.title}><strong>{leg.quote.price}</strong>{leg.quote.detail && <small>{leg.quote.detail}</small>}</div>}
  </li>)}</ul>;
}
