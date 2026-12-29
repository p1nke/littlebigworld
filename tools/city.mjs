#!/usr/bin/env node
// The app's question, asked for a whole city: which kindergartens, primary schools and playgrounds are islands, how many homes cannot
// walk to one without crossing a fast road, and where one new crossing, or one road slowed to 30, would help the most homes.
//
//   node tools/city.mjs map.json homes.json --about city/leipzig.about.json --out city/leipzig.json
//
// map.json comes from tools/extract.py and homes.json from tools/homes.py. `--help` lists the rest.
//
// How it stays fast: it walks outward from the places, not from every home. Streets work the same in both directions, so the answer is
// the same (tests/city checks that). All walking is done by the engine; this file only chooses where to start and counts what it finds.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildNetwork, doorstep, barriersOf } from '../src/engine/network.js';
import { reach } from '../src/engine/reach.js';
import { spanOf, spread } from '../src/engine/span.js';
import { findPlaces, gateList } from '../src/engine/places.js';
import { DEFAULTS, mayCross } from '../src/engine/rules.js';
import { segmentsCross } from '../src/engine/geo.js';
import { pointGrid } from '../src/engine/grid.js';

export const KINDS = ['kindergarten', 'primary', 'playground'];
export const MODES = { never: 'none', lights: 'signals', zebra: 'marked', open: 'anywhere' };   // open = if every road could be crossed
const ISLAND = { share: 0.5, homes: 50 };       // an island: fewer than half of at least 50 homes nearby can walk there

// ---------------------------------------------------------------- the city: network, places, homes

// What a place is. The engine reads the level of a school from its tags and name; `about` settles what the map leaves open in this city.
export function readKind(place, about = {}) {
  const s = about.schools || {}, said = s.ids?.[place.id]?.[0]; if (about.drop?.[place.id]) return null;
  if (place.kind !== 'school') return place.kind;
  const level = said || (place.level === 'unknown' && ((place.name && s.unclearNames) || 'unclear')) || 'older';
  return level === 'older' ? null : level;
}

// `farSideGates` repeats a mistake of the engine's first version on purpose, to show what it hid: both sides of a fast road counted as
// the gate, so a kindergarten beside a main road looked easy to reach from across it.
const bothSides = (net, gates) => [...new Set(gates.flatMap((p) => (net.roadAt[p] < 0 ? [p] : corners(net, net.roadAt[p]))))];
const corners = (net, r) => net.roads[r].arms.map((_, k) => net.first[r] + k);

export function readPlaces(osm, net, about = {}, { farSideGates = false, unclearCounts = false } = {}) {
  const found = [];
  for (const p of findPlaces(osm, net)) {
    let kind = readKind(p, about); if (kind === 'unclear' && unclearCounts) kind = 'primary';
    if (kind === 'unclear' || KINDS.includes(kind)) found.push({ id: p.id, name: p.name, x: p.x, y: p.y, lat: p.lat, lon: p.lon, kind, gates: farSideGates ? bothSides(net, gateList(net, p)) : gateList(net, p) });
  }
  return found;
}

// homes: { box, lat, lon, doors } as tools/homes.py writes it. unit: count buildings, or the front doors in them.
export function prepare(osm, homes, options = {}) {
  const { about = {}, unit = 'building', today = 'lights', farSideGates, unclearCounts, ...rest } = options, opts = { ...DEFAULTS, ...rest };
  const net = buildNetwork(osm, osm.centre, opts), L = opts.limitM, doors = [], doorAt = new Int32Array(net.n).fill(-1), doorOf = new Int32Array(homes.lat.length).fill(-1);
  const box = homes.box || [-90, -180, 90, 180], [x0, y0] = net.proj.toXY(box[0], box[1]), [x1, y1] = net.proj.toXY(box[2], box[3]);
  const nearEdge = (x, y) => x - x0 < L || x1 - x < L || y - y0 < L || y1 - y < L;       // the map ends here, so what lies beyond is unknown
  const weight = (i) => (unit === 'door' ? homes.doors[i] : 1), left = { edge: 0, noStreet: 0, mapGap: 0 }; let judged = 0;
  for (let i = 0; i < homes.lat.length; i++) {
    const [x, y] = net.proj.toXY(homes.lat[i] / 1e5, homes.lon[i] / 1e5), n = weight(i);
    if (nearEdge(x, y)) { left.edge += n; continue; }
    const d = doorstep(net, x, y);
    if (!d) { left.noStreet += n; continue; }
    if (d.scrap) { left.mapGap += n; continue; }
    if (doorAt[d.point] < 0) { doorAt[d.point] = doors.length; doors.push({ point: d.point, n: 0, homes: [] }); }
    const door = doors[doorAt[d.point]]; door.n += n; door.homes.push(i); doorOf[i] = doorAt[d.point]; judged += n;
  }
  const all = readPlaces(osm, net, about, { farSideGates, unclearCounts }); for (const p of all) p.edge = nearEdge(p.x, p.y);
  return { osm, homes, options, opts, net, about, unit, today, limitM: L, box, doors, doorAt, doorOf, left, judged,
    places: all.filter((p) => p.kind !== 'unclear'), unclear: all.filter((p) => p.kind === 'unclear') };
}

