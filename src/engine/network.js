// Turns raw map data into a walking network that knows which side of a fast road you are on.
//
// The idea: a fast road is not one line but two pavements. At every point of a fast road the space around it is
// split into corners, one between each pair of road arms. A child can walk along their own pavement and turn a
// corner, but going from one corner to another at the same point means crossing the road. Streets and paths join
// the corner they arrive from.
import { projector, angleOf, segmentsCross } from './geo.js';
import { classifyWay, crossingControl, strongest, DEFAULTS } from './rules.js';
import { pointGrid, segmentGrid } from './grid.js';

const STEP = 25;            // no stretch between two points is longer than this, in metres
export const PATH = 0, PAVEMENT = 1;

export function buildNetwork(osm, origin, options = {}) {
  const opts = { ...DEFAULTS, ...options }, proj = projector(origin);
  const node = new Map();
  for (const e of osm.elements) {
    if (e.type !== 'node') continue;
    const old = node.get(e.id);
    if (old) { if (e.tags) old.tags = { ...old.tags, ...e.tags }; continue; }
    const [x, y] = proj.toXY(e.lat, e.lon);
    node.set(e.id, { x, y, tags: e.tags || null });
  }
  let synthetic = -1;       // ids for points we add between map points
  const ways = [], wall = new Set(), control = new Map();
  const note = (id, c) => control.set(id, strongest(c, control.get(id) || 'none'));
  const builtUp = townFinder(osm, node);
  for (const e of osm.elements) {
    if (e.type !== 'way' || !e.nodes) continue;
    const t = e.tags || {}, c = classifyWay(t, opts, { id: e.id, builtUp: t.highway === 'unclassified' && builtUp(e) });
    if (!c) continue;
    const ids = e.nodes.filter((id, i) => node.has(id) && id !== e.nodes[i - 1]);
    if (ids.length < 2) continue;
    if (c.cls === 'motorway' || c.cls === 'rail') for (const id of ids) wall.add(id);
    if (/^crossing$/.test(t.footway || t.path || t.cycleway || '')) {
      let best = crossingControl({ crossing: t.crossing, 'crossing:signals': t['crossing:signals'], 'crossing:markings': t['crossing:markings'] });
      for (const id of ids) if (node.get(id).tags) best = strongest(best, crossingControl(node.get(id).tags));
      if (best !== 'none') for (const id of ids) note(id, best);
    }
    // cut long stretches into steps
    const full = [ids[0]];
    for (let i = 1; i < ids.length; i++) {
      const a = node.get(ids[i - 1]), b = node.get(ids[i]), m = Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / STEP) + 1;
      for (let k = 1; k < m; k++) { const id = synthetic--; node.set(id, { x: a.x + ((b.x - a.x) * k) / m, y: a.y + ((b.y - a.y) * k) / m, tags: null }); full.push(id); }
      full.push(ids[i]);
    }
    ways.push({ id: e.id, name: t.name || t.ref || '', highway: t.highway || t.railway, ids: full, ...c });
  }
  const signals = [];
  for (const [id, n] of node) if (n.tags && id > 0) { const c = crossingControl(n.tags); if (c !== 'none') note(id, c); if (c === 'signals') signals.push(n); }
  // an untyped crossing right beside traffic lights is served by them
  for (const [id, n] of node) if (n.tags && n.tags.highway === 'crossing' && !control.has(id) && signals.some((s) => Math.hypot(s.x - n.x, s.y - n.y) < 25)) note(id, 'signals');

  for (const [id, c] of Object.entries(opts.overrides?.crossings || {})) control.set(+id, c);

  // 1. the fast roads and their arms
  const roadOf = new Map(), roads = [];
  const road = (id) => { let r = roadOf.get(id); if (r === undefined) { r = roads.length; roadOf.set(id, r); const n = node.get(id); roads.push({ id, x: n.x, y: n.y, arms: [], names: new Set(), control: control.get(id) || 'none', speed: 0, links: 0 }); } return r; };
  const barriers = [];
  ways.forEach((w, wi) => {
    if (w.cls === 'slow') return;
    for (let i = 1; i < w.ids.length; i++) {
      const p = node.get(w.ids[i - 1]), q = node.get(w.ids[i]);
      if (w.cls !== 'fast') { barriers.push([p.x, p.y, q.x, q.y, -1, -1]); continue; }
      const a = road(w.ids[i - 1]), b = road(w.ids[i]);
      barriers.push([p.x, p.y, q.x, q.y, a, b]);
      for (const [f, t, pave] of [[a, b, w.pave], [b, a, [w.pave[1], w.pave[0]]]]) {
        const A = roads[f]; if (w.name) A.names.add(w.name); A.speed = Math.max(A.speed, w.speed || 0);
        if (!A.arms.some((m) => m.to === t)) A.arms.push({ to: t, angle: angleOf(A.x, A.y, roads[t].x, roads[t].y), left: pave[0], right: pave[1], way: wi });
      }
    }
  });
  // 2. points: one per corner of every fast road point, one per point of every slow street
  const px = [], py = [], kind = [], roadAt = [], first = [];
  const addPoint = (x, y, k, r) => (px.push(x), py.push(y), kind.push(k), roadAt.push(r), px.length - 1);
  roads.forEach((r, i) => { r.arms.sort((a, b) => a.angle - b.angle); first[i] = px.length; for (let k = 0; k < r.arms.length; k++) addPoint(r.x, r.y, PAVEMENT, i); });
  const cornerFacing = (ri, ang) => { const A = roads[ri].arms; let k = A.length - 1; for (let i = 0; i < A.length; i++) if (A[i].angle <= ang) k = i; else break; return first[ri] + (A[0].angle > ang ? A.length - 1 : k); };
  const ea = [], eb = [], el = [], ew = [], ek = [], es = [];
  const link = (a, b, len, w, k, side = 0) => { ea.push(a); eb.push(b); el.push(len); ew.push(w); ek.push(k); es.push(side); };
  // 3. pavements along each side of the fast roads
  roads.forEach((r, i) => r.arms.forEach((arm, k) => {
    if (arm.to < i || wall.has(r.id) || wall.has(roads[arm.to].id)) return;
    const o = roads[arm.to], back = o.arms.findIndex((m) => m.to === i), n = r.arms.length, m = o.arms.length, d = Math.hypot(o.x - r.x, o.y - r.y);
    if (arm.left) link(first[i] + k, first[arm.to] + ((back - 1 + m) % m), d, arm.way, PAVEMENT, 1);
    if (arm.right) link(first[i] + ((k - 1 + n) % n), first[arm.to] + back, d, arm.way, PAVEMENT, -1);
  }));
  // 4. slow streets and paths
  const slowOf = new Map();
  const at = (id, toward) => {
    if (wall.has(id)) return -1;
    const n = node.get(id), r = roadOf.get(id);
    if (r !== undefined) { roads[r].links++; const c = cornerFacing(r, angleOf(n.x, n.y, toward.x, toward.y)); (roads[r].joined ||= new Set()).add(c); return c; }
    let p = slowOf.get(id); if (p === undefined) { p = addPoint(n.x, n.y, PATH, -1); slowOf.set(id, p); } return p;
  };
  ways.forEach((w, wi) => {
    if (w.cls !== 'slow') return;
    for (let i = 1; i < w.ids.length; i++) {
      const p = node.get(w.ids[i - 1]), q = node.get(w.ids[i]), a = at(w.ids[i - 1], q), b = at(w.ids[i], p);
      if (a >= 0 && b >= 0) link(a, b, Math.hypot(q.x - p.x, q.y - p.y), wi, PATH);
    }
  });
  // 5. compact neighbour lists
  const n = px.length, m = ea.length, head = new Int32Array(n + 1), to = new Int32Array(2 * m), len = new Float32Array(2 * m);
  for (let i = 0; i < m; i++) { head[ea[i] + 1]++; head[eb[i] + 1]++; }
  for (let i = 0; i < n; i++) head[i + 1] += head[i];
  const fill = head.slice();
  for (let i = 0; i < m; i++) { let s = fill[ea[i]]++; to[s] = eb[i]; len[s] = el[i]; s = fill[eb[i]]++; to[s] = ea[i]; len[s] = el[i]; }
  // 6. islands: how many metres of street each point is joined to if every road could be crossed (tiny ones are gaps in the map)
  const boss = Int32Array.from({ length: n }, (_, i) => i), find = (i) => { while (boss[i] !== i) i = boss[i] = boss[boss[i]]; return i; };
  for (let i = 0; i < m; i++) boss[find(ea[i])] = find(eb[i]);
  roads.forEach((r, i) => { for (let k = 1; k < r.arms.length; k++) boss[find(first[i])] = find(first[i] + k); });
  const total = new Float64Array(n), island = new Float32Array(n);
  for (let i = 0; i < m; i++) total[find(ea[i])] += el[i];
  for (let i = 0; i < n; i++) island[i] = total[find(i)];
  return {
    proj, opts, n, island, x: Float64Array.from(px), y: Float64Array.from(py), kind: Uint8Array.from(kind), roadAt: Int32Array.from(roadAt),
    head, to, len, first, roads, barriers, cornerFacing,
    segments: { a: Int32Array.from(ea), b: Int32Array.from(eb), way: Int32Array.from(ew), kind: Uint8Array.from(ek), side: Int8Array.from(es) },   // side: 1 = left of a→b, -1 = right, 0 = not a pavement
    ways: ways.map((w) => ({ id: w.id, name: w.name, highway: w.highway, cls: w.cls, speed: w.speed, speedKnown: w.speedKnown, unsure: w.unsure, path: !!w.path, line: w.ids.map((id) => { const p = node.get(id); return [p.x, p.y]; }) })),
  };
}

