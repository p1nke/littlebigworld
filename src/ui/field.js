// The comparison as a picture: one small football pitch for every pitch of ground. Green ones are the child's world now,
// blue outlines are what one new crossing would add, grey outlines are what fast roads keep away.
import { h, s } from './dom.js';

const RATIO = 68 / 105, GAP = 0.2, LIMIT = 900;      // more than LIMIT marks would only be noise

export function pitchField(maxHeight = 124) {
  const svg = s('svg', { class: 'field', role: 'img' }), el = h('div', { class: 'field-box' }, svg);
  let marks = [], state = { now: 0, extra: 0, all: 0 }, width = 0;

  // the largest pitches that still fit, so ten look like ten and four hundred like four hundred
  function lay() {
    const n = Math.min(LIMIT, Math.max(state.all, state.now + state.extra, 1));
    width = el.clientWidth || 340;
    let w = 30, cols, rows;
    for (; w > 4; w -= 0.5) { cols = Math.floor((width + w * GAP) / (w * (1 + GAP))); rows = Math.ceil(n / cols); if (rows * w * (RATIO + GAP) <= maxHeight) break; }
    const step = w * (1 + GAP), rise = w * (RATIO + GAP), high = w * RATIO;
    marks = Array.from({ length: n }, (_, i) => s('g', { transform: `translate(${((i % cols) * step + 1).toFixed(1)} ${(Math.floor(i / cols) * rise + 1).toFixed(1)})` },
      s('rect', { width: (w - 1).toFixed(1), height: (high - 1).toFixed(1), rx: 1 }), w > 9 && s('path', { d: `M${((w - 1) / 2).toFixed(1)} 0v${(high - 1).toFixed(1)}` })));
    svg.setAttribute('viewBox', `0 0 ${width} ${(rows * rise + 2).toFixed(1)}`); svg.setAttribute('height', (rows * rise + 2).toFixed(1));
    svg.replaceChildren(...marks); paint();
  }
  const paint = () => marks.forEach((m, i) => { const c = i < state.now ? 'is-now' : i < state.now + state.extra ? 'is-extra' : 'is-away'; if (m.getAttribute('class') !== c) m.setAttribute('class', c); });

  new ResizeObserver(() => { if (Math.abs((el.clientWidth || 0) - width) > 4) lay(); }).observe(el);
  return {
    el,
    set(next, label) {
      const before = Math.max(state.all, state.now + state.extra); state = { ...state, ...next };
      if (label) svg.setAttribute('aria-label', label);
      if (!marks.length || Math.max(state.all, state.now + state.extra) !== before) lay(); else paint();
    },
  };
}