// ---------------------------------------------------------------- walking outward from the places

const walk = (city, starts, mode) => reach(city.net, starts, { limitM: city.limitM, cross: MODES[mode] });
const gatesOfKind = (city, kind) => [...new Set(city.places.filter((p) => p.kind === kind).flatMap((p) => p.gates))];
const homesIn = (city, dist) => { let n = 0; for (const d of city.doors) if (dist[d.point] < Infinity) n += d.n; return n; };

// Which kinds each door can walk to: door.near / never / lights / zebra are lists of true and false, one per kind.
export function survey(city) {
  const kinds = {};
  for (const d of city.doors) { d.near = []; for (const m of ['never', 'lights', 'zebra']) d[m] = []; }
  KINDS.forEach((kind, k) => {
    const gates = gatesOfKind(city, kind), out = (kinds[kind] = { places: city.places.filter((p) => p.kind === kind).length });
    for (const mode in MODES) { const { dist } = walk(city, gates, mode), key = mode === 'open' ? 'near' : mode; for (const d of city.doors) d[key][k] = dist[d.point] < Infinity; out[key] = homesIn(city, dist); }
  });
  const cut = (mode) => city.doors.reduce((s, d) => s + (d.near.some((near, k) => near && !d[mode][k]) ? d.n : 0), 0);
  return { kinds, cutFromAny: { never: cut('never'), lights: cut('lights'), zebra: cut('zebra') }, nearAny: city.doors.reduce((s, d) => s + (d.near.some(Boolean) ? d.n : 0), 0) };
}

// For every place: homes within the limit if roads were no obstacle, and those that really can walk there.
// On the way: how often is the nearest one itself out of reach?
export function countPlaces(city) {
  const nearestCut = {};
  KINDS.forEach((kind) => {
    const mine = city.places.filter((p) => p.kind === kind), best = new Float32Array(city.doors.length).fill(Infinity), which = new Array(city.doors.length).fill(null);
    for (const p of mine) { const w = walk(city, p.gates, 'open'); p.open = 0; for (const q of w.order) { const i = city.doorAt[q]; if (i < 0) continue; p.open += city.doors[i].n; if (w.dist[q] < best[i]) { best[i] = w.dist[q]; which[i] = p; } } }
    const total = city.doors.reduce((s, d, i) => s + (which[i] ? d.n : 0), 0); nearestCut[kind] = {};
    for (const mode of ['never', 'lights', 'zebra']) {
      let ok = 0;
      for (const p of mine) { const w = walk(city, p.gates, mode); p[mode] = 0; for (const q of w.order) { const i = city.doorAt[q]; if (i < 0) continue; p[mode] += city.doors[i].n; if (which[i] === p) ok += city.doors[i].n; } }
      nearestCut[kind][mode] = total - ok;
    }
  });
  for (const p of city.places) p.island = !p.edge && p.open >= ISLAND.homes && p[city.today] < p.open * ISLAND.share;
  return nearestCut;
}

// Cut off does not always mean no way at all. For the homes that are cut off today: how long is the way round, up to 3 km?
export function wayRound(city) {
  return Object.fromEntries(KINDS.map((kind, k) => {
    const { dist } = reach(city.net, gatesOfKind(city, kind), { limitM: 3000, cross: MODES[city.today] }), list = []; let homes = 0;
    for (const d of city.doors) if (d.near[k] && !d[city.today][k]) { homes += d.n; list.push([dist[d.point], d.n]); }
    list.sort((a, b) => a[0] - b[0]); let sum = 0; const middle = list.find(([, n]) => (sum += n) >= homes / 2), count = (test) => list.reduce((s, [m, n]) => s + (test(m) ? n : 0), 0);
    return [kind, { homes, middle: middle && middle[0] < Infinity ? Math.round(middle[0]) : null, within1200: count((m) => m <= 1200), none: count((m) => m === Infinity) }];
  }));
}

// ---------------------------------------------------------------- where could a new crossing go?

