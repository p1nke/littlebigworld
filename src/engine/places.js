// Finds the places a child cares about, and whether this child can walk to them.
import { pointsOf, lineCrossesBarrier } from './network.js';
import { pointInRing, angleOf } from './geo.js';

export const KINDS = ['playground', 'park', 'pitch', 'kindergarten', 'primary', 'school', 'library', 'ice_cream', 'shop', 'water_play', 'toilets'];

export function kindOf(t = {}) {
  if (t.access === 'private' || t.access === 'no') return null;
  if (t.leisure === 'playground') return 'playground';
  if (t.amenity === 'kindergarten' || t.amenity === 'childcare') return 'kindergarten';
  if (t.amenity === 'school') return schoolKind(t);
  if (t.amenity === 'library' || t.amenity === 'toy_library') return 'library';
  if (t.amenity === 'ice_cream') return 'ice_cream';
  if (t.amenity === 'toilets') return 'toilets';
  if (t.leisure === 'park' || t.leisure === 'garden' && t.access === 'yes' || t.landuse === 'village_green' || t.leisure === 'recreation_ground' || t.landuse === 'recreation_ground') return 'park';
  if (t.leisure === 'pitch') return 'pitch';
  if (t.shop === 'kiosk' || t.shop === 'convenience' || t.shop === 'bakery' || t.shop === 'supermarket' || t.shop === 'confectionery') return 'shop';
  if (t.leisure === 'swimming_area' || t.leisure === 'bathing_place' || t.natural === 'beach') return 'water_play';
  return null;
}
export function schoolKind(t) {
  const lvl = String(t['isced:level'] || '');
  if (/(^|[;,\s-])1([;,\s-]|$)/.test(lvl) || t.school === 'primary' || t['school:FR'] === 'élémentaire' || t['school:FR'] === 'primaire') return 'primary';
  if (lvl && !/1/.test(lvl)) return 'school';
  if (/grundschule|primary|elementary|basisschool|alakoulu|ala-aste|lågstadie|école (primaire|élémentaire)|volksschule/i.test(t.name || '')) return 'primary';
  return 'school';
}

export function findPlaces(osm, net) {
  const nodes = new Map(), ways = new Map(), out = [];
  for (const e of osm.elements) if (e.type === 'node') nodes.set(e.id, e); else if (e.type === 'way') ways.set(e.id, e);
  const ringOf = (w) => (w.nodes || []).map((id) => nodes.get(id)).filter(Boolean).map((n) => net.proj.toXY(n.lat, n.lon));
  for (const e of osm.elements) {
    const kind = kindOf(e.tags); if (!kind) continue;
    let ring = null, x, y;
    if (e.type === 'node') [x, y] = net.proj.toXY(e.lat, e.lon);
    else {
      if (e.type === 'way') ring = ringOf(e); else for (const m of e.members || []) if (m.role !== 'inner' && ways.has(m.ref)) { const r = ringOf(ways.get(m.ref)); if (!ring || r.length > ring.length) ring = r; }
      if (!ring || ring.length < 3) continue;
      x = ring.reduce((s, p) => s + p[0], 0) / ring.length; y = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    }
    out.push({ id: e.type[0] + e.id, kind, name: (e.tags && e.tags.name) || '', x, y, ring, ...net.proj.toLatLon(x, y) });
  }
  return out;
}

// Can someone at network point p step straight over to the spot (x, y)? Not across a fast road, a motorway or a railway.
// All corners of a fast-road point share one position, so only the corner that faces the spot counts, not the ones over the road.
export function canStep(net, p, x, y) {
  const r = net.roadAt[p];
  if (r >= 0 && net.cornerFacing(r, angleOf(net.x[p], net.y[p], x, y)) !== p) return false;
  return !lineCrossesBarrier(net, x, y, net.x[p], net.y[p], r);
}

// Spots a little way inside an outline, all around it. Outlines are often drawn up to the middle of the road, or over it,
// so a spot on the line itself does not say which side of the road the place is on. Spots inside do.
export function spotsInside(ring) {
  const size = ring.reduce((s, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return s + x * v - u * y; }, 0), turn = size < 0 ? -1 : 1, spots = [];
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length], L = Math.hypot(bx - ax, by - ay); if (L < 0.5) continue;
    const nx = (-(by - ay) / L) * turn, ny = ((bx - ax) / L) * turn, n = Math.max(1, Math.round(L / 12));
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * (k + 0.5)) / n, y = ay + ((by - ay) * (k + 0.5)) / n, deep = [8, 5, 3, 1.5, 0.7].find((d) => pointInRing(x + nx * d, y + ny * d, ring) && pointInRing(x + (nx * d) / 2, y + (ny * d) / 2, ring));
      if (deep) spots.push([x + nx * deep, y + ny * deep, deep]);
    }
  }
  const most = Math.max(...spots.map((s) => s[2]));
  return spots.filter((s) => s[2] >= most / 2);      // slivers, for example the bit drawn over the road, say nothing about the place
}

// Which network points count as "at the gate" of each place: near it, with no fast road in between.
export function gatesOf(net, place) {
  const pts = pointsOf(net), at = new Set(), ring = place.ring && place.ring.length > 2 ? place.ring : null, spots = ring ? spotsInside(ring) : [[place.x, place.y, 0]];
  const from = (list, r) => { for (const [x, y, deep] of list) for (const [, p] of pts.near(x, y, r + deep)) if (!at.has(p) && canStep(net, p, x, y)) at.add(p); };
  from(spots, ring ? 30 : 60);
  if (!at.size) from([[place.x, place.y, 0]], 60);
  if (ring) { const xs = ring.map((q) => q[0]), ys = ring.map((q) => q[1]), R = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 5; for (const [, p] of pts.near(place.x, place.y, R)) if (net.roadAt[p] < 0 && !at.has(p) && spots.some(([x, y]) => Math.hypot(x - net.x[p], y - net.y[p]) > 8) && pointInRing(net.x[p], net.y[p], ring) && deepInside(net.x[p], net.y[p], ring)) at.add(p); }
  return [...at];
}
// Inside the outline and at least 5 m from its edge.
const deepInside = (x, y, ring) => ring.every(([ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - t * dx, y - ay - t * dy) >= 5; });

// status: 'inside' (can walk there), 'cut-off' (near enough, but a fast road is in the way), 'far'
export function placesIn(world, places) {
  const { net, dist, distIfSafe } = world;
  return places.map((p) => {
    const gates = p.gates || (p.gates = gatesOf(net, p)); let m = Infinity, s = Infinity;
    for (const g of gates) { if (dist[g] < m) m = dist[g]; if (distIfSafe[g] < s) s = distIfSafe[g]; }
    return { ...p, status: m < Infinity ? 'inside' : s < Infinity ? 'cut-off' : 'far', metres: m < Infinity ? Math.round(m) : s < Infinity ? Math.round(s) : null };
  }).sort((a, b) => (a.metres ?? 1e9) - (b.metres ?? 1e9));
}
