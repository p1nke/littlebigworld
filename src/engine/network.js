// Turns raw map data into a walking network that knows which side of a fast road you are on.
//
// The idea: a fast road is not one line but two pavements. At every point of a fast road the space around it is
// split into corners, one between each pair of road arms. A child can walk along their own pavement and turn a
// corner, but going from one corner to another at the same point means crossing the road. Streets and paths join
// the corner they arrive from.
import { projector, angleOf, segmentsCross } from './geo.js';
import { DEFAULTS, apart } from './rules.js';
import { pointGrid, segmentGrid } from './grid.js';
import { readDrawing, controlsOf } from './drawing.js';

const STEP = 25;            // no stretch between two points is longer than this, in metres
const MIDDLE = 40, RING = 100;  // two carriageways of one road, or the sides of a roundabout, lie at most this far apart
const REFUGE = 30;          // how far a child may go along the strip in the middle, from one crossing to the next
const SITE = 12;            // a construction site shuts everything this near to it
export const PATH = 0, PAVEMENT = 1, ISLAND = 2;

export function buildNetwork(osm, origin, options = {}) {
  const opts = { ...DEFAULTS, ...options }, proj = projector(origin), drawing = readDrawing(osm, proj, opts);
  const { pts, ways } = drawing, { x: X, y: Y, real } = pts, control = controlsOf(drawing, opts);
  const cut = cutter(pts), onRoad = new Set(), key = (a, b) => (a < b ? a * 1e8 + b : b * 1e8 + a);
  const wall = new Set(), roadOf = new Map(), roads = [], barriers = [];
  for (const w of ways) for (const r of w.runs) for (let i = 0; i < r.length; i++) r[i] = real(r[i]);

  // 1. the fast roads and their arms
  const road = (p) => { let r = roadOf.get(p); if (r === undefined) { r = roads.length; roadOf.set(p, r); const id = pts.id[p] || madeUpId(proj, X[p], Y[p]); roads.push({ id, x: X[p], y: Y[p], arms: [], names: new Set(), control: opts.overrides?.crossings?.[id] || control.get(p) || 'none', speed: 0, links: 0, across: -1 }); } return r; };
  ways.forEach((w, wi) => {
    if (w.cls === 'slow') return;
    const pave = w.level.kind === 'tunnel' && !Object.keys(w.tags).some((k) => k.startsWith('sidewalk')) && lengthOf(w, X, Y) > 100 ? [false, false] : w.pave;
    for (const run of w.runs) for (let i = 1; i < run.length; i++) {
      if (run[i - 1] === run[i]) continue;
      onRoad.add(key(run[i - 1], run[i]));
      const steps = cut(run[i - 1], run[i], true);
      for (let k = 1; k < steps.length; k++) {
        const p = steps[k - 1], q = steps[k];
        if (w.wall) { wall.add(p); wall.add(q); if (w.level.kind !== 'tunnel') barriers.push([X[p], Y[p], X[q], Y[q], -1, -1, wi]); continue; }
        const a = road(p), b = road(q); if (w.level.kind !== 'tunnel') barriers.push([X[p], Y[p], X[q], Y[q], a, b, wi]);
        for (const [f, t, left, right, ahead] of [[a, b, pave[0], pave[1], 1], [b, a, pave[1], pave[0], -1]]) {
          const A = roads[f]; if (w.name) A.names.add(w.name); A.speed = Math.max(A.speed, w.speed || 0);
          if (!A.arms.some((m) => m.to === t)) A.arms.push({ to: t, angle: angleOf(A.x, A.y, roads[t].x, roads[t].y), left, right, way: wi, ahead });
        }
      }
    }
  });

  // 2. points: one per corner of every fast road point, one per point of every slow street
  const px = [], py = [], kind = [], roadAt = [], first = [], outdoors = [];
  const addPoint = (x, y, k, r) => (px.push(x), py.push(y), kind.push(k), roadAt.push(r), outdoors.push(0), px.length - 1);
  roads.forEach((r, i) => { r.arms.sort((a, b) => a.angle - b.angle); first[i] = px.length; for (let k = 0; k < r.arms.length; k++) addPoint(r.x, r.y, PAVEMENT, i); });
  const cornerFacing = (ri, ang) => { const A = roads[ri].arms; let k = A.length - 1; for (let i = 0; i < A.length; i++) if (A[i].angle <= ang) k = i; else break; return first[ri] + (A[0].angle > ang ? A.length - 1 : k); };
  const ea = [], eb = [], el = [], ew = [], ek = [], es = [];
  const link = (a, b, len, w, k, side = 0) => { ea.push(a); eb.push(b); el.push(len); ew.push(w); ek.push(k); es.push(side); if (ways[w].level.kind !== 'tunnel' && ways[w].level.kind !== 'bridge') outdoors[a] = outdoors[b] = 1; };

  // 3. slow streets and paths
  const slowOf = new Map(), joined = new Set();
  const at = (p, toward) => {
    if (wall.has(p)) return -1;
    const r = roadOf.get(p);
    if (r !== undefined) { roads[r].links++; const c = cornerFacing(r, angleOf(X[p], Y[p], X[toward], Y[toward])); joined.add(c); return c; }
    let n = slowOf.get(p); if (n === undefined) { n = addPoint(X[p], Y[p], PATH, -1); slowOf.set(p, n); } return n;
  };
  ways.forEach((w, wi) => {
    if (w.cls !== 'slow') return;
    for (const run of w.runs) for (let i = 1; i < run.length; i++) {
      if (run[i - 1] === run[i] || onRoad.has(key(run[i - 1], run[i]))) continue;      // drawn on top of a fast road: that is its pavement, not a way of its own
      const steps = cut(run[i - 1], run[i]);
      for (let k = 1; k < steps.length; k++) { const p = steps[k - 1], q = steps[k], a = at(p, q), b = at(q, p); if (a >= 0 && b >= 0) link(a, b, Math.hypot(X[q] - X[p], Y[q] - Y[p]), wi, PATH); }
    }
  });

  // 4. pavements along each side of the fast roads
  // Where does a fast road really end? The map holds every way that touches its radius, so an end inside the radius is a real one
  // and a child can walk around it. An end outside is where the map was cut: the road goes on. When nobody told us the radius, only
  // an end where a street or path goes on, or one marked as a dead end, is believed.
  const [cx, cy] = osm.centre ? proj.toXY(osm.centre.lat, osm.centre.lon) : [0, 0], edge = osm.radius ?? osm.radiusM;
  roads.forEach((r, i) => {
    if (r.arms.length !== 1) return;
    const t = pts.tags[pts.index.get(r.id)] || {}, saysSo = t.noexit === 'yes' || /^turning_(circle|loop)$/.test(t.highway);
    r.cutOff = edge ? Math.max(Math.abs(r.x - cx), Math.abs(r.y - cy)) > edge * 0.98 : !joined.has(first[i]) && !saysSo;
  });
  const closed = roads.map((r) => r.cutOff || false); for (const p of wall) if (roadOf.has(p)) closed[roadOf.get(p)] = true;
  const grid = segmentGrid(barriers), strip = middles(roads, barriers, ways, grid, X, Y), chain = new Map(), facing = new Map();
  // A road tunnel drawn exactly under a street leaves its mouth in the same direction as the street. There is no strip of ground between
  // the two: the pavement of the street goes on over the tunnel, and nobody slips down into it from there.
  const under = (r, k) => ways[r.arms[k].way].level.kind === 'tunnel', sunk = new Set(), shut = [];
  roads.forEach((r, i) => r.arms.forEach((arm, k) => {
    const l = (k + 1) % r.arms.length, next = r.arms[l]; if (l === k || Math.abs(Math.sin((next.angle - arm.angle) / 2)) > 0.005 || under(r, k) === under(r, l)) return;
    const t = under(r, k) ? k : l, m = r.arms.length, a = first[i] + ((t - 1 + m) % m), b = first[i] + t;
    sunk.add(i + ':' + r.arms[t].to); sunk.add(r.arms[t].to + ':' + i); if (a !== b) link(a, b, 0.1, r.arms[l === t ? k : l].way, PATH);
  }));
  const chainTo = (...piece) => { for (const p of piece.slice(0, 2)) { const l = chain.get(p); if (l) l.push(piece); else chain.set(p, [piece]); } };
  roads.forEach((r, i) => r.arms.forEach((arm, k) => {
    if (arm.to < i || closed[i] || closed[arm.to] || sunk.has(i + ':' + arm.to)) return;
    const o = roads[arm.to], back = o.arms.findIndex((m) => m.to === i), n = r.arms.length, m = o.arms.length, d = Math.hypot(o.x - r.x, o.y - r.y);
    for (const [side, a, b, open] of [[1, first[i] + k, first[arm.to] + ((back - 1 + m) % m), arm.left], [-1, first[i] + ((k - 1 + n) % n), first[arm.to] + back, arm.right]]) {
      const over = strip(i, arm, side);
      if (over) { chainTo(a, b, d, arm.way, side); for (const c of [a, b]) facing.set(c, [...(facing.get(c) || []), ...over]); } else if (open) link(a, b, d, arm.way, PAVEMENT, side); else if (ways[arm.way].cls === 'fast') shut.push([a, b, d, arm.way]);
    }
  }));

  // 5. compact neighbour lists, and the net itself
  refuges({ roads, roadAt, first, cornerFacing, chain, facing, joined, link, grid });
  shutSites((opts.overrides?.sites || []).map(([lat, lon]) => proj.toXY(lat, lon)), px, py, [ea, eb, el, ew, ek, es], shut);
  const n = px.length, m = ea.length, head = new Int32Array(n + 1), to = new Int32Array(2 * m), len = new Float32Array(2 * m);
  for (let i = 0; i < m; i++) { head[ea[i] + 1]++; head[eb[i] + 1]++; }
  for (let i = 0; i < n; i++) head[i + 1] += head[i];
  const fill = head.slice();
  for (let i = 0; i < m; i++) { let s = fill[ea[i]]++; to[s] = eb[i]; len[s] = el[i]; s = fill[eb[i]]++; to[s] = ea[i]; len[s] = el[i]; }
  return {
    proj, opts, n, shut, island: islands(n, ea, eb, el, roads, first), x: Float64Array.from(px), y: Float64Array.from(py), kind: Uint8Array.from(kind), roadAt: Int32Array.from(roadAt), outdoors: Uint8Array.from(outdoors),
    head, to, len, first, roads, barriers, cornerFacing, repaired: drawing.repaired, _barriers: grid,
    segments: { a: Int32Array.from(ea), b: Int32Array.from(eb), way: Int32Array.from(ew), kind: Uint8Array.from(ek), side: Int8Array.from(es) },   // side: 1 = left of a→b, -1 = right, 0 = not a pavement
    ways: ways.map((w) => ({ id: w.id, name: w.name, highway: w.highway, cls: w.cls, speed: w.speed, speedKnown: w.speedKnown, unsure: w.unsure, path: !!w.path, line: w.runs.flat().map((p) => [X[p], Y[p]]) })),
  };
}

