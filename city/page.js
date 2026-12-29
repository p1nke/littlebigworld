// Shows city/<name>.json. Everything on the page comes from that file or from words.js.
import { t, en } from '../src/i18n/index.js';
import words from './words.js';
for (const [k, v] of Object.entries(words)) en[`city.${k}`] = v;

const w = (key, vars) => t(`city.${key}`, vars), num = (n) => n.toLocaleString('en'), pct = (a, b) => Math.round((100 * a) / b), KINDS = ['kindergarten', 'primary', 'playground'];
function el(tag, attrs = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids.filter((k) => k !== null)); return e; }
const p = (text, cls) => el('p', cls ? { class: cls } : {}, text), nameOf = (o) => o.name || w('noName', { by: o.by }), roadOf = (c) => c.road.slice(0, 2).join(' / ');

function meter(label, part, all) {
  const v = pct(part, all);
  return el('div', { class: 'meter', title: `${num(part)} / ${num(all)}` }, el('span', {}, label), el('b', {}, `${v}%`), el('span', { class: 'track' }, el('i', { style: `width:${v}%` })));
}
const helpLine = (c) => (c.help.length ? w('help', { list: c.help.map((h) => w(`help.${h.what}`, { n: h.metres })).join(', ') }) : w('helpNone'));

function locator(c) {
  const m = c.map, NS = 'http://www.w3.org/2000/svg', s = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; }, u = m.half / 100;
  const svg = s('svg', { viewBox: `${-m.half} ${-m.half} ${2 * m.half} ${2 * m.half}`, role: 'img', 'aria-label': w('mapAlt', { road: roadOf(c) }) }), line = (list) => list.map((l) => { let d = ''; for (let i = 0; i < l.length; i += 2) d += `${i ? 'L' : 'M'}${l[i]} ${-l[i + 1]}`; return d; }).join('');
  for (const k of ['path', 'street', 'wall', 'fast']) svg.append(s('path', { d: line(m[k]), class: k, 'stroke-width': u * { path: 0.6, street: 1.8, wall: 1.2, fast: 3.6 }[k] }));
  for (let i = 0; i < m.homes.length; i += 2) svg.append(s('circle', { cx: m.homes[i], cy: -m.homes[i + 1], r: 1.5 * u, class: 'home' }));
  for (const o of m.places) { const r = s('rect', { x: o.x - 4 * u, y: -o.y - 4 * u, width: 8 * u, height: 8 * u, rx: 2 * u, class: `place ${o.kind}`, 'stroke-width': u }), title = s('title', {}); title.textContent = `${w(o.kind)}: ${nameOf({ ...o, by: '' })}`; r.append(title); svg.append(r); }
  svg.append(s('circle', { cx: 0, cy: 0, r: 7 * u, class: 'spot', 'stroke-width': 2.6 * u }));
  return svg;
}
const crossing = (r) => (c) => {
  const seen = w(`checked.${c.lat},${c.lon}`), hand = seen.startsWith('city.') ? null : p(`${w('checked')} ${seen}`, 'note');
  return el('li', { class: 'card' }, locator(c), el('div', {}, el('h4', {}, `${c.rank}. ${w('spot', { road: roadOf(c), by: c.by })}`), p(w('homesGain', { n: num(c.homes) }), 'big'), r.rules.unit === 'door' ? p(w('inBuildings', { n: num(c.buildings) }), 'note') : null,
    el('ul', {}, ...c.opens.slice(0, 3).map((o) => el('li', {}, w('opens', { kind: w(o.kind), name: nameOf(o), n: num(o.homes) })))), p(helpLine(c), 'note'), hand));
};
const island = (i) => el('li', {}, el('h4', {}, nameOf(i)), p(w(i.kind), 'note'), meter(w('islandLine', { lights: num(i.lights), open: num(i.open) }), i.lights, i.open), i.fix ? p(w('islandFix', { road: i.fix.road.slice(0, 2).join(' / ') || w('noName', { by: i.fix.by }), n: num(i.fix.homes) }), 'note') : null);
function listOf(items, make, first) {
  const ol = el('ul', { class: 'list' }, ...items.slice(0, first).map(make)); if (items.length <= first) return ol;
  const b = el('button', { type: 'button' }, w('more', { n: items.length })); b.onclick = () => { ol.append(...items.slice(first).map(make)); ol.children[first].tabIndex = -1; ol.children[first].focus(); b.remove(); };
  return el('div', {}, ol, b);
}

function show(r, id) {
  const main = document.querySelector('main'), of = r.kinds.primary, lead = r.islands.filter((i) => i.kind !== 'playground');
  main.replaceChildren(
    p(w('oldMap', { date: r.mapDate }), 'old'),
    el('section', {}, el('p', { class: 'hero' }, el('strong', {}, String(pct(of.near - of.lights, of.near))), el('span', {}, w('headline'))), p(w(r.rules.unit === 'door' ? 'unitDoor' : 'unitBuilding', { n: num(r.homes.counted) }), 'note')),
    el('section', {}, el('h3', {}, w('canWalk')), ...KINDS.map((k) => el('div', { class: 'kind' }, el('h4', {}, w(k)), meter(w('lights'), r.kinds[k].lights, r.kinds[k].near), meter(w('never'), r.kinds[k].never, r.kinds[k].near))), p(w('wayRound', { n: num(r.wayRound.primary.middle) }), 'note'), p(w('drawing', { n: num(r.missing.doubtful), all: num(r.cutFromAny.lights) }), 'note')),
    el('section', {}, el('h2', {}, w('crossings')), p(w('crossingsIntro')), p(w('legend'), 'note'), listOf(r.crossings, crossing(r), 5)),
    el('section', {}, el('h2', {}, w('slow')), p(w('slowIntro')), el('ul', { class: 'rows' }, ...r.slow.map((s) => el('li', {}, el('span', {}, w('slowLine', { road: s.road, km: s.km })), el('b', {}, w('homesGain', { n: num(s.homes) })))))),
    el('section', {}, el('h2', {}, w('islands')), p(w('islandsIntro')), listOf(lead, island, 6), p(w('playIslands', { n: r.islands.length - lead.length }), 'note')),
    el('section', {}, el('h2', {}, w('measured')), ...['m1', 'm2', 'm3', 'm4'].map((k) => p(w(k))), el('p', { class: 'note' }, `${w('source')} `, el('a', { href: 'https://www.openstreetmap.org/copyright' }, r.attribution), ' · ', el('a', { href: `${id}.json` }, w('data')))));
}

const tabs = [...document.querySelectorAll('nav button')];
async function open(id) {
  tabs.forEach((b) => b.setAttribute('aria-pressed', b.value === id)); const main = document.querySelector('main'); main.replaceChildren(p(w('loading')));
  try { const res = await fetch(`${id}.json`); if (!res.ok) throw new Error(res.status); const r = await res.json(); if (tabs.find((b) => b.value === id).getAttribute('aria-pressed') === 'true') show(r, id); } catch { main.replaceChildren(p(w('failed'))); }
  history.replaceState(null, '', `#${id}`);
}
document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = w(e.dataset.t); }); document.title = w('title');
tabs.forEach((b) => { b.onclick = () => open(b.value); });
open(location.hash === '#utrecht' ? 'utrecht' : 'leipzig');
