import { useId, useState } from 'react';
import type { CSSProperties } from 'react';
import { matchupWatermarkScale } from './matchupWatermark';
import { teamLogo } from './teamLogo';
import { teamPalette } from './teamPalette';
import { useAnimatedNumber } from './useAnimatedNumber';

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;

export default function ProbabilityWheel({ awayTeam, homeTeam, homeProb }: {
  awayTeam: string; homeTeam: string; homeProb: number;
}) {
  const gradientId = useId();
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [pinnedMatchup, setPinnedMatchup] = useState<string>();
  const matchup = `${awayTeam}-${homeTeam}`;
  const pinned = pinnedMatchup === matchup;
  const shownHome = useAnimatedNumber(homeProb, .5) ?? homeProb;
  const winnerIsHome = homeProb >= .5;
  const shownWinner = winnerIsHome ? shownHome : 1 - shownHome;
  const colors = teamPalette(winnerIsHome ? homeTeam : awayTeam);
  const backdrop = teamPalette(winnerIsHome ? awayTeam : homeTeam);
  const palette = {
    '--wheel-highlight': colors.highlight,
    '--wheel-shade': colors.shade,
    '--wheel-base': backdrop.shade,
  } as CSSProperties;
  const circumference = 2 * Math.PI * 61;
  const estimates = [[awayTeam, 1 - homeProb], [homeTeam, homeProb]] as const;

  return <div className="ud-wheel" style={palette}>
    <div className="ud-wheel-backdrop" aria-hidden="true">
      {estimates.map(([team]) => <div className="ud-wheel-mark" key={team}
        style={{color:teamPalette(team).shade, '--watermark-scale': matchupWatermarkScale(team)} as CSSProperties}>
        <b>{team}</b><img src={teamLogo(team)} alt=""/>
      </div>)}
    </div>
    <button type="button" className="ud-wheel-center"
      aria-label={`Win probabilities: ${estimates.map(([team, value]) => `${team} ${pct(value)}`).join(', ')}`}
      aria-pressed={pinned}
      onPointerEnter={event => { if (event.pointerType === 'mouse' || event.pointerType === 'pen') setHover(true); }}
      onPointerLeave={() => setHover(false)}
      onFocus={event => setFocus(event.currentTarget.matches(':focus-visible'))}
      onBlur={() => { setFocus(false); setPinnedMatchup(undefined); }}
      onClick={() => setPinnedMatchup(pinned ? undefined : matchup)}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          setFocus(false);
          setPinnedMatchup(undefined);
          setHover(false);
        }
      }}>
      <svg className="ud-wheel-svg" viewBox="0 0 160 160" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="141" y1="80" x2="19" y2="80">
            <stop offset="0%" stopColor="var(--wheel-highlight)"/>
            <stop offset="100%" stopColor="var(--wheel-shade)"/>
          </linearGradient>
        </defs>
        <circle cx="80" cy="80" r="61" fill="none" stroke="var(--wheel-base)" strokeOpacity=".43" strokeWidth="9"/>
        <circle className="ud-winner-arc" cx="80" cy="80" r="61" fill="none" stroke={`url(#${gradientId})`} strokeWidth="9"
          strokeDasharray={`${shownWinner*circumference} ${circumference}`}
          style={{'--ud-arc':shownWinner*circumference} as CSSProperties}
          transform={winnerIsHome ? 'rotate(-90 80 80)' : 'translate(160 0) scale(-1 1) rotate(-90 80 80)'}/>
      </svg>
      <span className="ud-wheel-logos" aria-hidden="true"><img src={teamLogo(awayTeam)} alt=""/><span/><img src={teamLogo(homeTeam)} alt=""/></span>
    </button>
    {(hover || focus || pinned) && <div className="ud-wheel-estimates" aria-hidden="true">
      {estimates.map(([team, value]) => <div key={team}><b>{team}</b><span>{pct(value)}</span></div>)}
    </div>}
  </div>;
}
