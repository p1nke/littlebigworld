// The shared spot: how a picture can show a child's world without giving the home away.
//
// The outline of a world is a fingerprint of the front door. Our program is public, so anybody can try every house in
// a city and see which one draws the same outline; turning, smoothing or rounding barely slows that down (measured in
// docs/PRIVACY-SHARING.md). So nothing that leaves the phone is drawn from the door. It is drawn from a spot nearby
// that many homes share, and everyone who shares it gets exactly the same picture. A stranger can find the spot. They
// cannot tell which of those homes is yours, because the picture would be the same for each of them.
//
// Spots are fixed places on the globe, not random ones. Random spots would leak a little more with every new picture.
import { projector } from '../engine/geo.js';
import { mayCross } from '../engine/rules.js';
import { reach } from '../engine/reach.js';
import { worldAt } from '../engine/world.js';

export const GRID = 250;          // one spot per 250 m square of the globe, and per side of a fast road
export const NEAR = 400;          // a home belongs to the nearest spot within this many metres of walking
export const MIN_STREET = 750;    // at least this many metres of lived-in street must share a spot, or it is not used
const SIDE = 500;                 // points of one square that can walk to each other within this distance are on the same side
const ROAD_WIDTH = 12;
const LIVED_IN = /^(residential|living_street|pedestrian)$/;
const STREET = /^(residential|living_street|pedestrian|unclassified|tertiary)$/;

// Every spot near (x, y), dropped where too few homes would share it. `label[p]` = which spot network point p belongs to, or -1.
export function sharedSpots(net, { x = 0, y = 0, r = Infinity, cross = net.opts.cross } = {}) {
  let spots = findSpots(net, x, y, r), who = nearestSpot(net, spots, cross);
  for (const least of [MIN_STREET / 3, (MIN_STREET * 2) / 3, MIN_STREET]) {      // smallest first, so that neighbours can take over their homes
    spots = spots.filter((s, i) => who.street[i] >= least);
    who = nearestSpot(net, spots, cross);
  }
  return { spots: spots.map((s, i) => ({ ...s, street: Math.round(who.street[i]) })), label: who.label, dist: who.dist };
}

// The spot this child's home belongs to, or null when too few homes would share it.
export function sharedSpot(world) {
  if (!world?.ok) return null;
  const { net, door, options } = world, all = sharedSpots(net, { x: door.x, y: door.y, r: 1000, cross: options.cross }), k = all.label[door.point];
  return k < 0 ? null : { ...all.spots[k], metres: Math.round(all.dist[door.point]) };
}

// The same world object as the engine gives, but for the shared spot. Nothing in it depends on the home any more.
export function worldFromSpot(world, spot, options = {}) {
  const net = recentre(world.net, spot), w = worldAt(net, { lat: spot.lat, lon: spot.lon }, { ...world.options, extra: null, ...options });
  return w.ok ? w : null;
}

// Shift the map so that the spot is the middle. The 50 m squares then lie the same way for everybody who shares the spot.
export function recentre(net, origin) {
  const proj = projector(origin), move = (x, y) => { const p = net.proj.toLatLon(x, y); return proj.toXY(p.lat, p.lon); };
  const x = new Float64Array(net.n), y = new Float64Array(net.n);
  for (let i = 0; i < net.n; i++) [x[i], y[i]] = move(net.x[i], net.y[i]);
  return {
    ...net, proj, x, y, _points: null, _barriers: null, _spans: null,
    roads: net.roads.map((r) => { const [a, b] = move(r.x, r.y); return { ...r, x: a, y: b }; }),
    barriers: net.barriers.map((b) => [...move(b[0], b[1]), ...move(b[2], b[3]), b[4], b[5]]),
    ways: net.ways.map((w) => ({ ...w, line: w.line.map(([a, b]) => move(a, b)) })),
  };
}

// One spot per square and per side: the street point nearest the middle of the square.
function findSpots(net, cx, cy, r) {
  const cells = new Map(), onStreet = streetPoints(net, STREET);
  for (let p = 0; p < net.n; p++) {
    if (!onStreet[p] || net.roadAt[p] >= 0 || Math.abs(net.x[p] - cx) > r || Math.abs(net.y[p] - cy) > r) continue;
    const { lat, lon } = net.proj.toLatLon(net.x[p], net.y[p]), c = squareOf(lat, lon);
    if (!cells.has(c.key)) cells.set(c.key, []);
    cells.get(c.key).push({ point: p, lat, lon, off: c.off });
  }
  const out = [];
  for (const list of cells.values()) {
    let left = list.sort((a, b) => a.off - b.off || a.lat - b.lat || a.lon - b.lon || a.point - b.point);
    while (left.length) {
      const s = left[0], { dist } = reach(net, s.point, { limitM: SIDE, cross: 'none' });
      out.push({ point: s.point, lat: +s.lat.toFixed(6), lon: +s.lon.toFixed(6) });
      left = left.filter((q) => dist[q.point] === Infinity);
    }
  }
  return out.sort((a, b) => a.lat - b.lat || a.lon - b.lon);
}

// Which square of the globe is this, and how far from its middle?
function squareOf(lat, lon) {
  const row = Math.floor((lat * 110574) / GRID), kx = 111320 * Math.cos((((row + 0.5) * GRID) / 110574) * (Math.PI / 180)), col = Math.floor((lon * kx) / GRID);
  return { key: row + ':' + col, off: Math.round(Math.hypot(lat * 110574 - (row + 0.5) * GRID, lon * kx - (col + 0.5) * GRID) * 100) };
}

function streetPoints(net, pattern) {
  const on = new Uint8Array(net.n), s = net.segments;
  for (let i = 0; i < s.a.length; i++) if (pattern.test(net.ways[s.way[i]].highway)) on[s.a[i]] = on[s.b[i]] = 1;
  return on;
}

// Walk outward from all spots at once; every point belongs to the spot that gets there first.
function nearestSpot(net, spots, cross) {
  const dist = new Float64Array(net.n).fill(Infinity), label = new Int32Array(net.n).fill(-1), done = new Uint8Array(net.n), heap = [];
  const before = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[2] < b[2]);
  const push = (v) => { let i = heap.length; heap.push(v); while (i) { const j = (i - 1) >> 1; if (!before(v, heap[j])) break; heap[i] = heap[j]; i = j; } heap[i] = v; };
  const pop = () => { const top = heap[0], last = heap.pop(), n = heap.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && before(heap[c + 1], heap[c])) c++; if (!before(heap[c], last)) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
  spots.forEach((s, i) => push([0, s.point, i]));
  while (heap.length) {
    const [d, p, i] = pop();
    if (done[p]) continue;
    done[p] = 1; dist[p] = d; label[p] = i;
    const go = (q, w) => { if (!done[q] && d + w <= NEAR) push([d + w, q, i]); };
    for (let e = net.head[p]; e < net.head[p + 1]; e++) go(net.to[e], net.len[e]);
    const r = net.roadAt[p];
    if (r >= 0 && mayCross(cross, net.roads[r].control)) for (let c = net.first[r]; c < net.first[r] + net.roads[r].arms.length; c++) if (c !== p) go(c, ROAD_WIDTH);
  }
  const street = new Float64Array(spots.length), s = net.segments;
  for (let i = 0; i < s.a.length; i++) if (label[s.a[i]] >= 0 && LIVED_IN.test(net.ways[s.way[i]].highway)) street[label[s.a[i]]] += Math.hypot(net.x[s.a[i]] - net.x[s.b[i]], net.y[s.a[i]] - net.y[s.b[i]]) * (s.side[i] ? 0.5 : 1);
  return { dist, label, street };
}
