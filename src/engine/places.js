// Finds the places a child cares about, and whether this child can walk to them.
import { pointsOf, lineCrossesBarrier } from './network.js';
import { pointInRing, angleOf, segmentsCross } from './geo.js';
import { segmentGrid } from './grid.js';
import { schoolLevel } from './schools.js';

export const KINDS = ['playground', 'park', 'pitch', 'kindergarten', 'primary', 'school', 'library', 'ice_cream', 'shop', 'water_play', 'toilets'];
const SCHOOLS = new Set(['kindergarten', 'primary', 'school']);                    // usually fenced, so a mapped gate decides
const SHOPS = new Set(['kiosk', 'convenience', 'bakery', 'supermarket', 'confectionery', 'pastry']);

export function kindOf(t = {}, where = null) {
  if (t.amenity === 'kindergarten' || t.amenity === 'childcare' || t.amenity === 'school') return kindOfLevel(schoolLevel(t, where));   // school grounds are often marked private; they still count
  if (/^(private|no|customers|members)$/.test(t.access || '')) return null;
  if (t.leisure === 'playground') return t.indoor === 'yes' ? null : 'playground';
  if (t.amenity === 'library' || t.amenity === 'toy_library') return 'library';
  if (t.amenity === 'ice_cream' || t.shop === 'ice_cream') return 'ice_cream';
  if (t.amenity === 'toilets') return 'toilets';
  if (t.leisure === 'park' || t.leisure === 'common' || (t.leisure === 'garden' && t.access === 'yes') || t.leisure === 'recreation_ground' || t.landuse === 'village_green' || t.landuse === 'recreation_ground') return 'park';
  if (t.leisure === 'pitch') return 'pitch';
  if (SHOPS.has(t.shop)) return 'shop';
  if (t.leisure === 'swimming_area' || t.leisure === 'bathing_place' || t.natural === 'beach') return 'water_play';
  return null;
}
const kindOfLevel = (level) => (level === 'unknown' || level === 'older' ? 'school' : level);

export function findPlaces(osm, net) {
  const nodes = new Map(), ways = new Map(), found = [];
  for (const e of osm.elements) if (e.type === 'node') { if (!nodes.get(e.id)?.tags) nodes.set(e.id, e); } else if (e.type === 'way') ways.set(e.id, e);
  const xy = (id) => { const n = nodes.get(id); return n && net.proj.toXY(n.lat, n.lon); };
  for (const e of osm.elements) {
    const t = e.tags; if (!t) continue;
    const kind = kindOf(t, net.proj.origin); if (!kind) continue;
    const p = { id: e.type[0] + e.id, kind, name: t.name || '', x: 0, y: 0, ring: null };
    if (SCHOOLS.has(kind) && kind === 'school') p.level = schoolLevel(t, net.proj.origin);        // 'older' or 'unknown'
    if (e.type === 'node') [p.x, p.y] = net.proj.toXY(e.lat, e.lon);
    else {
      const ids = e.type === 'way' ? e.nodes || [] : longestLoop((e.members || []).filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => ways.get(m.ref)?.nodes).filter(Boolean));
      p.ring = ids.map(xy).filter(Boolean);
      if (p.ring.length > 1 && ids[0] === ids[ids.length - 1]) p.ring.pop();
      if (p.ring.length < 3) continue;
      p.entrances = ids.filter((id) => isEntrance(nodes.get(id)?.tags)).map(xy);
      [p.x, p.y] = middle(p.ring);
    }
    found.push(p);
  }
  const water = waterLines(osm, xy), out = mergeDoubles(found, net);
  for (const p of out) { Object.assign(p, net.proj.toLatLon(p.x, p.y)); if (p.kind !== 'water_play') hide(p, 'water', water); }
  return out;
}

const hide = (o, key, value) => Object.defineProperty(o, key, { value, writable: true, configurable: true });     // kept, but not copied or saved along

const isEntrance = (t) => !!t && !/^(private|no)$/.test(t.access || '') && (/^(gate|entrance|kissing_gate|wicket_gate|swing_gate|turnstile)$/.test(t.barrier || '') || (!!t.entrance && !/^(exit|service|emergency|garage|no)$/.test(t.entrance)));

// Outlines of big areas come in pieces. Joins them end to end and gives the longest closed loop.
function longestLoop(pieces) {
  const left = pieces.map((p) => p.slice()); let best = [];
  while (left.length) {
    const loop = left.pop();
    for (let more = true; more && loop[0] !== loop[loop.length - 1];) {
      const end = loop[loop.length - 1], i = left.findIndex((p) => p[0] === end || p[p.length - 1] === end); more = i >= 0;
      if (more) { const [p] = left.splice(i, 1); if (p[0] !== end) p.reverse(); loop.push(...p.slice(1)); }
    }
    if (loop.length > best.length) best = loop;
  }
  return best;
}

