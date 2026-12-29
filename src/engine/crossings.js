// Which single new crossing would open the most for this child, and for everyone else?
import { reach } from './reach.js';
import { pointsOf } from './network.js';
import { mayCross } from './rules.js';
import { HA_PER_SQUARE, SQUARE } from './world.js';
import { spanOf, spread } from './span.js';
import { gateList } from './places.js';

const FIRST = 30, ANOTHER = 4, WISHED = ['playground', 'kindergarten', 'primary'];   // worth in hectares: the first place of a kind they could not reach before, and one more of it
const worth = (kind, has) => (WISHED.includes(kind) ? (has.has(kind) ? ANOTHER : FIRST) : kind === 'park' || kind === 'library' ? 2 : 1);

export function bestCrossings(world, places = [], { top = 3, apartM = 150 } = {}) {
  const { net, options } = world, seen = new Set(), dist = world.dist.slice(), found = [];
  const square = (p) => Math.floor(net.x[p] / SQUARE) * 100003 + Math.floor(net.y[p] / SQUARE), had = new Set(Array.from(world.order, square)), has = new Set(places.filter((p) => p.status === 'inside').map((p) => p.kind));
  const cut = places.filter((p) => p.status === 'cut-off');
  const look = (r, onlyMeetings) => {
    const R = net.roads[r], span = spanOf(net, r), sides = span.roads.reduce((s, o) => s + meets(net, o), 0);
    if (mayCross(options.cross, R.control) || (onlyMeetings && !sides)) return;
    const old = [], fresh = new Set(), metres = Math.round(Math.min(...corners(net, r).map((c) => dist[c])));
    spread(net, dist, [span], options, (p, d) => { old.push([p, d]); if (d === Infinity && !had.has(square(p))) fresh.add(square(p)); });
    if (fresh.size) {
      const opens = cut.filter((p) => p.gates.some((g) => dist[g] < Infinity)), kinds = new Set(has); let score = fresh.size * HA_PER_SQUARE + Math.min(sides, 2) / 2;
      for (const p of opens) { score += worth(p.kind, kinds); kinds.add(p.kind); }
      found.push({ road: r, roads: span.roads, node: R.id, x: R.x, y: R.y, ...net.proj.toLatLon(R.x, R.y), names: [...R.names], speed: R.speed, control: R.control, gain: fresh.size * HA_PER_SQUARE, opens, metres, score, fresh });
    }
    for (let i = old.length - 1; i >= 0; i--) dist[old[i][0]] = old[i][1];       // put everything back
  };
  for (const onlyMeetings of [true, false]) {       // the middle of a block only when no street or path meets the road anywhere
    seen.clear(); for (const p of world.order) { const r = net.roadAt[p]; if (r >= 0 && !seen.has(r)) { seen.add(r); look(r, onlyMeetings); } }
    if (found.length) break;
  }
  found.sort((a, b) => b.score - a.score || a.metres - b.metres);
  const out = [];
  for (const c of found) { if (out.every((o) => Math.hypot(o.x - c.x, o.y - c.y) > apartM && !sameThing(o, c))) out.push(c); if (out.length >= top) break; }
  return out.map(({ score, fresh, ...c }) => c);
}
const corners = (net, r) => Array.from({ length: net.roads[r].arms.length }, (_, k) => net.first[r] + k);
// On how many sides of the road does a street or path arrive here?
const meets = (net, r) => corners(net, r).filter((c) => { for (let e = net.head[c]; e < net.head[c + 1]; e++) if (net.roadAt[net.to[e]] < 0) return true; return false; }).length;
function sameThing(a, b) {
  const [few, many] = a.fresh.size < b.fresh.size ? [a.fresh, b.fresh] : [b.fresh, a.fresh]; let both = 0;
  for (const k of few) if (many.has(k)) both++;
  return both > few.size / 2;
}

// How many kilometres of ordinary streets would gain a walk to a playground, kindergarten or primary school they have none to now, and which streets?
// Only the crossing and the map decide, not the home. For a number that goes into a letter, load the map around the crossing (twice the limit
// in every direction) and pass that network: near the edge of a map, places just outside it are not known.
export function whoElse(net, crossing, places, options = {}) {
  const opts = { ...net.opts, ...options, extra: null }, r = roadAt(net, crossing), all = new Map(), byKind = {}; if (r < 0) return null;
  for (const kind of WISHED) {
    const gates = [...new Set(places.filter((p) => p.kind === kind).flatMap((p) => gateList(net, p)))], streets = new Map(); if (!gates.length) { byKind[kind] = { km: 0, streets: [] }; continue; }
    const before = reach(net, gates, opts).dist, after = before.slice(), s = net.segments; spread(net, after, [spanOf(net, r)], opts);
    for (let i = 0; i < s.a.length; i++) {
      const a = s.a[i], b = s.b[i], w = net.ways[s.way[i]];
      if (w.path || w.cls !== 'slow' || w.highway === 'service' || after[a] === Infinity || after[b] === Infinity || (before[a] < Infinity && before[b] < Infinity)) continue;
      const m = Math.hypot(net.x[a] - net.x[b], net.y[a] - net.y[b]); streets.set(w.name, (streets.get(w.name) || 0) + m); all.set(i, [w.name, m]);
    }
    byKind[kind] = sum([...streets]);
  }
  const total = new Map(); for (const [name, m] of all.values()) total.set(name, (total.get(name) || 0) + m);
  return { ...sum([...total]), byKind };
}
const sum = (list) => ({ km: Math.round(list.reduce((s, [, m]) => s + m, 0) / 100) / 10, streets: list.filter(([n]) => n).sort((a, b) => b[1] - a[1]).map(([n]) => n) });
// The same spot in this network, which may be another one than the crossing was found in.
function roadAt(net, c) {
  const [x, y] = net.proj.toXY(c.lat, c.lon), known = net.roads[c.road]; if (known && Math.hypot(known.x - x, known.y - y) < 1) return c.road;
  const near = pointsOf(net).near(x, y, 40).filter(([, p]) => net.roadAt[p] >= 0), named = near.find(([, p]) => c.names.some((n) => net.roads[net.roadAt[p]].names.has(n))) || near[0];
  return named ? net.roadAt[named[1]] : -1;
}