// Takes out every stretch that passes a construction site, on both sides of the road and on the paths beside it.
function shutSites(sites, px, py, lists, shut) {
  if (!sites.length) return;
  const near = (a, b) => sites.some(([x, y]) => { const dx = px[b] - px[a], dy = py[b] - py[a], t = Math.max(0, Math.min(1, ((x - px[a]) * dx + (y - py[a]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px[a] + t * dx - x, py[a] + t * dy - y) < SITE; });
  const [ea, eb] = lists; let k = 0;
  for (let i = 0; i < ea.length; i++) if (!near(ea[i], eb[i])) { for (const l of lists) l[k] = l[i]; k++; }
  for (const l of lists) l.length = k;
  for (let i = shut.length - 1; i >= 0; i--) if (near(shut[i][0], shut[i][1])) shut.splice(i, 1);
}

// Cuts long stretches into steps. Two roads drawn along the same two points must get the same steps, or a gap would open between them.
function cutter({ x, y, add }) {
  const known = new Map();
  return (a, b, keep = false) => {
    const m = Math.floor(Math.hypot(x[b] - x[a], y[b] - y[a]) / STEP) + 1; if (m === 1) return [a, b];
    const k = a < b ? a * 1e8 + b : b * 1e8 + a; if (keep && known.has(k)) { const s = known.get(k); return s[0] === a ? s : [...s].reverse(); }
    const s = [a]; for (let i = 1; i < m; i++) s.push(add(x[a] + ((x[b] - x[a]) * i) / m, y[a] + ((y[b] - y[a]) * i) / m)); s.push(b);
    if (keep) known.set(k, s);
    return s;
  };
}
const lengthOf = (w, X, Y) => { let s = 0; for (const r of w.runs) for (let i = 1; i < r.length; i++) s += Math.hypot(X[r[i]] - X[r[i - 1]], Y[r[i]] - Y[r[i - 1]]); return s; };
// Points we add have no number on the map. A negative one made from the spot itself stays the same when the network is built again.
const madeUpId = (proj, x, y) => { const p = proj.toLatLon(x, y); return -(Math.round((p.lat + 90) * 1e5) * 36000001 + Math.round((p.lon + 180) * 1e5)); };

// Which sides of a fast road face the other half of the same road, or the inside of a roundabout? Nobody strolls there.
// Look sideways from the middle of the stretch: the first road in sight runs along beside it and is the same street.
function middles(roads, barriers, ways, grid, X, Y) {
  const oneWay = (w) => (/^(yes|1|true)$/.test(w.tags.oneway || '') ? 1 : w.tags.oneway === '-1' ? -1 : 0), one = ways.map(oneWay);
  const ring = ways.map((w) => w.cls !== 'slow' && (/^(roundabout|circular)$/.test(w.tags.junction || '') || isRing(w, X, Y)));
  return (i, arm, side) => {
    const a = roads[i], b = roads[arm.to], w = ways[arm.way], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, far = ring[arm.way] ? RING : MIDDLE;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, nx = (-dy / L) * side, ny = (dx / L) * side; let best = far, hit = null;
    for (const s of grid.along(mx, my, mx + nx * far, my + ny * far)) {
      if ((s[4] === i && s[5] === arm.to) || (s[5] === i && s[4] === arm.to)) continue;
      const ex = s[2] - s[0], ey = s[3] - s[1], D = nx * ey - ny * ex; if (Math.abs(D) < 1e-9) continue;
      const t = ((s[0] - mx) * ey - (s[1] - my) * ex) / D, u = ((s[0] - mx) * ny - (s[1] - my) * nx) / D;
      if (t > 0.5 && t < best && u >= 0 && u <= 1) { best = t; hit = s; }
    }
    if (!hit || hit[4] < 0) return null;
    const o = ways[hit[6]], cos = ((hit[2] - hit[0]) * dx + (hit[3] - hit[1]) * dy) / L / (Math.hypot(hit[2] - hit[0], hit[3] - hit[1]) || 1);
    if (apart(w.level, o.level)) return null;
    if (ring[arm.way] && ring[hit[6]]) return [];
    if (best > MIDDLE || Math.abs(cos) < 0.94) return null;
    const same = o === w || (w.name ? w.name === o.name : !o.name) || (w.ref && w.ref === o.ref), opposite = one[arm.way] * one[hit[6]] * arm.ahead * cos < 0;
    return same || opposite ? [hit[4], hit[5]] : null;
  };
}
// A small loop as round as a wheel is a roundabout, even when the map does not say so
function isRing(w, X, Y) {
  const r = w.runs[0]; if (w.runs.length > 1 || r.length < 6 || r[0] !== r[r.length - 1]) return false;
  let area = 0, around = 0; for (let i = 1; i < r.length; i++) { const p = r[i - 1], q = r[i]; area += X[p] * Y[q] - X[q] * Y[p]; around += Math.hypot(X[p] - X[q], Y[p] - Y[q]); }
  return around < 320 && (2 * Math.PI * Math.abs(area)) / (around * around) > 0.82;
}

// The strip in the middle is somewhere to wait, not somewhere to walk. From a spot on it a child can step straight over to the other
// carriageway, and from a crossing go on to the next crossing or path within a few steps. That keeps crossings in two halves working.
function refuges({ roads, roadAt, first, cornerFacing, chain, facing, joined, link, grid }) {
  const done = new Set(), helped = (c) => roads[roadAt[c]].control !== 'none', spot = (c) => roads[roadAt[c]];
  const clear = (c, d) => {                                                       // may someone walk straight from corner c to corner d?
    const p = spot(c), q = spot(d), r = roadAt[c], t = roadAt[d];
    // along a road, not between two: then there is no telling which side one is on
    if ([[p, angleOf(p.x, p.y, q.x, q.y)], [q, angleOf(q.x, q.y, p.x, p.y)]].some(([o, ang]) => o.arms.some((m) => Math.abs(Math.sin((m.angle - ang) / 2)) < 0.005))) return false;
    if (cornerFacing(r, angleOf(p.x, p.y, q.x, q.y)) !== c || cornerFacing(t, angleOf(q.x, q.y, p.x, p.y)) !== d) return false;
    return !grid.along(p.x, p.y, q.x, q.y).some((s) => s[4] !== r && s[5] !== r && s[4] !== t && s[5] !== t && segmentsCross(p.x, p.y, q.x, q.y, s[0], s[1], s[2], s[3]));
  };
  const join = (c, d, m) => { const k = c < d ? c * 1e8 + d : d * 1e8 + c; if (c === d || done.has(k)) return; done.add(k); link(c, d, m, roads[roadAt[c]].arms[0].way, ISLAND); };
  // everywhere one gets along the kerb of the strip: corner → [metres, corner before, piece of kerb used]
  const walk = (c, far) => { const seen = new Map([[c, [0]]]), todo = [c]; while (todo.length) { const p = todo.pop(); for (const piece of chain.get(p) || []) { const q = piece[0] === p ? piece[1] : piece[0], m = seen.get(p)[0] + piece[2]; if (m <= far && !(seen.get(q)?.[0] <= m)) { seen.set(q, [m, p, piece]); todo.push(q); } } } return seen; };
  const useKerb = (seen, c) => { for (let [, before, piece] = seen.get(c); piece; [, before, piece] = seen.get(before)) if (!done.has(piece)) { done.add(piece); const [a, b, m, way, side] = piece; link(a, b, m, way, ISLAND, side); } };
  for (const [c, over] of facing) {
    const p = spot(c), beyond = new Set(); let best = Infinity, opposite = -1;
    for (const r of new Set(over)) {
      const q = roads[r], d = Math.hypot(q.x - p.x, q.y - p.y); if (r === roadAt[c] || !d) continue;
      const e = cornerFacing(r, angleOf(q.x, q.y, p.x, p.y)); if (!facing.has(e)) continue;
      beyond.add(e); if (d < best && clear(c, e)) { best = d; opposite = e; }
    }
    if (opposite >= 0) { join(c, opposite, best); p.across = roadAt[opposite]; }
    if (!helped(c)) continue;
    const kerb = walk(c, REFUGE); for (const d of kerb.keys()) if (d !== c && (helped(d) || joined.has(d))) useKerb(kerb, d);
    for (const e of beyond) for (const d of walk(e, REFUGE).keys()) { const m = Math.hypot(spot(d).x - p.x, spot(d).y - p.y); if (m <= REFUGE + 10 && (helped(d) || joined.has(d)) && clear(c, d)) join(c, d, m); }
  }
}

// How many metres of street each point is joined to if every road could be crossed. Tiny ones are gaps in the map.
function islands(n, ea, eb, el, roads, first) {
  const boss = Int32Array.from({ length: n }, (_, i) => i), find = (i) => { while (boss[i] !== i) i = boss[i] = boss[boss[i]]; return i; };
  for (let i = 0; i < ea.length; i++) boss[find(ea[i])] = find(eb[i]);
  roads.forEach((r, i) => { for (let k = 1; k < r.arms.length; k++) boss[find(first[i])] = find(first[i] + k); });
  const total = new Float64Array(n), island = new Float32Array(n);
  for (let i = 0; i < ea.length; i++) total[find(ea[i])] += el[i];
  for (let i = 0; i < n; i++) island[i] = total[find(i)];
  return island;
}

const lazy = (net, name, make) => net[name] || (net[name] = make());
export const pointsOf = (net) => lazy(net, '_points', () => pointGrid(net.x, net.y));
export const barriersOf = (net) => lazy(net, '_barriers', () => segmentGrid(net.barriers));

// Would a straight line between these two spots cross a fast road, a motorway or a railway? Roads in `except` are ignored.
export function lineCrossesBarrier(net, ax, ay, bx, by, except = -1) {
  return barriersOf(net).along(ax, ay, bx, by).some((s) => (except < 0 || (s[4] !== except && s[5] !== except)) && segmentsCross(ax, ay, bx, by, s[0], s[1], s[2], s[3]));
}

// The point where a child steps out of the door: the nearest street or pavement that can be reached without crossing anything fast.
// Not down in a tunnel or up on a bridge. Scraps of street under 400 m that join nothing are gaps in the map, so they are used
// only when there is nothing else.
export function doorstep(net, x, y, maxM = 120) {
  const seen = new Set(); let scrap = null;
  for (const [d, i] of pointsOf(net).near(x, y, maxM)) {
    const r = net.roadAt[i]; let p = i;
    if (r >= 0) { if (seen.has(r)) continue; seen.add(r); p = net.cornerFacing(r, angleOf(net.x[i], net.y[i], x, y)); }
    if (net.head[p + 1] > net.head[p] && net.outdoors[p] && !lineCrossesBarrier(net, x, y, net.x[i], net.y[i], r)) {
      if (net.island[p] >= 400) return { point: p, metres: d, scrap: false };
      scrap ||= { point: p, metres: d, scrap: true };
    }
  }
  return scrap;
}
