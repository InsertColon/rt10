/* ==========================================================================
   motion.js — interface motion: rolling numbers, scroll reveals, sliding
   segmented controls, card tilt, ripples and animated open/close layers.
   ========================================================================== */

(function (global) {
  'use strict';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const easeOut = (t) => 1 - Math.pow(1 - t, 4);
  const tweens = new WeakMap();
  const hideTimers = new WeakMap();

  /* Rolls a number from whatever the element currently shows to `value`. */
  function number(el, value, format, duration = 1400) {
    if (!el) return;
    const prev = tweens.get(el);
    const from = prev ? prev.current : 0;
    if (prev) cancelAnimationFrame(prev.raf);

    const state = { current: from, raf: 0 };
    tweens.set(el, state);

    if (reduced.matches || from === value || document.hidden) {
      state.current = value;
      el.textContent = format(value);
      return;
    }

    const start = performance.now();
    const frame = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      state.current = from + (value - from) * easeOut(t);
      el.textContent = format(t === 1 ? value : state.current);
      if (t < 1) state.raf = requestAnimationFrame(frame);
    };
    el.textContent = format(from);
    state.raf = requestAnimationFrame(frame);
  }

  /* Elements with [data-reveal] rise into place the first time they are seen. */
  const revealer =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          (entries) => {
            entries
              .filter((e) => e.isIntersecting)
              .forEach((entry, i) => {
                const el = entry.target;
                revealer.unobserve(el);
                el.style.transitionDelay = `${i * 90}ms`;
                el.classList.add('in-view');
                setTimeout(() => {
                  el.style.transitionDelay = '';
                  el.removeAttribute('data-reveal');
                  el.classList.remove('in-view');
                }, 1100 + i * 90);
              });
          },
          { threshold: 0.08 }
        )
      : null;

  function reveal(el) {
    if (!revealer || reduced.matches) return;
    el.setAttribute('data-reveal', '');
    revealer.observe(el);
  }

  /* A highlight pill that glides between the buttons of a segmented control. */
  function segmented(group) {
    const pill = document.createElement('span');
    pill.className = 'seg-pill';
    pill.setAttribute('aria-hidden', 'true');
    group.prepend(pill);
    group.classList.add('has-pill');

    const place = () => {
      const active = group.querySelector('button.active');
      if (!active || !active.offsetWidth) return;
      pill.style.width = `${active.offsetWidth}px`;
      pill.style.height = `${active.offsetHeight}px`;
      pill.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
    };

    new MutationObserver(place).observe(group, { subtree: true, attributes: true, attributeFilter: ['class'] });
    if ('ResizeObserver' in window) new ResizeObserver(place).observe(group);
    place();
  }

  /* 3D tilt with a light that follows the pointer. */
  function tilt(container, selector) {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let active = null;
    const release = () => {
      if (!active) return;
      active.classList.remove('tilting');
      active.style.removeProperty('--rx');
      active.style.removeProperty('--ry');
      active = null;
    };
    container.addEventListener('pointermove', (e) => {
      const card = e.target.closest(selector);
      if (card !== active) release();
      if (!card || reduced.matches) return;
      active = card;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      card.classList.add('tilting');
      card.style.setProperty('--rx', `${((0.5 - y) * 7).toFixed(2)}deg`);
      card.style.setProperty('--ry', `${((x - 0.5) * 9).toFixed(2)}deg`);
      card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    });
    container.addEventListener('pointerleave', release);
  }

  function ripple(e) {
    const btn = e.target.closest('.btn-primary, .btn-outline, .btn-danger, .preset-btn');
    if (!btn || reduced.matches) return;
    const r = btn.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2;
    const dot = document.createElement('span');
    dot.className = 'ripple';
    dot.style.width = dot.style.height = `${size}px`;
    dot.style.left = `${(e.clientX || r.left + r.width / 2) - r.left - size / 2}px`;
    dot.style.top = `${(e.clientY || r.top + r.height / 2) - r.top - size / 2}px`;
    btn.appendChild(dot);
    setTimeout(() => dot.remove(), 650);
  }

  /* Animated counterparts of adding / removing `.hidden`. */
  function show(el) {
    clearTimeout(hideTimers.get(el));
    el.classList.remove('hidden');
    void el.offsetWidth; // commit the closed styles so the transition runs
    el.classList.add('is-open');
  }

  function hide(el) {
    if (el.classList.contains('hidden')) return;
    el.classList.remove('is-open');
    clearTimeout(hideTimers.get(el));
    hideTimers.set(el, setTimeout(() => el.classList.add('hidden'), reduced.matches ? 0 : 340));
  }

  /* Reorders keyed children, sliding the ones that move. */
  function flip(container, mutate) {
    const before = new Map(
      Array.from(container.children).map((c) => [c, c.getBoundingClientRect()])
    );
    mutate();
    if (reduced.matches) return;
    Array.from(container.children).forEach((child) => {
      const old = before.get(child);
      if (!old) return;
      const now = child.getBoundingClientRect();
      const dx = old.left - now.left;
      const dy = old.top - now.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      child.animate(
        [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }],
        { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    });
  }

  function init() {
    document.querySelectorAll('.shader-switcher, .unit-toggle, .filter-tabs').forEach(segmented);
    document.querySelectorAll('.kpi-strip, .section-head, .games-toolbar, .site-footer').forEach(reveal);
    document.addEventListener('pointerdown', ripple);

    const header = document.querySelector('.site-header');
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      header.style.setProperty('--scroll', max > 0 ? (window.scrollY / max).toFixed(4) : 0);
      header.classList.toggle('scrolled', window.scrollY > 12);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    document.body.classList.add('booted');
  }

  global.DevexMotion = { init, number, reveal, tilt, show, hide, flip };
})(window);
