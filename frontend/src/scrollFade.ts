// Route content panels and major sections. Fixed controls and overlays stay outside this list.
const sections = [
  '.season-pulse', '.ud-forecast', '.ud-bottom-grid > section',
  '.pi-watch', '.pi-directory', '.pi-profile .pi-panel', '.pi-compare',
  '.mx-panel', '.ph-panel', '.mb-game-picker', '.mb-main > .mb-panel',
  '.pb-history', '.pb-detail', '.info-section',
].join(', ');

export function observeScrollFade(panel: HTMLElement, seen: WeakSet<Element>) {
  if (typeof IntersectionObserver === 'undefined' || typeof panel.animate !== 'function') return;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pending = new Set<Element>();
  const animations = new Map<Element, Animation>();

  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting || !pending.delete(target)) continue;
      observer.unobserve(target);
      seen.add(target);
      if (motion.matches || target.contains(document.activeElement)) continue;
      const animation = target.animate([{opacity: 0.42, translate: '0 40px'}, {opacity: 1, translate: '0 0'}], {
        duration: 1150,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      });
      animations.set(target, animation);
      animation.onfinish = () => { animations.delete(target); };
    }
  });

  const scan = () => {
    for (const target of pending) {
      if (panel.contains(target) && !target.closest('[hidden]')) continue;
      observer.unobserve(target);
      pending.delete(target);
    }
    for (const target of panel.querySelectorAll(sections)) {
      if (seen.has(target) || pending.has(target) || target.closest('[hidden], dialog, [role="dialog"]')) continue;
      const bounds = target.getBoundingClientRect();
      if (bounds.height === 0) continue;
      if (motion.matches || bounds.top < window.innerHeight) {
        seen.add(target);
      } else {
        pending.add(target);
        observer.observe(target);
      }
    }
  };

  const cancelAnimations = () => {
    for (const animation of animations.values()) animation.cancel();
    animations.clear();
  };
  const onFocus = (event: FocusEvent) => {
    if (!(event.target instanceof Element)) return;
    for (const [target, animation] of animations) {
      if (!target.contains(event.target)) continue;
      animation.cancel();
      animations.delete(target);
    }
  };

  const mutations = new MutationObserver(scan);
  scan();
  mutations.observe(panel, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  panel.addEventListener('focusin', onFocus);
  motion.addEventListener('change', cancelAnimations);
  return () => {
    mutations.disconnect();
    observer.disconnect();
    cancelAnimations();
    panel.removeEventListener('focusin', onFocus);
    motion.removeEventListener('change', cancelAnimations);
  };
}