// A crossing on a wide road opens both halves of it (the engine's spanOf). Like the engine, it is only tried where a street or path arrives.
const arrives = (net, r) => corners(net, r).some((c) => { for (let e = net.head[c]; e < net.head[c + 1]; e++) if (net.roadAt[net.to[e]] < 0) return true; return false; });
const shut = (city, r) => city.net.roads[r].arms.length > 1 && !mayCross(MODES[city.today], city.net.roads[r].control);
// Where the map draws lights a few steps away on the same road, a new crossing would be no news: the drawing just does not quite join up there.
const BESIDE = 30;
function besideLights(city, r) {
  const { net } = city, R = net.roads; city.lit ||= (() => { const l = R.filter((o) => o.control === 'signals'); return { l, grid: pointGrid(l.map((o) => o.x), l.map((o) => o.y), 40) }; })();
  return spanOf(net, r).roads.some((o) => city.lit.grid.near(R[o].x, R[o].y, BESIDE).some(([, i]) => [...city.lit.l[i].names].some((n) => R[o].names.has(n))));
}
const spots = (city) => (city.spots ||= city.net.roads.map((_, r) => r).filter((r) => { const { roads } = spanOf(city.net, r); return roads.some((o) => shut(city, o)) && roads.some((o) => arrives(city.net, o)); }));
export const candidates = (city) => (city.candidates ||= spots(city).filter((r) => !besideLights(city, r)));

// Which doors could walk to one of these places if the spans were open? Lets the engine walk on from what is already reached, then puts everything back.
function wouldGain(city, dist, spans, lacks, keep = false) {
  const old = [], won = [];
  spread(city.net, dist, spans, { limitM: city.limitM, cross: MODES[city.today] }, (p, d) => { old.push([p, d]); if (d === Infinity) { const i = city.doorAt[p]; if (i >= 0 && lacks(i)) won.push(i); } });
  if (!keep) for (let i = old.length - 1; i >= 0; i--) dist[old[i][0]] = old[i][1];
  return won;
}

// Tries every spot on every fast road: how many homes would get their first kindergarten, primary school or playground within the limit?
// After each pick the spots around it are tried again, so the next one counts only what is still missing.
export function crossingSearch(city) {
  const { net, doors, today } = city, R = net.roads, cands = candidates(city), gain = new Map(), built = [];
  const dist = KINDS.map((k) => walk(city, gatesOfKind(city, k), today).dist), missing = doors.map((d) => KINDS.map((_, k) => d.near[k] && !d[today][k]));
  const wins = (spans, keep = false) => { const by = new Map(); dist.forEach((d, k) => { for (const i of wouldGain(city, d, spans, (j) => missing[j][k], keep)) { if (!by.has(i)) by.set(i, []); by.get(i).push(k); } }); return [...by].map(([door, kinds]) => ({ door, kinds })); };
  const homes = (won) => won.reduce((s, g) => s + doors[g.door].n, 0), look = (r) => gain.set(r, homes(wins([...built, spanOf(net, r)])));
  for (const r of cands) look(r);
  return {
    missing, wins, homes, gain,
    best() { let b = -1; for (const [r, n] of gain) if (n > (b < 0 ? 0 : gain.get(b))) b = r; return b; },
    build(r) {
      built.push(spanOf(net, r)); const won = wins(built, true);
      for (const g of won) for (const k of g.kinds) missing[g.door][k] = false;
      const far = 2 * city.limitM + 50; for (const o of cands) if (Math.hypot(R[o].x - R[r].x, R[o].y - R[r].y) < far) look(o);
      return won;
    },
    built,
  };
}

// The best new crossings, picked one after another.
export function newCrossings(city, { top = 10, details = top } = {}) {
  const search = crossingSearch(city), picks = [], count = (won, k) => won.reduce((s, g) => s + (g.kinds.includes(k) ? city.doors[g.door].n : 0), 0);
  // homes that may count as cut off only because lights a few steps away do not join up on the map
  const doubtful = city.today === 'never' ? 0 : search.homes(search.wins(spots(city).filter((r) => besideLights(city, r)).map((r) => spanOf(city.net, r))));
  const lacking = () => Object.fromEntries(KINDS.map((kind, k) => [kind, search.missing.reduce((s, m, i) => s + (m[k] ? city.doors[i].n : 0), 0)])), start = lacking();
  while (picks.length < top) {
    const r = search.best(); if (r < 0) break;
    const promised = search.gain.get(r), won = search.build(r), spots = spanOf(city.net, r).roads;
    const pick = { rank: picks.length + 1, promised, homes: search.homes(won), kinds: Object.fromEntries(KINDS.map((k, i) => [k, count(won, i)])), ...spotOf(city, spots) };
    if (picks.length < details) { pick.opens = opened(city, spots, won, search.built); pick.won = won; pick.buildings = won.reduce((s, g) => s + city.doors[g.door].homes.length, 0); }
    picks.push(pick);
  }
  return { start, left: lacking(), picks, doubtful };
}

