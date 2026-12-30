// The page: keeps what is known in one place, lets the engine work, and tells every part of the page when something changed.
import './offline.js';
import { t, langs, loadLang, setLang } from './i18n/index.js';
import { DEFAULTS } from './engine/index.js';
import { createMap } from './map/index.js';
import { listDemos, loadDemo } from './data/demo.js';
import { loadArea, forgetEverything } from './data/overpass.js';
import { h, announce, calm } from './ui/dom.js';
import { lookAround } from './ui/env.js';
import { createMemory, cleanOptions, cleanHome, cleanCorrections } from './ui/memory.js';
import { createExplorer } from './ui/explorer.js';
import { addCorrection, undoCorrection, overridesFrom, piecesOf, crossingSpotNear, roadPointAt, spotOn, siteAt } from './ui/corrections.js';
import { worksNear } from './data/works.js';
import { worksHere, mySites, siteButton, minePanel, publicPanel } from './ui/sites.js';
import { answerOf, radiusFor } from './ui/model.js';
import { placeMark, icon, freshColours } from './ui/icons.js';
import { pitchText, num, roadName, howFar } from './ui/words.js';
import { askView } from './ui/ask.js';
import { homeView } from './ui/home.js';
import { answerView } from './ui/answer.js';
import { rulesView } from './ui/rules.js';
import { placesView } from './ui/places.js';
import { crossingView } from './ui/crossing.js';
import { fixView, roadPanel, crossingPanel } from './ui/fix.js';
import { checksView } from './ui/checks.js';
import { takeView } from './ui/take.js';
import { footView } from './ui/foot.js';
import { languageView } from './ui/language.js';
import { countVisit } from './ui/count.js';
import { waitView, WRONG } from './ui/wait.js';
import { createPanel } from './ui/panel.js';
import { tabsView } from './ui/tabs.js';
import { walkText } from './ui/walk.js';
import { dealView } from './ui/deal.js';
import { cleanDeal, emptyDeal } from './ui/dealmodel.js';
import { kidView, kidEntry } from './ui/kid.js';

const GROW_MS = 2500, MORE_MS = 1500;                  // how long the map lets the colour spread: from nothing, and for ground that is added
const env = lookAround(), memory = createMemory(), demos = listDemos();

document.documentElement.lang = setLang(await loadLang(memory.get('lang') || (navigator.languages || []).map((l) => l.split('-')[0]).find((l) => langs.includes(l)) || 'en'));
document.title = t('app.name');

const state = {
  mode: 'example', spot: null, asking: false,          // whose world
  world: null, base: null, tried: null, looking: false,// world is what is shown; base is the same without the crossing being tried
  options: cleanOptions(memory.get('options'), { limitM: DEFAULTS.limitM, cross: DEFAULTS.cross, fastFrom: DEFAULTS.fastFrom }),
  corrections: cleanCorrections(memory.get('corrections')), selected: null, remembers: memory.lasts, deal: emptyDeal(),
  works: [], worksShown: [],                           // published roadworks around this home, and those on the child's ground
};
let explorer = null, map = null, turn = 0, stop = null, reach = Infinity, later = 0, tapped = null, lastDemo = demos[0].id;

// ---------------------------------------------------------------------------------------------------- the page and its parts
const mapBox = h('div', { class: 'map-box' }), tagNumber = h('strong', {}), tagWords = h('span', {}), tag = h('p', { class: 'map-tag', 'aria-hidden': 'true', hidden: true }, tagNumber, ' ', tagWords);
const wait = waitView({ onStop: goBack, onExample: () => openDemo(lastDemo) });
const panel = createPanel({ onClose: () => { tapped = null; if (state.selected) select(null); } });
const stage = h('section', { class: 'map', id: 'map', 'aria-label': t('app.map.label') }, h('p', { class: 'unseen' }, t('app.map.words')), mapBox, tag, wait.el);

