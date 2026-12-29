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
import { findPlaces, gatesOf } from '../src/engine/places.js';
import { DEFAULTS, mayCross } from '../src/engine/rules.js';
import { angleOf, segmentsCross, pointInRing } from '../src/engine/geo.js';
import { pointGrid } from '../src/engine/grid.js';

export const KINDS = ['kindergarten', 'primary', 'playground'];
export const MODES = { never: 'none', lights: 'signals', zebra: 'marked', open: 'anywhere' };   // open = if every road could be crossed
const ISLAND = { share: 0.5, homes: 50 };       // an island: fewer than half of at least 50 homes nearby can walk there
const N = KINDS.length;

// ---------------------------------------------------------------- the city: network, places, homes

// What a place is, once the names of schools have been read the way this city needs it. The map often leaves out the level of a school.
export function readKind(place, tags = {}, about = {}) {
  const s = about.schools || {}, says = (key) => !!s[key] && new RegExp(s[key], 'i').test(place.name);
  if (about.drop?.[place.id]) return null;
  if (place.kind !== 'school') return place.kind;
  const kind = { older: null, unclear: 'unclear', primary: 'primary', kindergarten: 'kindergarten' };
  if (s.ids?.[place.id]) return kind[[s.ids[place.id]].flat()[0]];
  if (says('kindergarten')) return 'kindergarten';
  if (says('primary') || /grundschule|^primary|basisschool/i.test(tags['school:type'] || '')) return 'primary';
  if (says('older')) return null;
  return kind[(place.name && s.otherNamed) || 'unclear'];
}

// A school drawn twice (a point and an outline, or two buildings) is one school.
function joinDoubles(places) {
  const out = [], size = (p) => (p.ring ? p.ring.length : 0);
  for (const p of [...places].sort((a, b) => !!b.name - !!a.name || size(b) - size(a))) {
    const same = out.find((q) => q.kind === p.kind && ((q.name && q.name === p.name && Math.hypot(q.x - p.x, q.y - p.y) < 200)
      || ((!p.name || q.name === p.name) && q.ring && pointInRing(p.x, p.y, q.ring))));
    if (same) { same.also.push(p.id); same.gates = [...new Set([...same.gates, ...p.gates])]; } else out.push({ ...p, also: [] });
  }
  return out;
}

// Only the side of a fast road that faces the place is at its gate. The engine's first version took both sides, which made a
// kindergarten beside a main road look easy to reach from across it. `farSideGates` brings that mistake back, to show what it hid.
function sides(net, place, gates, farSideGates) {
  if (farSideGates) return [...new Set(gates.flatMap((p) => { const r = net.roadAt[p]; return r < 0 ? [p] : net.roads[r].arms.map((_, k) => net.first[r] + k); }))];
  const corners = [...(place.ring || []), [place.x, place.y]];
  return gates.filter((p) => net.roadAt[p] < 0 || corners.some(([x, y]) => Math.hypot(x - net.x[p], y - net.y[p]) <= 60 && net.cornerFacing(net.roadAt[p], angleOf(net.x[p], net.y[p], x, y)) === p));
}

export function readPlaces(osm, net, about = {}, { farSideGates = false, unclearCounts = false } = {}) {
  const tags = new Map(); for (const e of osm.elements) if (e.tags) tags.set(e.type[0] + e.id, e.tags);
  const found = [];
  for (const p of findPlaces(osm, net)) {
    let kind = readKind(p, tags.get(p.id), about); if (kind === 'unclear' && unclearCounts) kind = 'primary';
    if (kind === 'unclear' || KINDS.includes(kind)) found.push({ ...p, kind, gates: sides(net, p, gatesOf(net, p), farSideGates) });
  }
  return joinDoubles(found);
}

// What the engine adds to a walk for crossing a road. Asked from the engine, so that the two can never disagree.
function crossingCost(net) {
  for (let i = 0; i < net.roads.length; i++) if (net.roads[i].arms.length > 1) return reach(net, net.first[i], { limitM: 200, cross: 'anywhere' }).dist[net.first[i] + 1];
  return 0;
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
  return { osm, homes, options, opts, net, about, unit, today, limitM: L, cost: crossingCost(net), box, doors, doorAt, doorOf, left, judged,
    places: all.filter((p) => p.kind !== 'unclear'), unclear: all.filter((p) => p.kind === 'unclear') };
}

// ---------------------------------------------------------------- walking outward from the places

const walk = (city, starts, mode, { net = city.net, extra = null } = {}) => reach(net, starts, { limitM: city.limitM, cross: MODES[mode], extra });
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

// ---------------------------------------------------------------- where could a new crossing go?