const middle = (net, spots) => [spots.reduce((s, r) => s + net.roads[r].x, 0) / spots.length, spots.reduce((s, r) => s + net.roads[r].y, 0) / spots.length];
function spotOf(city, spots) {
  const [x, y] = middle(city.net, spots), at = city.net.proj.toLatLon(x, y), roads = spots.map((r) => city.net.roads[r]), road = [...new Set(roads.flatMap((r) => [...r.names]))];
  return { road, by: streetBy(city, x, y, road), speed: Math.max(...roads.map((r) => r.speed)), lat: +at.lat.toFixed(5), lon: +at.lon.toFixed(5), x, y, spots, nodes: spots.map((r) => city.net.roads[r].id) };
}

// Which places do the new arrivals reach?
function opened(city, at, won, built) {
  const [x, y] = middle(city.net, at), out = [];
  for (const p of city.places) {
    const k = KINDS.indexOf(p.kind), mine = won.filter((g) => g.kinds.includes(k));
    if (!mine.length || Math.hypot(p.x - x, p.y - y) > city.limitM + 200) continue;
    const { dist } = walk(city, p.gates, city.today); wouldGain(city, dist, built, () => false, true);
    const homes = mine.reduce((s, g) => s + (dist[city.doors[g.door].point] < Infinity ? city.doors[g.door].n : 0), 0);
    if (homes) out.push({ ...label(city, p), homes });
  }
  return out.sort((a, b) => b.homes - a.homes);
}

// For one place: the crossing that would let the most homes walk to it that cannot today.
export function crossingFor(city, place) {
  const { dist } = walk(city, place.gates, city.today); let best = null;
  for (const r of candidates(city)) {
    if (!corners(city.net, r).some((c) => dist[c] < Infinity)) continue;
    const homes = wouldGain(city, dist, [spanOf(city.net, r)], () => true).reduce((s, i) => s + city.doors[i].n, 0);
    if (homes > (best ? best.homes : 0)) best = { homes, r };
  }
  return best && { homes: best.homes, ...spotOf(city, spanOf(city.net, best.r).roads) };
}

// ---------------------------------------------------------------- or slow one road down instead

// One road = fast stretches with the same name that hang together (small gaps, such as a roundabout, do not count).
export function namedRoads(net) {
  const R = net.roads, boss = R.map((_, i) => i), find = (i) => { while (boss[i] !== i) i = boss[i] = boss[boss[i]]; return i; }, by = new Map(), out = new Map();
  R.forEach((r, i) => r.arms.forEach((a) => { const n = net.ways[a.way].name; if (n) { if (!by.has(n)) by.set(n, new Set()); by.get(n).add(i).add(a.to); } }));
  for (const [name, set] of by) {
    const ids = [...set]; for (const i of ids) boss[i] = i;
    const grid = pointGrid(ids.map((i) => R[i].x), ids.map((i) => R[i].y), 60);
    ids.forEach((i) => { for (const [, k] of grid.near(R[i].x, R[i].y, 60)) boss[find(i)] = find(ids[k]); });
    for (const i of ids) { const key = name + '#' + find(i); if (!out.has(key)) out.set(key, { name, points: new Set(), ways: new Set(), metres: 0, speed: 0 }); out.get(key).points.add(i); }
    for (const g of [...out.values()].filter((o) => o.name === name)) for (const i of g.points) for (const a of R[i].arms) { const w = net.ways[a.way]; if (w.name !== name) continue; g.ways.add(w.id); g.speed = Math.max(g.speed, w.speed); if (i < a.to) g.metres += Math.hypot(R[i].x - R[a.to].x, R[i].y - R[a.to].y); }
  }
  return [...out.values()];
}