const answer = answerView({ onCrossing: (e) => { e.preventDefault(); tabs.show(crossing); crossing.el.focus({ preventScroll: true }); } });
const take = takeView({ env, getMap: () => map, getOsm: () => explorer.osm });
const ask = askView({ env, demos, onHome: openHome, onBack: () => { state.asking = false; update(); }, near: () => (state.mode === 'home' ? explorer?.home : null) });
const home = homeView({ onChange: () => { state.asking = true; update(); ask.focus(); }, onForget: forget });
const places = placesView({ onPlace: (id) => select(id), onFixCrossing: fixCrossingAt, routeOf: (p) => explorer.route(state.world, p, state.tried) });
const crossing = crossingView({ onTry: tryOut, onExists: fixCrossingAt });
const kid = kidView({ getMap: () => map, onOpen: () => { panel.close({ quietly: true }); if (state.tried) tryOut(null); map.showSigns(false); frameMap(); }, onClose: () => { map.showSigns(true); frameMap(); document.getElementById('kid-open').focus({ preventScroll: true }); } });
const deal = dealView({ env, getMap: () => map, getOsm: () => explorer.osm, onOpen: () => { panel.close({ quietly: true }); if (state.tried) tryOut(null); if (state.selected) select(null); map.showSigns(false); frameMap(); }, onClose: () => { map.setMarks(null); map.showSigns(true); frameMap(); },
  onChange: (d) => { state.deal = d; if (state.mode === 'home') memory.set('deal', { ...d, of: homeKey(state.spot) }); } });
const entry = kidEntry(() => { if (map && state.world) kid.open(state.base); }), rulesPart = rulesView({ onChange: changeRules }), fix = fixView({ onRoad: tapWay, onUndo: undo }), checks = checksView();
const tabs = tabsView([{ id: 'places', icon: 'place', parts: [places, crossing, checks] }, { id: 'rules', icon: 'rules', parts: [rulesPart, fix] }, { id: 'share', icon: 'pencil', parts: [deal, take] }]);
const careful = { el: h('p', { class: 'careful' }, h('span', {}, t('app.about.careful'))), update: (s) => { careful.el.hidden = s.mode !== 'home'; } };
const page = [ask, home, answer, entry, careful, tabs, footView({ env, onForget: forget })], parts = [...page, places, crossing, checks, rulesPart, fix, deal, take];
document.body.prepend(h('a', { class: 'skip', href: '#answer-title', onclick: (e) => { e.preventDefault(); answer.big.tabIndex = -1; answer.big.focus(); } }, t('app.skip')),
  h('main', { id: 'story' }, h('div', { class: 'top' }, h('p', { class: 'brand' }, icon('house'), t('app.name')), langs.length > 1 && languageView({ onLanguage: (l) => { memory.set('lang', l); location.reload(); } }).el), page.map((p) => p.el)), stage, panel.el, kid.el, deal.over);
function update() { document.body.classList.toggle('is-home', state.mode === 'home' && !state.asking); parts.forEach((p) => p.update(state)); }

// the map keeps a small copy of the number, for as long as the big one is out of sight
new IntersectionObserver(([e]) => tag.classList.toggle('is-shown', !e.isIntersecting), { rootMargin: '-20% 0px 0px' }).observe(answer.big);
function writeTag(n) { tag.hidden = !state.world; tagNumber.textContent = num(Math.max(1, n)); tagWords.textContent = t('app.answer.tag', { n: Math.max(1, n) }); }

// ------------------------------------------------------------------------------------------------------------ opening a place
const homeKey = (s) => `${s.lat},${s.lon}`;                   // stays on this device, only to notice that the home is another one
const rules = () => ({ ...state.options, unsureIs: 'auto', overrides: overridesFrom(state.corrections) });

function openDemo(id) {
  const d = demos.find((x) => x.id === id) || demos[0]; lastDemo = d.id;
  return open({ demo: d.id, name: d.name, note: d.note, mapDate: d.mapDate }, 'example', () => loadDemo(d.id), (osm) => osm.home, (osm) => osm.radius || 1500);
}
function openHome(spot) {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);     // back to an address without an example in it
  const radiusM = radiusFor(state.options.limitM);
  return open(spot, 'home', (signal) => loadArea({ lat: spot.lat, lon: spot.lon, radiusM, signal }), () => spot, () => radiusM);
}