// Is this road inside a town? Yes if at least 6 other streets have a point within 150 m of its middle.
function townFinder(osm, node) {
  let grid, owner;
  return (way) => {
    if (!grid) {
      const xs = [], ys = []; owner = [];
      for (const e of osm.elements) if (e.type === 'way' && e.nodes && /^(residential|living_street|unclassified|tertiary|secondary|primary|pedestrian)$/.test(e.tags?.highway || '')) for (const id of e.nodes) { const n = node.get(id); if (n) { xs.push(n.x); ys.push(n.y); owner.push(e.id); } }
      grid = pointGrid(xs, ys, 150);
    }
    const mid = node.get(way.nodes[way.nodes.length >> 1]); if (!mid) return false;
    const others = new Set(); for (const [, i] of grid.near(mid.x, mid.y, 150)) if (owner[i] !== way.id) others.add(owner[i]);
    return others.size >= 6;
  };
}

const lazy = (net, name, make) => net[name] || (net[name] = make());
export const pointsOf = (net) => lazy(net, '_points', () => pointGrid(net.x, net.y));
export const barriersOf = (net) => lazy(net, '_barriers', () => segmentGrid(net.barriers));

// Would a straight line between these two spots cross a fast road, a motorway or a railway? Roads in `except` are ignored.
export function lineCrossesBarrier(net, ax, ay, bx, by, except = -1) {
  return barriersOf(net).along(ax, ay, bx, by).some((s) => (except < 0 || (s[4] !== except && s[5] !== except)) && segmentsCross(ax, ay, bx, by, s[0], s[1], s[2], s[3]));
}

// The point where a child steps out of the door: the nearest street or pavement that can be reached without crossing anything fast.
// Scraps of street under 400 m that join nothing are gaps in the map, so they are used only when there is nothing else.
export function doorstep(net, x, y, maxM = 120) {
  const seen = new Set(); let scrap = null;
  for (const [d, i] of pointsOf(net).near(x, y, maxM)) {
    const r = net.roadAt[i]; let p = i;
    if (r >= 0) { if (seen.has(r)) continue; seen.add(r); p = net.cornerFacing(r, angleOf(net.x[i], net.y[i], x, y)); }
    if (net.head[p + 1] > net.head[p] && !lineCrossesBarrier(net, x, y, net.x[i], net.y[i], r)) {
      if (net.island[p] >= 400) return { point: p, metres: d, scrap: false };
      scrap ||= { point: p, metres: d, scrap: true };
    }
  }
  return scrap;
}