// Big roads are drawn as two lines, one for each direction. Opening one of them only gets a child to the middle,
// so points that face each other across the middle are tried together, with a way to walk between them.
export function roadHalves(net) {
  const R = net.roads, grid = pointGrid(R.map((r) => r.x), R.map((r) => r.y), 40), seen = new Set(), out = [];
  const across = (r, v) => r.arms.every((a) => { const t = (((a.angle - v) % Math.PI) + Math.PI) % Math.PI; return Math.min(t, Math.PI - t) > 0.28 * Math.PI; });
  const between = (i, j) => barriersOf(net).along(R[i].x, R[i].y, R[j].x, R[j].y).some((s) => s[4] !== i && s[5] !== i && s[4] !== j && s[5] !== j && segmentsCross(R[i].x, R[i].y, R[j].x, R[j].y, s[0], s[1], s[2], s[3]));
  R.forEach((r, i) => {
    if (!r.names.size) return;
    for (const [metres, j] of grid.near(r.x, r.y, 40)) {
      const o = R[j], v = angleOf(r.x, r.y, o.x, o.y);
      if (j === i || metres < 3 || r.arms.some((a) => a.to === j) || ![...r.names].some((n) => o.names.has(n)) || !across(r, v) || !across(o, v) || between(i, j)) continue;
      const key = Math.min(i, j) + ':' + Math.max(i, j); if (seen.has(key)) break;
      seen.add(key); out.push({ a: i, b: j, metres, ca: net.cornerFacing(i, v), cb: net.cornerFacing(j, angleOf(o.x, o.y, r.x, r.y)) }); break;
    }
  });
  return out;
}

// A copy of the network with a few extra stretches of path: [from, to, metres].
export function withLinks(net, links) {
  if (!links.length) return net;
  const more = new Map(), put = (a, b, m) => { if (!more.has(a)) more.set(a, []); more.get(a).push([b, m]); };
  for (const [a, b, m] of links) { put(a, b, m); put(b, a, m); }
  const size = net.to.length + 2 * links.length, head = new Int32Array(net.n + 1), to = new Int32Array(size), len = new Float32Array(size); let s = 0;
  for (let i = 0; i < net.n; i++) {
    head[i] = s; for (let e = net.head[i]; e < net.head[i + 1]; e++) { to[s] = net.to[e]; len[s++] = net.len[e]; }
    for (const [b, m] of more.get(i) || []) { to[s] = b; len[s++] = m; }
  }
  head[net.n] = s; return { ...net, head, to, len };
}