// The part of the map around a box, whole ways only, so that one road can be changed and measured without rebuilding the city.
export function cutOut(osm, proj, [x0, y0, x1, y1]) {
  const at = new Map(), keep = new Set(), ways = new Set(), out = [];
  for (const e of osm.elements) if (e.type === 'node') { const [x, y] = proj.toXY(e.lat, e.lon); if (x >= x0 && x <= x1 && y >= y0 && y <= y1) { keep.add(e.id); at.set(e.id, 1); } }
  const rels = osm.elements.filter((e) => e.type === 'relation' && e.members), byId = new Map(osm.elements.filter((e) => e.type === 'way' && e.nodes).map((w) => [w.id, w]));
  const takeWay = (w) => { ways.add(w.id); for (const id of w.nodes) keep.add(id); };
  for (const w of byId.values()) if (w.nodes.some((id) => at.has(id))) takeWay(w);
  const relKeep = rels.filter((r) => r.members.some((m) => ways.has(m.ref))); for (const r of relKeep) for (const m of r.members) if (byId.has(m.ref)) takeWay(byId.get(m.ref));
  for (const e of osm.elements) if (e.type === 'node' ? keep.has(e.id) : e.type === 'way' && ways.has(e.id)) out.push(e);
  return { ...osm, elements: [...out, ...relKeep] };
}

// What happens if this road is slowed to 30? The network around it is built again with the road as a slow street, and every home is counted anew.
export function slowDown(city, road) {
  const { net, homes, limitM: L } = city, xs = [...road.points].map((i) => net.roads[i].x), ys = [...road.points].map((i) => net.roads[i].y), min = (a) => a.reduce((p, q) => Math.min(p, q)), max = (a) => a.reduce((p, q) => Math.max(p, q));
  const grow = (m) => [min(xs) - m, min(ys) - m, max(xs) + m, max(ys) + m], [x0, y0, x1, y1] = grow(L + 50), some = { ...homes, lat: [], lon: [], doors: [] }, which = [];
  for (let i = 0; i < homes.lat.length; i++) { const [x, y] = net.proj.toXY(homes.lat[i] / 1e5, homes.lon[i] / 1e5); if (x < x0 || x > x1 || y < y0 || y > y1) continue; which.push(i); some.lat.push(homes.lat[i]); some.lon.push(homes.lon[i]); some.doors.push(homes.doors?.[i] ?? 0); }
  const osm = cutOut(city.osm, net.proj, grow(2 * L + 200)), slow = Object.fromEntries([...road.ways].map((id) => [id, 'slow']));
  const run = (overrides) => { const c = prepare(osm, some, { ...city.options, overrides }); survey(c); return c; }, before = run(city.opts.overrides), after = run({ ...city.opts.overrides, ways: { ...city.opts.overrides?.ways, ...slow } });
  const kinds = Object.fromEntries(KINDS.map((k) => [k, 0])), solved = [], day = city.today; let gained = 0, lost = 0;
  which.forEach((i, s) => {
    const n = city.unit === 'door' ? homes.doors[i] : 1, a = before.doors[before.doorOf[s]], b = after.doors[after.doorOf[s]]; if (!a || !b) return;
    const got = KINDS.filter((_, k) => a.near[k] && !a[day][k] && b[day][k]); for (const k of got) kinds[k] += n;
    if (got.length) { gained += n; solved.push(i); } if (KINDS.some((_, k) => a[day][k] && !b[day][k])) lost += n;
  });
  return { homes: gained, lost, kinds, solved };
}

// Roads worth trying: open every point that belongs to this road alone and count. That is quick and close, so only the most promising
// roads are built again as slow streets, and that second number is the one reported.
export function slowestFirst(city, { top = 5, tries = 12 } = {}) {
  const { net } = city, search = crossingSearch(city), roads = namedRoads(net);
  for (const g of roads) { const mine = [...g.points].filter((r) => net.roads[r].arms.every((a) => net.ways[a.way].name === g.name)); g.score = search.homes(search.wins(mine.map((r) => spanOf(net, r)).filter((s) => s.roads.every((r) => g.points.has(r))))); }
  roads.sort((a, b) => b.score - a.score);
  const tried = roads.slice(0, tries).filter((g) => g.score > 0).map((g) => ({ ...g, ...slowDown(city, g) }));
  return tried.sort((a, b) => b.homes - a.homes).slice(0, top);
}

// ---------------------------------------------------------------- words and drawings for people

const label = (city, p) => ({ id: p.id, kind: p.kind, name: p.name, by: p.name ? '' : streetBy(city, p.x, p.y) });

// A named street close to this spot, so that a place without a name can still be found.
function streetBy(city, x, y, not = []) {
  if (!city.streets) {
    const xs = [], ys = [], names = [];
    for (const w of city.net.ways) if (w.name && !w.path && w.cls !== 'rail') for (const [a, b] of w.line) { xs.push(a); ys.push(b); names.push(w.name); }
    city.streets = { grid: pointGrid(xs, ys, 100), names };
  }
  for (const r of [100, 300]) for (const [, i] of city.streets.grid.near(x, y, r)) if (!not.includes(city.streets.names[i])) return city.streets.names[i];
  return '';
}