const areaOfRing = (r) => r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0) / 2;
// The balance point, or for a bent shape where that falls outside, a spot just inside the outline.
function middle(ring) {
  let cx = 0, cy = 0; const [x0, y0] = ring[0], size = areaOfRing(ring);
  if (Math.abs(size) < 1) return ring[0];
  ring.forEach(([x, y], i) => { const [u, v] = ring[(i + 1) % ring.length], c = (x - x0) * (v - y0) - (u - x0) * (y - y0); cx += (x + u - 2 * x0) * c; cy += (y + v - 2 * y0) * c; });
  const m = [x0 + cx / (6 * size), y0 + cy / (6 * size)];
  return pointInRing(...m, ring) ? m : spotsInside(ring)[0]?.slice(0, 2) || ring[0];
}
function toRing(x, y, ring) {     // metres to an outline, 0 inside it
  if (pointInRing(x, y, ring)) return 0;
  let best = Infinity;
  ring.forEach(([ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy)); });
  return best;
}

// The same place is often mapped twice: a point and an area, a school and its building. Named neighbours with different names stay apart.
function mergeDoubles(list, net) {
  const family = (p) => (p.kind === 'primary' ? 'school' : p.kind), size = (p) => (p.ring ? Math.abs(areaOfRing(p.ring)) : 0), kept = new Map();
  const same = (a, b) => { const [m, n] = [a.name.toLowerCase(), b.name.toLowerCase()]; return !m || !n || m.includes(n) || n.includes(m); };
  for (const p of list.map((q) => [size(q), q]).sort((a, b) => b[0] - a[0]).map((q) => q[1])) {
    const mine = kept.get(family(p)) || [], reachM = Math.sqrt(size(p));
    const twin = mine.find((k) => {
      if (!same(p, k)) return false;
      const far = Math.hypot(p.x - k.x, p.y - k.y), named = p.name && p.name === k.name; if (far > 150 + k.reachM + reachM) return false;
      if (k.ring && pointInRing(p.x, p.y, k.ring)) return true;
      const gap = k.ring ? (p.ring ? Math.min(...p.ring.map((q) => toRing(...q, k.ring))) : toRing(p.x, p.y, k.ring)) : far;
      if (gap > (named ? 120 : 15) || !(named || k.ring || p.kind === 'pitch' || p.kind === 'playground')) return false;
      return !lineCrossesBarrier(net, p.x, p.y, k.x, k.y);
    });
    if (!twin) { hide(p, 'reachM', reachM); mine.push(p); kept.set(family(p), mine); continue; }
    twin.name ||= p.name;
    if (p.kind === 'primary') { twin.kind = 'primary'; delete twin.level; } else if (p.level === 'older' && twin.level) twin.level = 'older';
    if (p.entrances?.length) twin.entrances = [...(twin.entrances || []), ...p.entrances];
  }
  return [...kept.values()].flat();
}

// Rivers, canals and shores, so that a playground across the canal is not "at" the street on this side.
function waterLines(osm, xy) {
  const segs = [];
  for (const e of osm.elements) {
    const t = e.tags; if (e.type !== 'way' || !t || !e.nodes || t.tunnel || +t.layer < 0) continue;
    if (!/^(river|canal|riverbank|dock)$/.test(t.waterway || '') && t.natural !== 'water') continue;
    const line = e.nodes.map(xy).filter(Boolean); for (let i = 1; i < line.length; i++) segs.push([...line[i - 1], ...line[i]]);
  }
  return segs.length ? segmentGrid(segs) : null;
}

// Can someone at network point p step straight over to the spot (x, y)? Not across a fast road, a motorway or a railway.
// All corners of a fast-road point share one position, so only the corner that faces the spot counts, not the ones over the road.
export function canStep(net, p, x, y) {
  const r = net.roadAt[p];
  if (r >= 0 && net.cornerFacing(r, angleOf(net.x[p], net.y[p], x, y)) !== p) return false;
  return !lineCrossesBarrier(net, x, y, net.x[p], net.y[p], r);
}
const overWater = (water, ax, ay, bx, by) => !!water && water.along(ax, ay, bx, by).some((s) => segmentsCross(ax, ay, bx, by, s[0], s[1], s[2], s[3]));