async function open(spot, mode, load, homeOf, radiusOf) {
  const mine = ++turn; stop?.abort(); stop = new AbortController(); clearTimeout(later); panel.close({ quietly: true }); ask.clear();
  Object.assign(state, { spot, mode, asking: false, world: null, base: null, tried: null, selected: null, works: [], worksShown: [] }); places.fold(); explorer = null; tag.hidden = true;
  update(); wait.waiting(mode === 'example'); if (mode === 'home') window.scrollTo(0, 0);
  try {
    const osm = await load(stop.signal); if (mine !== turn) return;
    wait.drawing(); const next = createExplorer(osm, homeOf(osm)); await next.build(rules()); if (mine !== turn) return;
    explorer = next; reach = radiusOf(osm);
    const kept = mode === 'home' ? memory.get('deal') : null; state.deal = kept && kept.of === homeKey(spot) ? cleanDeal(kept) : emptyDeal();
    if (!explorer.world(rules()).ok) { explorer = null; wait.wrong('nowhere'); return; }
    if (mode === 'home') memory.set('home', cleanHome(spot));
    wait.done(); draw({ grow: true });
    if (mode === 'home') worksNear(spot, state.options.limitM + 100).then((works) => { if (mine !== turn || !works.length) return; state.works = works; showSites(); update(); });
  } catch (e) {
    if (mine !== turn || e.name === 'AbortError') return;
    if (!e.code) console.error(e);
    const code = !navigator.onLine ? 'offline' : WRONG.includes(e.code) ? e.code : 'other';
    wait.wrong(code, () => open(spot, mode, load, homeOf, radiusOf));
  }
}
function goBack() { turn++; stop?.abort(); openDemo(lastDemo).then(() => ask.focus()); }
async function forget() {
  memory.forgetHome(); state.corrections = []; await forgetEverything();                      // the fetched map would give the place away too
  openDemo(lastDemo); ask.tell(t('app.home.forgotten')); window.scrollTo(0, 0); }

// ----------------------------------------------------------------------------------------------------------- drawing the world
function draw({ grow = false, still = false } = {}) {
  const before = state.world, o = rules(), had = state.base?.crossings || [];
  state.base = explorer.world(o); state.world = state.tried ? explorer.world(o, state.tried) : state.base;
  if (state.tried) state.base.crossings = had;         // trying one out does not change which spots help
  state.looking = !state.tried; state.selected = null;
  if (!map) startMap();
  const { now } = answerOf(state.world), show = (n) => writeTag(n);
  if (grow) { map.fit('world', { animate: false }); const grown = Promise.resolve(map.setWorld(state.world, { osm: explorer.osm, animate: true })); answer.grow(state.world, state.tried ? before : null, state.tried ? MORE_MS : GROW_MS, show); finishSoon(grown); }
  else { map.setWorld(state.world, { osm: explorer.osm, animate: false }); answer.grow(state.world, null, 0, show); if (!still) finishSoon(null, 250); }
  if (state.tried) map.setSelection({ crossing: state.tried });
  showSites(); update(); if (!still) announce(pitchText(now));
}

function showSites() {
  if (!map || !state.world) return; state.worksShown = worksHere(state.works, state.world, state.corrections.filter((c) => c.kind === 'site'));
  map.setSites([...mySites(state.corrections, explorer.net), ...state.worksShown]);
}

