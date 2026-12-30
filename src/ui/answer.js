// The answer: one sentence with one big number, and the same thing as a field of football pitches.
import { t } from '../i18n/index.js';
import { h, rich, swap, calm } from './dom.js';
import { answerOf, pitches, worthTrying } from './model.js';
import { num } from './words.js';
import { roadNumber } from './number.js';
import { pitchField } from './field.js';

export function answerView({ onCrossing }) {
  const line = h('h2', { class: 'answer-line', id: 'answer-title' }), share = h('p', { class: 'share' }), legend = h('ul', { class: 'legend' });
  const big = roadNumber(), field = pitchField(), el = h('section', { class: 'answer', 'aria-labelledby': 'answer-title' }, line, share, field.el, legend);
  let run = 0;

  // The sentence around the number. The number and its unit form one block, wherever a language puts them.
  function write(n, hectares, mode) {
    const key = n < 1 ? (mode === 'example' ? 'app.answer.exampleTiny' : 'app.answer.yoursTiny') : mode === 'example' ? 'app.answer.example' : 'app.answer.yours';
    const unit = (words) => h('span', { class: 'unit' }, words, h('small', {}, t('app.answer.hectares', { n: num(hectares) })));
    const parts = rich(t(key, { n: num(n) }), { big: () => big.el, unit });
    const lock = h('span', { class: 'lock' }), out = [];
    for (const p of parts) if (p === big.el || p.className === 'unit') { if (!out.includes(lock)) out.push(lock); lock.append(p); } else out.push(h('span', { class: 'answer-words' }, p));
    swap(line, out);
  }

  function legendOf(now, extra, all, tried) {
    swap(legend,
      extra > 0 && !tried && h('li', { class: 'key-extra' }, h('a', { href: '#crossing', onclick: onCrossing }, t('app.field.extra', { n: num(extra) }))),
      all > now && h('li', { class: 'key-all' }, t('app.field.all', { n: num(all) })));
  }

  return {
    el, big: line,
    update({ world, base, tried, mode }) {
      el.hidden = !world; if (!world) return;
      const a = answerOf(world), best = base.crossings[0], extra = !tried && worthTrying(best, base.hectares) ? pitches(best.gain) : 0;
      write(a.now, a.hectares, mode); share.textContent = a.noPavement ? t(a.noPavement.name ? 'app.share.noPavement' : 'app.share.noPavementHere', { road: a.noPavement.name }) : t(`app.share.${a.share}`);
      legendOf(a.now, extra, a.all, tried);
      if (!run) big.set(Math.max(1, a.now));
      field.set({ ...(run ? {} : { now: a.now }), extra, all: a.all }, [t('app.field.now', { n: num(a.now) }), t('app.field.all', { n: num(a.all) })].join(', '));
    },
    // Counts up in step with the colour on the map: at every moment the number is the ground reached so far.
    grow(world, before, ms, onStep = () => {}) {
      const mine = ++run, end = answerOf(world).now, show = (n) => { big.set(Math.max(1, n)); field.set({ now: n }); onStep(n); };
      if (calm() || !ms) { run = 0; show(end); return; }
      const reached = growthOf(world, before), t0 = performance.now(); big.walk(true);
      const tick = (now) => {
        if (mine !== run) return;
        const p = Math.min(1, (now - t0) / ms); show(p < 1 ? reached(p * (1 + 0.55 * (1 - p))) : end);      // the same pace as the colour on the map
        if (p < 1) requestAnimationFrame(tick); else { run = 0; big.walk(false); }
      };
      requestAnimationFrame(tick);
    },
  };
}

// → pitches reached when the walk has got a share p of the way. Ground that was there before stays.
export function growthOf(world, before = null) {
  const had = new Set((before?.squares || []).map(([i, j]) => i + ',' + j)), fresh = world.squares.filter(([i, j]) => !had.has(i + ',' + j)).map((q) => q[2]).sort((a, b) => a - b);
  const each = world.squares.length ? world.hectares / world.squares.length : 0, kept = world.squares.length - fresh.length, from = before && fresh.length ? fresh[0] : 0, to = fresh.at(-1) ?? 0;
  return (p) => { const d = from + (to - from) * p; let n = 0; while (n < fresh.length && fresh[n] <= d) n++; return pitches((kept + n) * each); };
}