// Tries every spot on every fast road. Keeps, for each spot, how many homes it would give their first kindergarten, primary school or
// playground within the limit. After each pick the affected homes are looked at again, so the next one counts only what is still missing.
export function crossingSearch(city) {
  const { net, doors, limitM: L, cost: W } = city, R = net.roads, first = net.first, halves = (city.halves ||= roadHalves(net)), halvesAt = new Map();
  halves.forEach((h, j) => { for (const r of [h.a, h.b]) { if (!halvesAt.has(r)) halvesAt.set(r, []); halvesAt.get(r).push(j); } });
  const extra = new Set(), links = [], gates = KINDS.map((k) => gatesOfKind(city, k)), gain = new Float64Array(R.length + halves.length), hits = new Map();
  const shut = (r) => R[r].arms.length > 1 && !extra.has(r) && !mayCross(MODES[city.today], R[r].control);
  let now = net, dist = gates.map((g) => walk(city, g, city.today).dist), via;
  const missing = doors.map((d) => KINDS.map((_, k) => k).filter((k) => d.near[k] && !d[city.today][k]));

  // for every corner: metres to the nearest place if this one road point could be crossed
  const acrossFrom = (dst) => {
    const out = new Float32Array(net.n).fill(Infinity);
    for (let r = 0; r < R.length; r++) {
      if (!shut(r)) continue;
      const f = first[r], t = f + R[r].arms.length; let one = Infinity, two = Infinity, at = -1;
      for (let c = f; c < t; c++) { const d = dst[c]; if (d < one) { two = one; one = d; at = c; } else if (d < two) two = d; }
      if (one < Infinity) for (let c = f; c < t; c++) out[c] = W + (c === at ? two : one);
    }
    return out;
  };
  // which single spots would give this door something it lacks?
  const solve = (i) => {
    const found = new Set(), lack = missing[i], w = walk(city, doors[i].point, city.today, { net: now, extra });
    for (const p of w.order) {
      const r = net.roadAt[p]; if (r < 0) continue;
      const left = L - w.dist[p];
      if (!found.has(r) && lack.some((k) => via[k][p] <= left)) found.add(r);
      for (const j of halvesAt.get(r) || []) {
        const h = halves[j], id = R.length + j; if (found.has(id)) continue;
        const inner = h.a === r ? h.ca : h.cb, far = h.a === r ? h.cb : h.ca, toll = (p === inner ? 0 : W) + h.metres;
        if (lack.some((k) => toll + Math.min(dist[k][far], via[k][far]) <= left)) found.add(id);
      }
    }
    for (const r of [...found]) if (r < R.length) for (const j of halvesAt.get(r) || []) found.add(R.length + j);
    return found;
  };
  const drop = (i) => { for (const c of hits.get(i) || []) gain[c] -= doors[i].n; hits.delete(i); };
  const look = (i) => { drop(i); if (!missing[i].length) return; const h = Int32Array.from(solve(i)); hits.set(i, h); for (const c of h) gain[c] += doors[i].n; };
  via = dist.map(acrossFrom);
  doors.forEach((_, i) => look(i));

  return {
    halves, hits, missing, spotsOf: (c) => (c < R.length ? [c] : [halves[c - R.length].a, halves[c - R.length].b]),
    best() { let b = -1; for (let c = 0; c < gain.length; c++) if (gain[c] > (b < 0 ? 0 : gain[b])) b = c; return b; },      // single points come first, so a tie goes to the simpler crossing
    promised: (c) => gain[c],
    // builds the crossing and lets the engine say who gained what: [{ door, kinds }]
    build(c) {
      const spots = this.spotsOf(c), h = c < R.length ? null : halves[c - R.length], old = dist;
      for (const r of spots) extra.add(r);
      if (h) { links.push([h.ca, h.cb, h.metres]); now = withLinks(net, links); }
      dist = gates.map((g) => walk(city, g, city.today, { net: now, extra }).dist); via = dist.map(acrossFrom);
      const won = [];
      doors.forEach((d, i) => { const got = missing[i].filter((k) => dist[k][d.point] < Infinity); if (got.length) { won.push({ door: i, kinds: got }); missing[i] = missing[i].filter((k) => !got.includes(k)); } });
      // look again at every door that can walk to a spot where something changed
      const moved = new Set(spots);
      for (let r = 0; r < R.length; r++) for (let q = first[r]; q < first[r] + R[r].arms.length; q++) if (dist.some((d, k) => d[q] < old[k][q])) { moved.add(r); break; }
      for (const r of [...moved]) for (const j of halvesAt.get(r) || []) { moved.add(halves[j].a); moved.add(halves[j].b); }
      const from = [...moved].flatMap((r) => R[r].arms.map((_, q) => first[r] + q)), w = walk(city, from, city.today, { net: now, extra });
      const again = new Set(won.map((g) => g.door)); for (const i of hits.keys()) if (w.dist[doors[i].point] < Infinity) again.add(i);
      for (const i of again) look(i);
      return won;
    },
    state: () => ({ net: now, extra: new Set(extra) }),
  };
}

// The best new crossings, picked one after another.
export function newCrossings(city, { top = 10, details = top } = {}) {
  const search = crossingSearch(city), picks = [];
  const lacking = () => KINDS.map((_, k) => search.missing.reduce((s, m, i) => s + (m.includes(k) ? city.doors[i].n : 0), 0)), start = lacking();
  while (picks.length < top) {
    const c = search.best(); if (c < 0) break;
    const promised = search.promised(c), won = search.build(c), spots = search.spotsOf(c), sum = (k) => won.reduce((s, g) => s + (g.kinds.includes(k) ? city.doors[g.door].n : 0), 0);
    const pick = { rank: picks.length + 1, promised, homes: won.reduce((s, g) => s + city.doors[g.door].n, 0), kinds: Object.fromEntries(KINDS.map((k, i) => [k, sum(i)])), ...spotOf(city, spots) };
    if (picks.length < details) { pick.opens = opened(city, spots, won, search.state()); pick.won = won; }
    picks.push(pick);
  }
  return { start: Object.fromEntries(KINDS.map((k, i) => [k, start[i]])), left: Object.fromEntries(KINDS.map((k, i) => [k, lacking()[i]])), picks };
}

const middle = (net, spots) => [spots.reduce((s, r) => s + net.roads[r].x, 0) / spots.length, spots.reduce((s, r) => s + net.roads[r].y, 0) / spots.length];
function spotOf(city, spots) {
  const [x, y] = middle(city.net, spots), at = city.net.proj.toLatLon(x, y), roads = spots.map((r) => city.net.roads[r]), road = [...new Set(roads.flatMap((r) => [...r.names]))];
  return { road, by: streetBy(city, x, y, road), speed: Math.max(...roads.map((r) => r.speed)), lat: +at.lat.toFixed(5), lon: +at.lon.toFixed(5), x, y, spots, nodes: spots.map((r) => city.net.roads[r].id) };
}