function startMap() {
  map = createMap(mapBox, { onTapWay: (w, at) => (deal.isOpen ? deal.street(w) : kid.isOpen ? w.cls !== 'slow' && kid.road() : tapWay(w, at)), onTapSite: (s) => kid.isOpen || deal.isOpen || tapSite(s), onTapPlace: (p) => (deal.isOpen ? deal.place(p) : kid.isOpen ? kid.go(p) : tapPlace(p.id)), onTapCrossing: (c) => kid.isOpen || deal.isOpen || tapCrossing(c), onPick: (s) => kid.isOpen || deal.isOpen || tapGround(s), reducedMotion: calm() });
  if (!env.links) for (const a of mapBox.querySelectorAll('a')) a.removeAttribute('href');
  frameMap(); window.addEventListener('resize', frameMap);
}
// In the child view the buttons lie over the map, so the world moves up out of their way.
function frameMap() {
  map.resize(); const low = document.querySelector('.kid:not([hidden]) .kid-low');
  map.fit('world', { padding: { top: low ? 64 : 40, bottom: low?.offsetHeight ?? 20 }, animate: false });
}

// The best crossing and the things to check take a moment, so they come when the colour has settled.
function finishSoon(first, ms = 0) {
  clearTimeout(later); const { world, base, tried } = state, mine = turn;
  later = setTimeout(async () => {
    await first; if (mine !== turn || world !== state.world) return;
    await explorer.finish(tried ? { ...world } : base).then((w) => { world.checks = w.checks; if (tried) world.crossings = base.crossings; });
    if (mine !== turn || world !== state.world) return;
    state.looking = false; map.setWorld(world, { osm: explorer.osm, animate: false });
    if (tried) map.setSelection({ crossing: tried }); else if (state.selected) select(state.selected);
    update();
  }, ms);
}

async function changeRules(change, { still = false } = {}) {
  state.options = { ...state.options, ...change }; memory.set('options', state.options); if (!explorer) return;
  if ('limitM' in change && !still && radiusFor(state.options.limitM) > reach && state.mode === 'home') { openHome(state.spot); return; }     // the walk now ends beyond the map we have
  state.tried = null; await rebuild({ still });
}
async function rebuild(how) {
  const mine = turn; if (!explorer.isReadyFor(rules())) { stage.classList.add('is-working'); await explorer.build(rules());
    for (const c of state.base?.crossings || []) c.roads = [];       // the map may draw once more before it forgets these, and their numbers mean nothing in the new network
    stage.classList.remove('is-working'); }
  if (mine === turn) draw(how);
}
function tryOut(c) { state.tried = c; if (!c) { map.setSelection(null); map.fit('world', { animate: false }); } draw({ grow: !!c }); }

