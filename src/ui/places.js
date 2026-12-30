// Two lists: what is in the child's world, and what is just out of reach and which road is in the way.
import { t } from '../i18n/index.js';
import { h, rich, swap } from './dom.js';
import { icon, placeMark } from './icons.js';
import { listPlaces, shortList, roadsInTheWay, missingKinds } from './model.js';
import { howFar, minutesText, metresText, roadSigns, num } from './words.js';
import { straightWay } from './explorer.js';
import { walkText } from './walk.js';

const FIRST = 3;      // lines before "show more"

export function placesView({ onPlace, onFixCrossing, routeOf }) {
  const all = { inside: false, 'cut-off': false };     // which list is unfolded
  const el = h('section', { class: 'places' }); let last;

  function row(r, state) {
    const p = r.place, open = r.ids.includes(state.selected), inside = p.status === 'inside', kind = t(`places.one.${p.kind}`);
    const title = p.name || (r.n > 1 ? t(`places.count.${p.kind}`, { n: r.n }) : kind), how = minutesText(p.metres);
    const roads = inside ? [] : roadsInTheWay(straightWay(state.world, p), state.options.cross, state.world.walls);
    return h('li', { class: open ? 'row is-open' : 'row' },
      h('button', { type: 'button', class: 'row-head', 'data-key': 'place-' + p.id, 'aria-expanded': String(open), onclick: () => onPlace(open ? null : p.id) },
        placeMark(p.kind, inside), h('span', { class: 'row-text' }, h('strong', {}, title), h('span', { class: 'row-how' }, p.name ? t('app.place.kindHow', { kind, how }) : how),
          roads.length > 0 && h('span', { class: 'row-block' }, rich(t('app.place.roads', { n: roads.length }), { roads: () => roadSigns(roads) }))), icon('open', { class: 'icon row-arrow' })),
      open && h('div', { class: 'row-more' }, h('p', {}, howFar(p.metres)), walkText(p, routeOf(p), state, onFixCrossing)));
  }

  function list(status, rows, state) {
    const some = shortList(rows, FIRST), show = all[status] ? rows : some, hidden = rows.length - some.length;
    return [h('ul', { class: 'rows' }, show.map((r) => row(r, state))),
      hidden > 0 && h('button', { class: 'quiet', type: 'button', 'data-key': 'all-' + status, 'aria-expanded': String(all[status]), onclick: () => { all[status] = !all[status]; draw(last); } }, all[status] ? t('app.place.showLess') : t('app.place.showMore', { n: num(hidden) }))];
  }

  function draw(state) {
    last = state; el.hidden = !state.world; if (!state.world) return;
    const { places } = state.world, inside = listPlaces(places, 'inside'), out = listPlaces(places, 'cut-off');
    // a place picked on the map has to be in the list, even when it was folded away
    for (const [status, rows] of [['inside', inside], ['cut-off', out]]) if (state.selected && !shortList(rows, FIRST).some((r) => r.ids.includes(state.selected)) && rows.some((r) => r.ids.includes(state.selected))) all[status] = true;
    swap(el, h('h2', {}, t('app.in.title')), inside.length ? list('inside', inside, state) : h('p', {}, t('app.in.none')),
      h('h2', {}, t('app.out.title')), out.length ? list('cut-off', out, state) : h('p', {}, t('app.out.none')),
      missing(state));
  }
  const missing = (state) => { const kinds = missingKinds(state.world.places); return kinds.length > 0 && h('div', { class: 'missing' }, kinds.map((k) => h('p', { class: 'fine' }, t(`app.place.missing.${k}`, { metres: metresText(state.options.limitM) })))); };

  return { el, update: draw, fold() { all.inside = all['cut-off'] = false; } };
}