// Spots a little way inside an outline, all around it: [x, y, metres from the edge]. Outlines are often drawn up to the middle of the road,
// or over it, so a spot on the line itself does not say which side of the road the place is on. Spots inside do.
export function spotsInside(ring) {
  const turn = areaOfRing(ring) < 0 ? -1 : 1, spots = [];
  ring.forEach(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length], L = Math.hypot(bx - ax, by - ay); if (L < 0.5) return;
    const nx = (-(by - ay) / L) * turn, ny = ((bx - ax) / L) * turn, n = Math.max(1, Math.round(L / 12));
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * (k + 0.5)) / n, y = ay + ((by - ay) * (k + 0.5)) / n, deep = [8, 5, 3, 1.5, 0.7].find((d) => pointInRing(x + nx * d, y + ny * d, ring) && pointInRing(x + (nx * d) / 2, y + (ny * d) / 2, ring));
      if (deep) spots.push([x + nx * deep, y + ny * deep, deep]);
    }
  });
  const most = Math.max(...spots.map((s) => s[2]));
  return spots.filter((s) => s[2] >= most / 2);      // slivers, for example the bit drawn over the road, say nothing about the place
}

// Which network points count as "at the gate" of a place? Mapped gates and entrances if there are any, else what is close to the outline.
export function gatesOf(net, place) {
  const pts = pointsOf(net), at = new Set(), ring = place.ring;
  const from = (spots, r) => { for (const [x, y, deep = 0] of spots) for (const [, p] of pts.near(x, y, r + deep)) if (!at.has(p) && canStep(net, p, x, y) && !overWater(place.water, x, y, net.x[p], net.y[p])) at.add(p); return at.size > 0; };
  if (!ring) {       // a point: the nearest street, and others hardly further
    const near = pts.near(place.x, place.y, 60).filter(([, p]) => canStep(net, p, place.x, place.y) && !overWater(place.water, place.x, place.y, net.x[p], net.y[p]));
    return near.filter(([d]) => d <= near[0][0] + 20).map(([, p]) => p);
  }
  const inner = spotsInside(ring);
  if (SCHOOLS.has(place.kind) && place.entrances?.length) {
    // the spot just inside each gate tells its side of the road
    const spots = place.entrances.map(([x, y]) => { const s = inner.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? b : a), inner[0]); return s ? [x + (s[0] - x) * Math.min(1, 3 / (Math.hypot(s[0] - x, s[1] - y) || 1)), y + (s[1] - y) * Math.min(1, 3 / (Math.hypot(s[0] - x, s[1] - y) || 1)), 3] : [x, y, 0]; });
    if (from(spots, 15)) return [...at];
  }
  const xs = ring.map((q) => q[0]), ys = ring.map((q) => q[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  // paths in the middle of it count, at least 5 m from the edge
  for (const [, p] of pts.near(cx, cy, Math.hypot(Math.max(...xs) - cx, Math.max(...ys) - cy))) if (net.roadAt[p] < 0 && pointInRing(net.x[p], net.y[p], ring) && ring.every((a, i) => toRing(net.x[p], net.y[p], [a, ring[(i + 1) % ring.length]]) >= 5)) at.add(p);
  if (!from(inner, SCHOOLS.has(place.kind) ? 15 : 25)) from(inner, 30) || from(inner, 60);
  return [...at];
}

// The gates of a place in this network, worked out once. Point numbers belong to one network, so another network asks again.
export function gateList(net, p) {
  if (p.gatesFor !== net) { p.gates = gatesOf(net, p); hide(p, 'gatesFor', net); }
  return p.gates;
}

// status: 'inside' (can walk there), 'cut-off' (near enough, but a fast road is in the way), 'far'
export function placesIn(world, places) {
  const { net, dist, distIfSafe, door, options } = world;
  return places.map((p) => {
    const near = Math.hypot(p.x - door.x, p.y - door.y) - (p.ring ? Math.max(...p.ring.map((q) => Math.hypot(q[0] - p.x, q[1] - p.y))) : 0) <= options.limitM + 60;
    let m = Infinity, s = Infinity;
    if (near) for (const g of gateList(net, p)) { if (dist[g] < m) m = dist[g]; if (distIfSafe[g] < s) s = distIfSafe[g]; }
    const { gates, ...rest } = p, out = { ...rest, status: m < Infinity ? 'inside' : s < Infinity ? 'cut-off' : 'far', metres: m < Infinity ? Math.round(m) : s < Infinity ? Math.round(s) : null };
    hide(out, 'water', p.water); out.gates = near ? gates : []; if (near) hide(out, 'gatesFor', net);
    return out;
  }).sort((a, b) => (a.metres ?? 1e9) - (b.metres ?? 1e9));
}