// ------------------------------------------------------------------------------------------------ tapping things, and corrections
function select(id) {
  const p = id && state.world.places.find((x) => x.id === id); state.selected = p ? id : null;
  map.setSelection(p ? { place: p, route: explorer.route(state.world, p, state.tried) } : state.tried ? { crossing: state.tried } : null); if (!p) map.fit('world'); update();
}
function tapPlace(id) {
  select(id); const p = state.world.places.find((x) => x.id === id); if (!p) return; tapped = null;
  if (p.status === 'far') { panel.show(p.name || t(`places.one.${p.kind}`), h('p', {}, t('places.status.far'))); return; }
  panel.show([placeMark(p.kind, p.status === 'inside'), ' ', p.name || t(`places.one.${p.kind}`)], [h('p', {}, howFar(p.metres)), walkText(p, explorer.route(state.world, p, state.tried), state, fixCrossingAt)]);
}
function tapWay(way, at = null) { tapped = { way, at: at && way.cls !== 'motorway' && way.cls !== 'rail' ? spotOn(way, ...at) : null }; showTapped(); }
function tapSite(s) {
  tapped = null; if (s.mine) { tapped = { site: s.item }; showTapped(); return; }
  panel.show(t('app.site.title'), [s.name && h('p', {}, h('strong', {}, s.name)), ...publicPanel(s, () => markSite(s.x, s.y, s.name))]);
}
async function markSite(x, y, name) {
  const { lat, lon } = explorer.net.proj.toLatLon(x, y), item = siteAt(lat, lon, name, new Date().toISOString().slice(0, 10));
  const list = addCorrection(state.corrections, item), mine = turn; if (!(await leavesAWayOut(list))) { if (mine === turn) panel.show(t('app.site.title'), h('p', {}, t('app.site.onlyWay'))); return; }
  if (mine === turn) { tapped = { site: list.at(-1) }; keep(list); }
}
function tapCrossing(c) {
  const best = state.base.crossings.find((b) => b === c || (Math.abs(b.x - c.x) < 1 && Math.abs(b.y - c.y) < 1));
  if (best && best !== state.tried) { tabs.show(crossing); tryOut(best); } else fixCrossingAt(c);
}
function fixCrossingAt(c) {
  const { net } = explorer; let i = roadPointAt(net, c.x, c.y); if (i < 0 || net.roads[i].id <= 0) i = crossingSpotNear(net, c.x, c.y); if (i < 0) return;
  const r = net.roads[i]; tapped = { spot: { id: r.id, control: r.control, name: [...r.names][0] || '' } }; showTapped();
}
function showTapped(again = false) {
  if (!tapped) return; const { way, spot, site, at } = tapped, acts = { onUndo: undo };
  if (site) { if (state.corrections.includes(site)) panel.show(t('app.site.title'), [site.name && h('p', {}, h('strong', {}, site.name)), ...minePanel(site, undo)], { again }); else panel.close({ quietly: true }); return; }
  if (spot) panel.show(t('app.fix.crossingOn', { road: roadName(spot.name) }), crossingPanel(spot, state.corrections, { ...acts, onSay: (says) => correct({ kind: 'crossing', name: spot.name, ids: [spot.id], says, was: spot.control }) }), { again });
  else panel.show(way.name || t('app.fix.noName'), [...roadPanel(way, state.corrections, { ...acts, onSay: (says) => correct({ kind: 'way', name: way.name, ids: piecesOf(explorer.net, way).map((w) => w.id), says, was: way.cls }, !way.speedKnown) }), at && siteButton(() => markSite(...at, way.name))], { again });
}
function correct(item, guessed) { return keep(addCorrection(state.corrections, item, { guessed })); }
function undo(item) { return keep(undoCorrection(state.corrections, item)); }
async function keep(list) {
  state.corrections = list; memory.set('corrections', list); state.tried = null; showTapped(true);
  await rebuild(); showTapped(true);
}
// A site right outside the only door would leave nothing to show, so it is not kept.
async function leavesAWayOut(list) {
  const o = { ...rules(), overrides: overridesFrom(list) }, trial = createExplorer(explorer.osm, explorer.home); await trial.build(o); return trial.world(o).ok;
}

// A tap on open ground: the walk can start there instead, as far as the loaded map goes.
function tapGround(spot) {
  tapped = null; panel.show(t('app.fix.spot'), [h('p', {}, t('app.fix.startHere')), h('p', {}, h('button', { class: 'sign', type: 'button', onclick: () => startAt(spot) }, t('app.fix.startHereYes')))]);
}
function startAt(spot) {
  const { osm, home: old } = explorer, [x, y] = explorer.net.proj.toXY(spot.lat, spot.lon), c = osm.centre ? explorer.net.proj.toXY(osm.centre.lat, osm.centre.lon) : explorer.net.proj.toXY(old.lat, old.lon);
  if (state.mode === 'home' && Math.hypot(x - c[0], y - c[1]) + state.options.limitM > reach) { openHome({ ...spot, label: t('app.fix.spot'), detail: '' }); return; }
  const before = state.spot, place = state.mode === 'home' ? { ...spot, label: t('app.fix.spot'), detail: '' } : before;
  open(place, state.mode, async () => osm, () => spot, () => reach);
}

// ---------------------------------------------------------------------------------------------------------------------- start
const night = matchMedia('(prefers-color-scheme: dark)'), theme = () => { map?.setTheme(document.documentElement.dataset.theme || 'auto'); freshColours(); update(); };
night.addEventListener('change', theme); new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
const named = () => demos.find((d) => '#' + d.id === location.hash);
window.addEventListener('hashchange', () => { const d = named(); if (d) { openDemo(d.id); window.scrollTo(0, 0); } });

const known = !env.preview && !named() && cleanHome(memory.get('home'));
if (known) openHome(known); else openDemo((named() || demos[0]).id);
countVisit();