// Which places do the new arrivals reach?
function opened(city, spots, won, { net, extra }) {
  const [x, y] = middle(city.net, spots), out = [];
  for (const p of city.places) {
    const k = KINDS.indexOf(p.kind), mine = won.filter((g) => g.kinds.includes(k));
    if (!mine.length || Math.hypot(p.x - x, p.y - y) > city.limitM + 200) continue;
    const { dist } = walk(city, p.gates, city.today, { net, extra }), homes = mine.reduce((s, g) => s + (dist[city.doors[g.door].point] < Infinity ? city.doors[g.door].n : 0), 0);
    if (homes) out.push({ ...label(city, p), homes });
  }
  return out.sort((a, b) => b.homes - a.homes);
}

// For one place: the crossing that would let the most homes walk to it that cannot today.
export function crossingFor(city, place) {
  const { net, limitM: L, cost: W, doorAt, doors } = city, R = net.roads, halves = (city.halves ||= roadHalves(net)), w = walk(city, place.gates, city.today), tried = new Set(); let best = null;
  const beyond = (starts) => { const seen = new Map(); for (const [q, d] of starts) if (d <= L) for (const p of reach(net, q, { limitM: L - d, cross: MODES[city.today] }).order) { const i = doorAt[p]; if (i >= 0 && w.dist[p] === Infinity) seen.set(i, 1); } let n = 0; for (const i of seen.keys()) n += doors[i].n; return n; };
  const corners = (r) => R[r].arms.map((_, k) => net.first[r] + k), nearest = (r) => Math.min(...corners(r).map((c) => w.dist[c])), shut = (r) => R[r].arms.length > 1 && !mayCross(MODES[city.today], R[r].control);
  const consider = (spots, starts) => { const homes = beyond(starts); if (homes > (best ? best.homes : 0)) best = { homes, spots }; };
  const at = new Map(); halves.forEach((h) => { for (const r of [h.a, h.b]) { if (!at.has(r)) at.set(r, []); at.get(r).push(h); } });
  for (const p of w.order) {
    const r = net.roadAt[p]; if (r < 0 || tried.has(r)) continue; tried.add(r);
    if (shut(r)) consider([r], corners(r).filter((c) => w.dist[c] === Infinity || w.dist[c] > nearest(r) + W).map((c) => [c, nearest(r) + W]));
    for (const h of at.get(r) || []) {
      const [inner, far, o] = h.a === r ? [h.ca, h.cb, h.b] : [h.cb, h.ca, h.a], d = Math.min(w.dist[inner], nearest(r) + W) + h.metres;
      consider([r, o], [[far, d], ...corners(o).filter((c) => c !== far).map((c) => [c, d + W])]);
    }
  }
  return best && { homes: best.homes, ...spotOf(city, best.spots) };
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

// Roads worth trying: count the doors that a single new crossing somewhere on that road would solve, then rebuild the most promising ones.
export function slowestFirst(city, { top = 5, tries = 12 } = {}) {
  const search = crossingSearch(city), roads = namedRoads(city.net), of = new Map();
  roads.forEach((g, i) => { g.score = 0; for (const r of g.points) if (city.net.roads[r].arms.every((a) => city.net.ways[a.way].name === g.name)) of.set(r, i); });
  for (const [door, list] of search.hits) { const seen = new Set(); for (const c of list) { const own = search.spotsOf(c).map((r) => of.get(r)); if (own[0] !== undefined && own.every((g) => g === own[0])) seen.add(own[0]); } for (const g of seen) roads[g].score += city.doors[door].n; }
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
    kinds: Object.fromEntries(KINDS.map((k) => [k, { ...total.kinds[k], nearestCut: nearestCut[k] }])), nearAny: total.nearAny, cutFromAny: total.cutFromAny,
    schoolsUnclear: city.unclear.length, schoolRule: city.about.schools?.why || '',
    places: city.places.map((p) => ({ ...label(city, p), ...ll(p), open: p.open, never: p.never, lights: p.lights, zebra: p.zebra, ...(p.edge ? { edge: true } : {}) })),
    islands: islands.sort((a, b) => b.open - b[city.today] - (a.open - a[city.today])).map((p) => ({ ...label(city, p), ...ll(p), open: p.open, never: p.never, lights: p.lights, zebra: p.zebra, fix: p.fix && { ...slim(p.fix), help: helpNearby(city, p.fix) } })),
    missing: { start: best.start, left: best.left },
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
