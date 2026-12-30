// Puts it all together: one home in, one little world out.
import { DEFAULTS } from './rules.js';
import { doorstep, PAVEMENT } from './network.js';
import { reach } from './reach.js';
import { spanOf, spread } from './span.js';

export const SQUARE = 50, HA_PER_SQUARE = (SQUARE * SQUARE) / 10000;   // size is counted in 50 m squares

export function squaresOf(net, order, dist) {
  const cells = new Map();
  for (const p of order) { const k = Math.floor(net.x[p] / SQUARE) + ',' + Math.floor(net.y[p] / SQUARE); const d = dist[p]; if (!cells.has(k) || cells.get(k) > d) cells.set(k, d); }
  return cells;
}

export function worldAt(net, home, options = {}) {
  const opts = { ...DEFAULTS, ...net.opts, ...options };
  const [hx, hy] = net.proj.toXY(home.lat, home.lon), door = doorstep(net, hx, hy);
  if (!door) return { ok: false, reason: 'no-street-near', home: { ...home, x: hx, y: hy }, options: opts, net };
  let own = reach(net, door.point, { ...opts, extra: null }); const all = reach(net, door.point, { ...opts, cross: 'anywhere', extra: null });
  if (opts.extra?.size) {      // crossings being tried out
    const dist = own.dist.slice(); spread(net, dist, [...opts.extra].map((r) => spanOf(net, r)), opts);
    own = { dist, order: Array.from(dist.keys()).filter((p) => dist[p] < Infinity).sort((a, b) => dist[a] - dist[b]) };
  }
  const cells = squaresOf(net, own.order, own.dist), hectares = cells.size * HA_PER_SQUARE, possible = squaresOf(net, all.order, all.dist).size * HA_PER_SQUARE;
  const noPavement = possible && hectares / possible > 0.85 ? stoppedByNoPavement(net, door.point, own.dist, possible, opts) : null;
  const s = net.segments, streets = [], walls = new Map();
  const pairs = new Map();   // the two pavements of each stretch of fast road
  for (let i = 0; i < s.a.length; i++) {
    const a = s.a[i], b = s.b[i], da = own.dist[a], db = own.dist[b], inA = da < Infinity, inB = db < Infinity;
    if (inA && inB) streets.push({ ax: net.x[a], ay: net.y[a], bx: net.x[b], by: net.y[b], da, db, side: s.side[i], way: s.way[i] });
    if (s.kind[i] === PAVEMENT) { const k = net.roadAt[a] < net.roadAt[b] ? net.roadAt[a] + ':' + net.roadAt[b] : net.roadAt[b] + ':' + net.roadAt[a]; const p = pairs.get(k) || { i, hit: 0, n: 0, d: Infinity, side: 0 }; p.n++; if (inA && inB) { p.hit++; p.d = Math.min(p.d, da, db); p.side = s.side[i]; p.i = i; } pairs.set(k, p); }
  }
  for (const p of pairs.values()) {
    if (p.hit !== 1) continue;                         // both sides reached: not a wall for this child
    const a = s.a[p.i], b = s.b[p.i], w = net.ways[s.way[p.i]], m = Math.hypot(net.x[a] - net.x[b], net.y[a] - net.y[b]);
    if (!heldBack(net, a, own.dist, all.dist) && !heldBack(net, b, own.dist, all.dist)) continue;
    // a nameless slip road goes by the name of the road it joins; other nameless roads stay apart, they have nothing to do with each other
    const name = w.name || [...net.roads[net.roadAt[a]].names, ...net.roads[net.roadAt[b]].names][0] || '', key = name || '#' + w.id;
    const g = walls.get(key) || { name, metres: 0, speed: 0, speedKnown: true, nearest: Infinity, lines: [] };
    g.metres += m; g.speed = Math.max(g.speed, w.speed || 0); g.speedKnown &&= w.speedKnown; g.nearest = Math.min(g.nearest, p.d); g.lines.push([net.x[a], net.y[a], net.x[b], net.y[b], p.side]); walls.set(key, g);
  }
  return {
    ok: true, home: { ...home, x: hx, y: hy }, options: opts, net,
    door: { x: net.x[door.point], y: net.y[door.point], point: door.point, metres: door.metres, scrap: door.scrap, onFastRoad: net.roadAt[door.point] >= 0 },
    dist: own.dist, order: own.order, distIfSafe: all.dist, orderIfSafe: all.order,
    hectares, possible, noPavement, share: possible ? hectares / possible : 0,
    squares: [...cells].map(([k, d]) => [...k.split(',').map(Number), d]),
    streets, walls: [...walls.values()].sort((a, b) => b.metres - a.metres),
  };
}

// Not every edge is a road to cross. In the countryside the walk often ends because the only way on is a fast road without a pavement.
// Is there clearly more ground along such roads? → { name } of the nearest one, or null
function stoppedByNoPavement(net, start, dist, possible, opts) {
  let nearest = null; const along = new Map(), add = (a, b, m) => { const l = along.get(a); if (l) l.push([b, m]); else along.set(a, [[b, m]]); };
  for (const [a, b, m, way] of net.shut) { add(a, b, m); add(b, a, m); const d = Math.min(dist[a], dist[b]); if (d < (nearest?.d ?? Infinity)) nearest = { d, name: net.ways[way].name || '' }; }
  if (!nearest) return null;
  const more = reach(net, start, { ...opts, cross: 'anywhere', extra: null, along });
  return possible < squaresOf(net, more.order, more.dist).size * HA_PER_SQUARE * 0.75 ? { name: nearest.name } : null;
}

// Is it this road that stops them here? Not if they get to the far side of it some other way, or are at the end of their walk.
function heldBack(net, p, dist, ifSafe) {
  const { roads, far } = spanOf(net, net.roadAt[p]), last = net.roadAt[p] === roads[0] ? roads[roads.length - 1] : roads[0];
  const f = net.first[last], corners = Array.from({ length: net.roads[last].arms.length }, (_, k) => f + k).filter((c) => c !== p && c !== far);
  return corners.length > 0 && corners.some((c) => dist[c] === Infinity) && corners.some((c) => ifSafe[c] < Infinity || roads.length > 1);
}
