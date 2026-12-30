// What a map cannot vouch for: water, tracks, streets without a speed. With one honest sentence on top.
import { t } from '../i18n/index.js';
import { h, swap } from './dom.js';
import { icon } from './icons.js';
import { howMany } from './sites.js';
import { metresText, num, roadName } from './words.js';

const ICON = { water: 'water', rail: 'rail', tram: 'tram', 'map-gap': 'gap' }, NAMES = 3, FIRST = 3;
const where = (m) => (m < 15 ? t('app.check.atHome') : t('app.check.near', { metres: metresText(m) }));

export function checksView() {
  const el = h('section', { class: 'checks', id: 'checks', 'aria-labelledby': 'checks-title' }); let all = false, last = null;

  // Twenty streets without a speed are one thing to look at, not twenty. Water and tracks stay on their own.
  function lines(checks) {
    const speeds = checks.filter((c) => c.kind === 'unsure-speed'), rest = checks.filter((c) => c.kind !== 'unsure-speed'), byKind = new Map();
    for (const c of rest) { const k = c.kind + '|' + c.name; if (!byKind.has(k)) byKind.set(k, c); }
    const out = [...byKind.values()].slice(0, 6).map((c) => h('li', {}, icon(ICON[c.kind] || 'ask'), h('span', {}, h('strong', {}, c.name || t(`places.check.${c.kind}`)), h('span', {}, c.name ? t('app.place.kindHow', { kind: t(`places.check.${c.kind}`), how: where(c.metres) }) : where(c.metres)))));
    if (speeds.length) {
      const names = speeds.map((c) => c.name).filter(Boolean), shown = names.slice(0, NAMES).map(roadName).join(', ');
      out.push(h('li', {}, icon('ask'), h('span', {}, h('strong', {}, t('app.check.speeds', { n: num(speeds.length) })), names.length > 0 && h('span', {}, names.length > NAMES ? t('app.check.andMore', { names: shown, n: num(names.length - NAMES) }) : shown))));
    }
    return out;
  }
  return { el, update: draw };
  function draw(state) {
    const { world, mode, worksShown } = state; if (world !== last?.world) all = false; last = { ...state };
    el.hidden = !world; if (!world) return;
    const list = lines(world.checks), names = [...new Set(worksShown.map((w) => w.name).filter(Boolean))];
    // roadworks first: they are the newest thing on the map, and the one most likely to have changed
    if (worksShown.length) list.unshift(h('li', {}, icon('site'), h('span', {}, h('strong', {}, t('app.site.found', { n: num(howMany(worksShown)) })), h('span', {}, [names.length && (names.length > NAMES ? t('app.check.andMore', { names: names.slice(0, NAMES).join(', '), n: num(names.length - NAMES) }) : names.join(', ')) + '. ', t('app.site.ask')].filter(Boolean).join('')))));
    const more = list.length - FIRST;
    swap(el, h('h2', { id: 'checks-title' }, t('app.check.title')), mode !== 'home' && h('p', { class: 'promise' }, t('app.check.lead')), list.length ? h('ul', { class: 'check-list' }, more > 1 && !all ? list.slice(0, FIRST) : list) : h('p', {}, t('app.check.none')),
      more > 1 && h('button', { class: 'quiet', type: 'button', 'data-key': 'all-checks', 'aria-expanded': String(all), onclick: () => { all = !all; draw(last); } }, all ? t('app.place.showLess') : t('app.place.showMore', { n: num(more) })));
  }
}