// What already helps people across this road nearby, according to the map. A new crossing next to an old one would be a silly thing to ask for.
export function helpNearby(city, pick, within = 400) {
  if (!city.help) city.help = findHelp(city);
  const out = new Map();
  for (const h of city.help) { const d = Math.hypot(h.x - pick.x, h.y - pick.y); if (d <= within && h.road.some((n) => pick.road.includes(n)) && !(out.get(h.what) <= d)) out.set(h.what, Math.round(d)); }
  return [...out].map(([what, metres]) => ({ what, metres })).sort((a, b) => a.metres - b.metres);
}
function findHelp(city) {
  const { net, osm } = city, out = [], at = new Map(net.roads.map((r) => [r.id, r])), paths = new Map(net.ways.filter((w) => w.cls === 'slow').map((w) => [w.id, w]));
  for (const e of osm.elements) {
    const t = e.tags; if (!t) continue;
    if (e.type === 'node' && at.has(e.id)) {
      const r = at.get(e.id), what = r.control === 'signals' ? 'lights' : r.control === 'marked' ? 'zebra' : t.crossing === 'island' || t['crossing:island'] === 'yes' ? 'island' : t.highway === 'crossing' || t.crossing ? 'crossing' : null;
      if (what) out.push({ what, x: r.x, y: r.y, road: [...r.names] });
    } else if (e.type === 'way' && paths.has(e.id) && ((t.bridge && t.bridge !== 'no') || (t.tunnel && t.tunnel !== 'no'))) {
      const line = paths.get(e.id).line;
      for (let i = 1; i < line.length; i++) for (const s of barriersOf(net).along(...line[i - 1], ...line[i])) if (s[4] >= 0 && segmentsCross(...line[i - 1], ...line[i], s[0], s[1], s[2], s[3])) out.push({ what: t.bridge && t.bridge !== 'no' ? 'bridge' : 'underpass', x: (line[i - 1][0] + line[i][0]) / 2, y: (line[i - 1][1] + line[i][1]) / 2, road: [...net.roads[s[4]].names] });
    }
  }
  // a road on a bridge has streets passing under it
  for (const e of osm.elements) if (e.type === 'way' && e.tags?.highway && e.tags.bridge && e.tags.bridge !== 'no') for (let i = 1; i < e.nodes.length; i++) { const a = at.get(e.nodes[i - 1]), b = at.get(e.nodes[i]); if (a && b) out.push({ what: 'road bridge', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, road: [...a.names] }); }
  return out;
}

// Fewer points for the same line: drops every point closer than `tol` metres to the line around it.
export function simplify(line, tol = 4) {
  if (line.length < 3) return line;
  const [ax, ay] = line[0], [bx, by] = line[line.length - 1], len = Math.hypot(bx - ax, by - ay); let far = 0, at = 0;
  for (let i = 1; i < line.length - 1; i++) { const [x, y] = line[i], d = len ? Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / len : Math.hypot(x - ax, y - ay); if (d > far) { far = d; at = i; } }
  return far <= tol ? [line[0], line[line.length - 1]] : [...simplify(line.slice(0, at + 1), tol).slice(0, -1), ...simplify(line.slice(at), tol)];
}

// A small map around a crossing: whole metres from the crossing, x to the right, y up.
export function drawing(city, pick) {
  const { net, homes } = city, dots = [], q = (v) => Math.round(v), places = (pick.opens || []).slice(0, 6).map((o) => ({ ...o, p: city.places.find((p) => p.id === o.id) }));
  for (const g of pick.won || []) for (const i of city.doors[g.door].homes) { const [x, y] = net.proj.toXY(homes.lat[i] / 1e5, homes.lon[i] / 1e5); dots.push([x - pick.x, y - pick.y]); }
  const far = dots.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))).sort((a, b) => a - b), want = Math.max(far[Math.floor(far.length * 0.95)] || 0, ...places.slice(0, 3).map(({ p }) => Math.max(Math.abs(p.x - pick.x), Math.abs(p.y - pick.y))));
  const half = Math.min(850, Math.max(300, Math.ceil((want + 50) / 50) * 50)), inside = ([x, y]) => Math.abs(x) <= half && Math.abs(y) <= half, out = { half, street: [], path: [], fast: [], wall: [] };
  for (const w of net.ways) {
    const line = w.line.map(([x, y]) => [x - pick.x, y - pick.y]); if (!line.some(inside)) continue;
    let run = []; const flush = () => { if (run.length > 1) out[w.cls === 'slow' ? (w.path ? 'path' : 'street') : w.cls === 'fast' ? 'fast' : 'wall'].push(simplify(run).flatMap(([x, y]) => [q(x), q(y)])); run = []; };
    line.forEach((p, i) => { if (inside(p) || (line[i - 1] && inside(line[i - 1])) || (line[i + 1] && inside(line[i + 1]))) run.push(p); else flush(); }); flush();
  }
  out.homes = dots.filter(inside).flatMap(([x, y]) => [q(x / 4) * 4, q(y / 4) * 4]);
  out.places = places.filter(({ p }) => inside([p.x - pick.x, p.y - pick.y])).map(({ p, kind, name, homes: n }) => ({ kind, name, x: q(p.x - pick.x), y: q(p.y - pick.y), homes: n }));
  return out;
}

