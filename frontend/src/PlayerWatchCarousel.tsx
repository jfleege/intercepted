import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import './PlayerWatchCarousel.css';

const ROTATION_DELAY_MS = 8000;

type Slide = { id: string; name: string; content: ReactNode };
type Drag = { pointerId: number; x: number; y: number; lastX: number; spacing: number; moving: boolean; reducedMotion: boolean };

export default function PlayerWatchCarousel({ slides }: { slides: Slide[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const suppressClickUntil = useRef(0);
  const wheel = useRef({ total: 0, lastEvent: 0, lastStep: -Infinity });
  const [selection, setSelection] = useState<{id: string; previousIndex: number} | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const [onScreen, setOnScreen] = useState(() => typeof IntersectionObserver === 'undefined');
  const [hovered, setHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const rotating = !reducedMotion && pageVisible && onScreen && !hovered && !focusWithin && slides.length > 1;

  const descriptionId = useId();
  const activeIndex = Math.max(0, slides.findIndex(slide => slide.id === selection?.id));
  const count = slides.length;

  const select = useCallback((index: number) => {
    if (index !== activeIndex) setSelection({id: slides[index].id, previousIndex: activeIndex});
    setDragOffset(0);
  }, [activeIndex, slides]);

  const move = useCallback((direction: number) => {
    if (count < 2) return;
    const index = (activeIndex + direction + count) % count;
    select(index);
  }, [activeIndex, count, select]);

  useEffect(() => {
    const element = stage.current;
    if (!element || count < 2) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      // Vertical scrolling continues down the page until the carousel has keyboard focus.
      if (!horizontal && !event.shiftKey && !element.contains(document.activeElement)) return;
      const delta = horizontal ? event.deltaX : event.deltaY;
      if (!delta) return;
      event.preventDefault();
      const now = performance.now();
      const state = wheel.current;
      if (now - state.lastEvent > 180) state.total = 0;
      state.lastEvent = now;
      if (now - state.lastStep < 340) return;
      state.total += delta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientWidth : 1);
      if (Math.abs(state.total) >= 35) {
        move(Math.sign(state.total));
        state.total = 0;
        state.lastStep = now;
      }
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [count, move]);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => setReducedMotion(preference.matches);
    const updateVisibility = () => setPageVisible(!document.hidden);
    preference.addEventListener('change', updateMotion);
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      preference.removeEventListener('change', updateMotion);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, []);

  useEffect(() => {
    const element = stage.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, [count]);

  const advance = useEffectEvent(() => {
    if (!drag.current && !document.hidden) move(1);
  });

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setInterval(() => advance(), ROTATION_DELAY_MS);
    return () => window.clearInterval(timer);
  }, [activeIndex, rotating]);

  const finishDrag = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    if (current.moving) suppressClickUntil.current = performance.now() + 250;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const delta = current.lastX - current.x;
    if (!cancelled && current.moving && Math.abs(delta) >= 35) move(delta < 0 ? 1 : -1);
    setDragOffset(0);
  };

  if (!count) return null;

  return <div className="dp-player-wheel"
    onPointerEnter={event => { if (event.pointerType !== 'touch') setHovered(true); }}
    onPointerLeave={event => { if (event.pointerType !== 'touch') setHovered(false); }}
    onFocus={() => setFocusWithin(true)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusWithin(false); }}>
    <div ref={stage} className={`dp-carousel-stage${dragOffset ? ' is-dragging' : ''}`}
      role="region" aria-roledescription="carousel" aria-label="Players to Watch" aria-describedby={descriptionId} tabIndex={0}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        if (event.key === 'Home' || event.key === 'End') {
          select(event.key === 'Home' ? 0 : count - 1);
        } else move(event.key === 'ArrowRight' ? 1 : -1);
      }}
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary || count < 2) return;
        drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX,
          spacing: Math.min(230, event.currentTarget.clientWidth * .23), moving: false,
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches };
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
          if (event.pointerType !== 'touch') event.currentTarget.focus({ preventScroll: true });
        }
        current.lastX = event.clientX;
        if (!current.reducedMotion) setDragOffset(Math.max(-1, Math.min(1, delta / current.spacing)));
      }}
      onPointerUp={event => finishDrag(event)} onPointerCancel={event => finishDrag(event, true)}
      onLostPointerCapture={event => finishDrag(event, true)}>
      {slides.map((slide, index) => {
        const offset = (center: number) => ((index - center + count + Math.floor(count / 2)) % count) - Math.floor(count / 2);
        const distance = offset(activeIndex);
        const previous = offset(selection?.previousIndex ?? activeIndex);
        // Cards recycling behind the center must never animate across the foreground.
        const recycling = Math.abs(previous - distance) > 2 && Math.abs(previous) > 1
          && Math.abs(distance) > 1 && Math.sign(previous) !== Math.sign(distance);
        const position = distance + dragOffset;
        const depth = Math.abs(position);
        const active = index === activeIndex;
        const hidden = Math.abs(distance) > 2;
        const style = {
          '--dp-wheel-position': position,
          transform: `translateX(calc(var(--dp-wheel-position) * var(--dp-wheel-spacing))) translateY(${depth * 10}px) translateZ(${-depth * 55}px) rotateY(${-position * 10}deg) scale(${Math.max(.45, 1 - depth * .13)})`,
          opacity: Math.max(0, depth <= 1 ? 1 - depth * .38 : .62 - (depth - 1) * .32),
          zIndex: Math.round(100 - depth * 20),
        } as CSSProperties;
        return <div key={slide.id} className={`dp-carousel-slide${active ? ' is-active' : ''}${recycling ? ' is-recycling' : ''}`} style={style}
          data-carousel-index={index} data-active={active} role="group" aria-roledescription="slide"
          aria-label={`${index + 1} of ${count}: ${slide.name}`} aria-hidden={hidden} inert={hidden}>
          <div className="dp-carousel-card" aria-hidden={!active}>{slide.content}</div>
          {!active && !hidden && <button type="button" className="dp-carousel-select" aria-label={`Show ${slide.name}`}
            onClick={() => {
              if (performance.now() < suppressClickUntil.current) return;
              stage.current?.focus({ preventScroll: true });
              select(index);
            }} />}
        </div>;
      })}
    </div>
    <div className="dp-carousel-navigation" role="group" aria-label="Player carousel controls">
      <div className="dp-carousel-dots">{slides.map((slide, index) => <button type="button" key={slide.id}
        className="dp-carousel-dot" aria-label={`Show player ${index + 1}, ${slide.name}`} aria-pressed={index === activeIndex}
        onClick={() => select(index)} />)}</div>
    </div>
    <p className="dp-carousel-position" role="status" aria-live={rotating ? "off" : "polite"} aria-atomic="true">{activeIndex + 1} / {count} · {slides[activeIndex].name}</p>
    <p id={descriptionId} className="sr-only">Drag or swipe left and right, scroll horizontally, or select a player using the dots. When focused, use the arrow keys or mouse wheel. Home and End select the first and last players.</p>
  </div>;
}
