// The parent's own rules: how far, crossing where, and from which speed a road counts as fast. Every change shows at once.
import { t } from '../i18n/index.js';
import { h, s } from './dom.js';
import { num } from './words.js';
import { FAR, minutes } from './model.js';

const SPEEDS = [30, 40, 50, 60];

export function rulesView({ onChange }) {
  const far = h('input', { type: 'range', id: 'rule-far', min: FAR.min, max: FAR.max, step: FAR.step, 'aria-describedby': 'rule-far-time' });
  const metres = h('output', { for: 'rule-far', class: 'rule-value' }), time = h('span', { id: 'rule-far-time', class: 'rule-hint' });
  const cross = choices('cross', ['none', 'signals', 'marked'], (v) => [crossingSketch(v), h('span', {}, t(`app.rules.cross.${v}`))], (v) => onChange({ cross: v }));
  const fast = choices('fast', SPEEDS, (v) => h('span', {}, t('app.rules.speed', { n: v })), (v) => onChange({ fastFrom: +v }));
  const el = h('section', { class: 'rules', 'aria-labelledby': 'rules-title' }, h('h2', { id: 'rules-title' }, t('app.rules.title')),
    h('div', { class: 'rule' }, h('label', { for: 'rule-far' }, t('app.rules.far')), h('p', { class: 'rule-says' }, metres, ' ', time), h('div', { class: 'way' }, far)),
    h('fieldset', { class: 'rule' }, h('legend', {}, t('app.rules.cross')), h('div', { class: 'choices choices-cross' }, cross)),
    h('details', { class: 'more' }, h('summary', {}, t('app.rules.more')), h('fieldset', { class: 'rule' }, h('legend', {}, t('app.rules.fast')), h('div', { class: 'choices choices-fast' }, fast), h('p', { class: 'fine' }, t('app.rules.fastNote')))));

  const say = (m) => {
    metres.textContent = t('app.rules.farValue', { metres: num(m) }); time.textContent = t('app.rules.farMinutes', { n: minutes(m) });
    far.setAttribute('aria-valuetext', metres.textContent + ', ' + time.textContent); far.style.setProperty('--at', (m - FAR.min) / (FAR.max - FAR.min));
  };
  far.addEventListener('input', () => { say(+far.value); onChange({ limitM: +far.value }, { still: true }); });       // still moving: draw, but do not fetch or work out more
  far.addEventListener('change', () => onChange({ limitM: +far.value }));

  return {
    el,
    update({ world, options }) {
      el.hidden = !world;
      if (+far.value !== options.limitM || !metres.textContent) { far.value = options.limitM; say(options.limitM); }
      for (const [list, v] of [[cross, options.cross], [fast, options.fastFrom]]) for (const c of list) { const r = c.querySelector('input'); r.checked = r.value === String(v); }
    },
  };
}

const choices = (name, values, inside, onPick) => values.map((v) => h('label', { class: 'choice' }, h('input', { type: 'radio', name: 'rule-' + name, value: v, onchange: () => onPick(v) }), inside(v)));

// A piece of road from above, as the child meets it: nothing to cross on, traffic lights, or also stripes.
function crossingSketch(kind) {
  const stripes = kind === 'marked' && [0, 1, 2, 3].map((i) => s('rect', { x: 21, y: 6.5 + i * 5.2, width: 14, height: 2.8, class: 'sketch-paint' }));
  const lights = (x, y) => s('g', { transform: `translate(${x} ${y})` }, s('rect', { x: -3.5, y: -7, width: 7, height: 14, rx: 2.5, class: 'sketch-post' }), s('circle', { cy: -3, r: 2, class: 'sketch-red' }), s('circle', { cy: 3, r: 2, class: 'sketch-green' }));
  return s('svg', { viewBox: '0 0 56 32', class: 'sketch', 'aria-hidden': 'true' }, s('rect', { x: 0, y: 4, width: 56, height: 24, class: 'sketch-road' }),
    kind === 'marked' ? s('path', { d: 'M3 16h13M41 16h12', class: 'sketch-line' }) : s('path', { d: 'M3 16h50', class: 'sketch-line' }), stripes,
    kind === 'signals' && lights(28, 16), kind === 'marked' && lights(10, 16), kind === 'none' && s('path', { d: 'M20 8l16 16M36 8 20 24', class: 'sketch-no' }));
}