// ---------------------------------------------------------------- everything together

const engineMark = () => { const dir = new URL('../src/engine/', import.meta.url), h = createHash('sha1'); for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.js')).sort()) h.update(fs.readFileSync(new URL(f, dir))); return h.digest('hex').slice(0, 10); };

export function analyse(osm, homes, options = {}) {
  const { top = 10, curve = 40, roads = 5, tries = 12, drawings = true, log = () => {}, ...rest } = options, city = prepare(osm, homes, rest);
  log('network and doorsteps'); const total = survey(city), nearestCut = countPlaces(city); log('places counted');
  const best = newCrossings(city, { top: Math.max(top, curve), details: top }); log('new crossings');
  const slow = roads ? slowestFirst(city, { top: roads, tries }) : []; log('slower roads');
  const islands = city.places.filter((p) => p.island); for (const p of islands) p.fix = crossingFor(city, p); log('islands');
  const ll = (p) => ({ lat: +p.lat.toFixed(5), lon: +p.lon.toFixed(5) }), slim = ({ x, y, spots, won, promised, ...o }) => o;
  return {
    name: city.about.name || osm.name || homes.name, mapDate: city.about.mapDate || homes.mapDate, area: city.about.area || '', attribution: '© OpenStreetMap contributors, ODbL', engine: engineMark(),
    rules: { limitM: city.limitM, fastFrom: city.opts.fastFrom, today: city.today, island: ISLAND, unit: city.unit, farSideGates: !!rest.farSideGates, unclearCounts: !!rest.unclearCounts },
    homes: { inFile: homes.lat.length, counted: city.judged, leftOut: city.left, how: homes.how },
    kinds: Object.fromEntries(KINDS.map((k) => [k, { ...total.kinds[k], nearestCut: nearestCut[k] }])), wayRound: wayRound(city), nearAny: total.nearAny, cutFromAny: total.cutFromAny,
    schoolsUnclear: city.unclear.length, schoolRule: city.about.schools?.why || '',
    places: city.places.map((p) => ({ ...label(city, p), ...ll(p), open: p.open, never: p.never, lights: p.lights, zebra: p.zebra, ...(p.edge ? { edge: true } : {}) })),
    islands: islands.sort((a, b) => b.open - b[city.today] - (a.open - a[city.today])).map((p) => ({ ...label(city, p), ...ll(p), open: p.open, never: p.never, lights: p.lights, zebra: p.zebra, fix: p.fix && { ...slim(p.fix), help: helpNearby(city, p.fix) } })),
    missing: { start: best.start, left: best.left, doubtful: best.doubtful },
    crossings: best.picks.slice(0, top).map((p) => ({ ...slim(p), help: helpNearby(city, p), ...(drawings ? { map: drawing(city, p) } : {}) })),
    curve: best.picks.map((p) => [p.homes, ...KINDS.map((k) => p.kinds[k])]),
    slow: slow.map((g) => ({ road: g.name, speed: g.speed, km: +(g.metres / 1000).toFixed(1), homes: g.homes, lost: g.lost, kinds: g.kinds })),
  };
}

const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 + '%' : '-');
export function inWords(r) {
  const h = r.homes, unit = r.rules.unit === 'door' ? 'front doors' : 'buildings', say = (o) => o.name || `(no name) near ${o.by || '?'}`, out = [];
  out.push(`${r.name}, map of ${r.mapDate}. ${h.counted} homes counted (${unit}); left out: ${h.leftOut.edge} at the edge of the map, ${h.leftOut.noStreet} with no street near, ${h.leftOut.mapGap} where the map has a gap.`);
  for (const k of KINDS) { const o = r.kinds[k]; out.push(`${k}: ${o.places} places. Homes with one within ${r.rules.limitM} m if roads were no obstacle ${o.near} (${pct(o.near, h.counted)}). Can walk there: never crossing ${o.never} (${pct(o.never, h.counted)}), at lights ${o.lights} (${pct(o.lights, h.counted)}), at lights and zebras ${o.zebra} (${pct(o.zebra, h.counted)}). Cut off: ${pct(o.near - o.never, o.near)} never, ${pct(o.near - o.lights, o.near)} with lights. Nearest one out of reach: ${pct(o.nearestCut.never, o.near)} never, ${pct(o.nearestCut.lights, o.near)} with lights.`); }
  out.push(`Cut off from at least one of the three: ${r.cutFromAny.never} (${pct(r.cutFromAny.never, h.counted)}) never crossing, ${r.cutFromAny.lights} (${pct(r.cutFromAny.lights, h.counted)}) with lights.`);
  for (const k of KINDS) { const o = r.wayRound[k]; out.push(`Way round today for homes cut off from a ${k}: middle ${o.middle} m; ${pct(o.within1200, o.homes)} within 1200 m; ${pct(o.none, o.homes)} none within 3 km.`); }
  out.push(`Of these, ${r.missing.doubtful} may count as cut off only because lights within ${BESIDE} m do not join up with their street on the map.`);
  out.push(`Islands: ${r.islands.length}`); for (const p of r.islands.filter((q) => q.kind !== 'playground').slice(0, 15)) out.push(`  ${p.kind} ${say(p)}: ${p.lights} of ${p.open} homes can walk there with lights, ${p.never} without${p.fix ? `; a crossing on ${p.fix.road.join('/') || '(no name)'} by ${p.fix.by} would add ${p.fix.homes}` : ''}`);
  out.push('Best new crossings:'); for (const c of r.crossings) out.push(`  ${c.rank}. ${c.road.join('/') || '(no name)'} by ${c.by} ${c.lat},${c.lon}: ${c.homes} homes (${KINDS.map((k) => k + ' ' + c.kinds[k]).join(', ')}) → ${c.opens.slice(0, 3).map((o) => `${o.kind} ${say(o)} ${o.homes}`).join('; ')} | on the map nearby: ${c.help.map((x) => `${x.what} ${x.metres} m`).join(', ') || 'nothing'}`);
  if (r.slow.length) { out.push('One road slowed to 30:'); for (const s of r.slow) out.push(`  ${s.road} (${s.km} km, ${s.speed}): ${s.homes} homes (${KINDS.map((k) => k + ' ' + s.kinds[k]).join(', ')})${s.lost ? `, ${s.lost} lose one` : ''}`); }
  return out.join('\n');
}

