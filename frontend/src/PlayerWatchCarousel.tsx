import { useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import './PlayerWatchCarousel.css';

const MS_PER_PLAYER = 8000;
type Slide = { id: string; name: string; content: ReactNode };
type Drag = { pointerId: number; x: number; y: number; lastX: number; start: number; spacing: number; moving: boolean };

function wrap(value: number, count: number) {
  return ((value % count) + count) % count;
}

export default function PlayerWatchCarousel({ slides }: { slides: Slide[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  const drag = useRef<Drag | null>(null);
  const suppressClickUntil = useRef(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const [onScreen, setOnScreen] = useState(() => typeof IntersectionObserver === 'undefined');
  const [focusWithin, setFocusWithin] = useState(false);
  const count = slides.length;
  const rotating = count > 1 && !reducedMotion && pageVisible && onScreen && !focusWithin;
  const descriptionId = useId();
  const slideOrder = slides.map(slide => slide.id).join(',');

  const paint = useCallback((next: number) => {
    if (!count) return;
    position.current = wrap(next, count);
    const radius = Math.min(3, count / 2);
    stage.current?.querySelectorAll<HTMLElement>('[data-carousel-index]').forEach((card, index) => {
      const offset = wrap(index - position.current + count / 2, count) - count / 2;
      const depth = Math.abs(offset);
      // The back seam is fully invisible, including when fewer than six cards are available.
      card.style.opacity = count === 1 ? '1' : String(Math.max(0, 1 - Math.max(0, depth - .5) / (radius - .5)));
      if (depth >= radius) return;
      card.style.filter = `brightness(${1 - depth * .13})`;
      card.style.transform = `translateX(calc(${offset} * var(--dp-wheel-spacing))) translateY(${depth * 8}px) translateZ(${-depth * 45}px) rotateY(${-offset * 9}deg) scale(${1 - depth * .12})`;
      card.style.zIndex = String(Math.round(1000 - depth * 200));
    });
    setActiveIndex(wrap(Math.round(next), count));
  }, [count]);

  const paintCurrent = useEffectEvent(() => paint(position.current));
  useLayoutEffect(() => { paintCurrent(); }, [slideOrder]);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion = () => {
      setReducedMotion(preference.matches);
      if (preference.matches) paint(Math.round(position.current));
    };
    const onVisibility = () => setPageVisible(!document.hidden);
    preference.addEventListener('change', onMotion);
    document.addEventListener('visibilitychange', onVisibility);
    const element = stage.current;
    const observer = element && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting)) : null;
    if (element) observer?.observe(element);
    return () => {
      preference.removeEventListener('change', onMotion);
      document.removeEventListener('visibilitychange', onVisibility);
      observer?.disconnect();
    };
  }, [paint]);

  useEffect(() => {
    if (!rotating) return;
    let frame = 0;
    let previous: number | undefined;
    const advance = (time: number) => {
      if (previous !== undefined && !drag.current && !document.hidden) {
        paint(position.current + Math.min(time - previous, 50) / MS_PER_PLAYER);
      }
      previous = time;
      frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [paint, rotating]);

  const move = useCallback((direction: number) => {
    paint(Math.round(position.current) + direction);
  }, [paint]);

  useEffect(() => {
    const element = stage.current;
    if (!element || count < 2) return;
    let accumulated = 0;
    let lastEvent = -Infinity;
    let lastStep = -Infinity;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (!horizontal && !event.shiftKey && !element.contains(document.activeElement)) return;
      const delta = horizontal ? event.deltaX : event.deltaY;
      if (!delta) return;
      event.preventDefault();
      const now = performance.now();
      if (now - lastEvent > 180) accumulated = 0;
      lastEvent = now;
      if (now - lastStep < 340) return;
      accumulated += delta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientWidth : 1);
      if (Math.abs(accumulated) >= 35) {
        move(Math.sign(accumulated));
        accumulated = 0;
        lastStep = now;
      }
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [count, move]);

  function finishDrag(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    if (current.moving) {
      suppressClickUntil.current = performance.now() + 250;
      const delta = current.lastX - current.x;
      const step = !cancelled && Math.abs(delta) >= 35 ? -Math.sign(delta) : 0;
      paint(Math.round(current.start) + step);
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  if (!count) return null;

  return <div className="dp-player-wheel"
    onFocus={() => {
      setFocusWithin(true);
      paint(Math.round(position.current));
    }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusWithin(false); }}>
    <div ref={stage} className="dp-carousel-stage"
      role="region" aria-roledescription="carousel" aria-label="Players to Watch" aria-describedby={descriptionId} tabIndex={0}
      onKeyDown={event => {
        if (event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          paint(event.key === 'Home' ? 0 : count - 1);
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          move(event.key === 'ArrowRight' ? 1 : -1);
        }
      }}
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary || count < 2) return;
        drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX,
          spacing: Math.max(45, Math.min(230, event.currentTarget.clientWidth * .24)), moving: false, start: position.current };
      }}
      onPointerMove={event => {
        const current = drag.current;
        if (!current || current.pointerId !== event.pointerId) return;
        if (event.pointerType === 'mouse' && !event.buttons) { finishDrag(event, true); return; }
        const delta = event.clientX - current.x;
        if (!current.moving) {
          if (Math.abs(delta) < 6) return;
          if (Math.abs(event.clientY - current.y) > Math.abs(delta)) { drag.current = null; return; }
          current.moving = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        current.lastX = event.clientX;
        if (!reducedMotion) paint(current.start - Math.max(-1, Math.min(1, delta / current.spacing)));
      }}
      onPointerUp={event => finishDrag(event)} onPointerCancel={event => finishDrag(event, true)}
      onLostPointerCapture={event => {
        // Touch initially captures on the touched child before the stage takes over.
        if (event.target === event.currentTarget) finishDrag(event, true);
      }}
      onPointerLeave={event => { if (!drag.current?.moving) finishDrag(event, true); }}>
      {slides.map((slide, index) => {
        const active = index === activeIndex;
        const distance = Math.min(wrap(index - activeIndex, count), wrap(activeIndex - index, count));
        const hidden = distance > 2;
        return <div key={slide.id} className="dp-carousel-slide"
          data-carousel-index={index} data-active={active} role="group" aria-roledescription="slide"
          aria-label={`Rank ${index + 1} of ${count}: ${slide.name}`} aria-hidden={hidden} inert={hidden}>
          <div className="dp-carousel-card" aria-hidden={!active}>{slide.content}</div>
          {!active && !hidden && <button type="button" className="dp-carousel-select" aria-label={`Show ${slide.name}`} tabIndex={-1}
            onMouseDown={event => event.preventDefault()}
            onClick={() => {
              if (performance.now() < suppressClickUntil.current) return;
              stage.current?.focus({ preventScroll: true });
              paint(index);
            }} />}
        </div>;
      })}
    </div>
    <span className="sr-only" role="status" aria-live={rotating ? 'off' : 'polite'}>{slides[activeIndex]?.name}</span>
    <p id={descriptionId} className="sr-only">Focus to pause movement. Use arrow keys, Home, End, horizontal scrolling, or swipe to browse ranks.</p>
  </div>;
}
