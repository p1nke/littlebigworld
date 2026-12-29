// "One crossing would change this": the spot where a single new crossing helps most, and a button to try it out.
// The stripes are the switch: only outlines while the crossing is a wish, painted while it is being tried.
import { t } from '../i18n/index.js';
import { h, rich, swap } from './dom.js';
import { placeMark } from './icons.js';
import { opensList, pitches, worthTrying } from './model.js';
import { metresText, num, roadName, roadSigns } from './words.js';

const STRIPES = 9;
const isNew = (c) => !c.control || c.control === 'none';      // nothing there yet

export function crossingView({ onTry, onExists, onLetter, canWrite }) {
  const el = h('section', { class: 'crossing', id: 'crossing', 'aria-labelledby': 'crossing-title', tabindex: '-1' });
  const roadsOf = (c) => () => roadSigns(c.names.length ? c.names : [''], 2);

  function adds(c) {
    const n = pitches(c.gain), there = !isNew(c);
    if (there) return h('p', { class: 'cross-adds' }, rich(t(`app.cross.there.${c.control}`), { roads: roadsOf(c) }));      // nothing to build, only to allow
    return h('p', { class: 'cross-adds' }, n >= 1 ? rich(t('app.cross.adds', { n: num(n) }), { roads: roadsOf(c) }) : rich(t('app.cross.addsLittle'), { roads: roadsOf(c) }), ' ', t('app.cross.where', { metres: metresText(c.metres) }));
  }
  const opens = (c, painted) => { const list = opensList(c.opens); return list.length > 0 && h('div', { class: 'opens' }, h('p', {}, t('app.cross.opens')), h('ul', {}, list.slice(0, 6).map((o) => h('li', {}, placeMark(o.kind, painted), h('span', {}, o.name || (o.n > 1 ? t(`places.count.${o.kind}`, { n: o.n }) : t(`places.one.${o.kind}`))))))); };

  function other(c) {
    const n = pitches(c.gain), what = n >= 1 ? t('app.cross.other', { n: num(n) }) : t('app.cross.otherLittle');
    return h('li', {}, h('span', {}, rich(what, { roads: roadsOf(c) })), h('button', { class: 'plate plate-small', type: 'button', 'data-key': `try-${Math.round(c.x)}-${Math.round(c.y)}`, 'aria-label': t('app.cross.tryOther', { road: c.names.map(roadName).join(', ') }), onclick: () => onTry(c) }, t('app.cross.try')));
  }

  return {
    el,
    update({ world, base, tried, looking }) {
      el.hidden = !world; if (!world) return;
      const good = base.crossings.filter(worthTrying), main = tried || good[0], rest = good.filter((c) => c !== main);
      if (!main) {
        el.classList.remove('is-painted');
        swap(el, h('h2', { id: 'crossing-title' }, t('app.cross.titleNo')), h('p', { class: looking ? 'is-busy' : '' }, t(looking ? 'app.cross.looking' : 'app.cross.none')));
        return;
      }
      const painted = !!tried;
      // the class has to change after the stripes are in the page, or there is nothing to see being painted
      const stripes = h('div', { class: 'stripes', 'aria-hidden': 'true' }, Array.from({ length: STRIPES }, (_, i) => h('i', { style: `--i:${i}` })));
      const was = el.classList.contains('is-painted');
      swap(el, h('h2', { id: 'crossing-title' }, t('app.cross.title')), stripes, adds(main),
        h('p', { class: 'cross-now' }, painted && t('app.cross.now', { now: num(pitches(world.hectares)), before: num(pitches(base.hectares)) })),
        h('p', { class: 'cross-do' }, h('button', { class: painted ? 'plate' : 'sign', type: 'button', 'data-key': 'try', onclick: () => onTry(painted ? null : main) }, t(painted ? 'app.cross.undo' : 'app.cross.try')),
          painted && isNew(main) && canWrite() && h('button', { class: 'sign', type: 'button', 'data-key': 'ask', onclick: () => onLetter(main) }, t('app.cross.letter')),
          !painted && isNew(main) && h('button', { class: 'quiet', type: 'button', 'data-key': 'exists', onclick: () => onExists(main) }, t('app.cross.exists'))),
        opens(main, painted),
        rest.length > 0 && h('div', { class: 'others' }, h('p', {}, t('app.cross.others')), h('ul', {}, rest.map(other))));
      if (was !== painted) requestAnimationFrame(() => requestAnimationFrame(() => el.classList.toggle('is-painted', painted)));
    },
  };
}