const HELP = `node tools/city.mjs map.json homes.json [options]
  --about file.json   name, date and how to read the names of schools (see city/*.about.json)
  --out file.json     write the result; without it only the summary is printed
  --count door        count front doors instead of buildings (needs house numbers in the homes file)
  --top 10            crossings with all details        --curve 40   how many to pick in all
  --roads 5           roads to slow down (0 = skip)     --tries 12   how many to rebuild for that
  --limit 800         longest walk in metres            --fast-from 40  km/h
  --today lights      never | lights | zebra: where a child may cross today
  --unclear-counts    count schools whose level is unclear as primary schools
  --far-side-gates    repeat an early mistake on purpose: both sides of a road count as the gate
  --no-drawings       leave out the small maps`;

function main(args) {
  const flags = {}, files = []; for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) { const k = args[i].slice(2); flags[k] = args[i + 1] && !args[i + 1].startsWith('--') && !['unclear-counts', 'far-side-gates', 'no-drawings', 'help'].includes(k) ? args[++i] : true; } else files.push(args[i]);
  if (flags.help || files.length < 2) { console.log(HELP); return; }
  const t0 = performance.now(), read = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), osm = read(files[0]), homes = read(files[1]), num = (k, d) => (flags[k] === undefined ? d : +flags[k]);
  const r = analyse(osm, homes, { about: flags.about ? read(flags.about) : {}, unit: flags.count === 'door' ? 'door' : 'building', today: flags.today || 'lights', limitM: num('limit', DEFAULTS.limitM), fastFrom: num('fast-from', DEFAULTS.fastFrom), top: num('top', 10), curve: num('curve', 40), roads: num('roads', 5), tries: num('tries', 12),
    unclearCounts: !!flags['unclear-counts'], farSideGates: !!flags['far-side-gates'], drawings: !flags['no-drawings'], log: (what) => console.error(`${((performance.now() - t0) / 1000).toFixed(1)} s  ${what}`) });
  if (flags.out) fs.writeFileSync(flags.out, JSON.stringify(r));
  console.log(inWords(r));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
