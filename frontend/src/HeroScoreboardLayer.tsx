import { memo, useId } from 'react';
import type { CSSProperties, Ref } from 'react';
import { renderedScoreboards, scoreboardRim, venueScoreboards } from './heroScoreboards';

export const HeroScoreboards = memo(function HeroScoreboards({ venue, renderSlug, season, away, home, accent, result, ribbonResult, screenRef }: {
  venue: string; renderSlug?: string; season?: number; away: string; home: string; accent?: string;
  result?: string; ribbonResult?: string; screenRef: Ref<SVGGElement>;
}) {
  const id = useId();
  const boards = renderSlug ? renderedScoreboards(renderSlug) : venueScoreboards(venue, season);
  const rim = scoreboardRim(venue);
  if (!boards.length) return null;

  return (
    <g ref={screenRef} className="hp-scoreboards" aria-hidden="true"
      data-boards-for={venue} style={{ '--hp-screen-accent': accent ?? '#80d5ff' } as CSSProperties}>
      <defs>
        <linearGradient id={id} x2="0" y1="0" y2="1">
          <stop stopColor="#21394b"/><stop offset="1" stopColor="#0a1823"/>
        </linearGradient>
      </defs>
      {boards.map(({ x, y, width, height, transform, tilt = 0, role = 'main' }, index) => {
        const small = role === 'ribbon';
        const tower = role === 'tower';
        const title = tower ? ribbonResult : result;
        const titleSize = Math.min(height * .38, width / Math.max(1, (title?.length ?? 8) * .59));
        const rx = rim === 'oval' ? height * .55 : rim === 'halo' ? height * .34 : 1.3;
        return (
          <g key={index} data-screen-role={role} className={'hp-video-screen hp-video-screen--' + role}
            transform={transform ?? 'translate(' + x + ' ' + y + ') skewY(' + tilt + ')'}>
            {!transform && <>
              <rect x={-width / 2 - 2} y={-height / 2 - 1.5} width={width + 4} height={height + 3}
                rx={rx + 1} className="hp-screen-cabinet"/>
              <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={rx}
                fill={'url(#' + id + ')'} className="hp-screen-glass"/>
              <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={rx} className="hp-screen-color"/>
            </>}
            {small ? <>
              <path d={'M' + (-width / 2 + 5) + ' 0H' + (-width / 2 + width * .28) +
                ' M' + (width / 2 - width * .28) + ' 0H' + (width / 2 - 5)} className="hp-screen-ribbon-lines"/>
              <text y=".25" className="hp-screen-default" fontSize="4.2">PLAYBOOK</text>
              {ribbonResult && <text y=".25" className="hp-screen-result" fontSize="4.2">{ribbonResult}</text>}
            </> : <>
              <text y={-height * .13} className="hp-screen-default" fontSize={Math.min(height * .35, width * .16)}>
                {tower ? home : away + ' / ' + home}
              </text>
              <text y={height * .23} className="hp-screen-default hp-screen-kicker" fontSize={Math.min(height * .19, width * .10)}>
                PLAYBOOK
              </text>
              <text className="hp-screen-in-play" fontSize={Math.min(height * .33, width * .13)}>IN PLAY</text>
              {title && <text className="hp-screen-result" fontSize={titleSize}>{title}</text>}
            </>}
          </g>
        );
      })}
    </g>
  );
});
