// Finds the places a child cares about, and whether this child can walk to them.
import { pointsOf, lineCrossesBarrier } from './network.js';
import { pointInRing } from './geo.js';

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

// Which network points count as "at the gate" of each place: within 60 m, with no fast road in between.
export function gatesOf(net, place) {
  const pts = pointsOf(net), at = new Set(), spots = place.ring && place.ring.length ? place.ring : [[place.x, place.y]], r = place.ring ? 30 : 60;
  for (const [x, y] of spots) for (const [, p] of pts.near(x, y, r)) if (!at.has(p) && !lineCrossesBarrier(net, x, y, net.x[p], net.y[p], net.roadAt[p])) at.add(p);
  if (!at.size) for (const [, p] of pts.near(place.x, place.y, 60)) if (!lineCrossesBarrier(net, place.x, place.y, net.x[p], net.y[p], net.roadAt[p])) at.add(p);
  if (place.ring) { const xs = place.ring.map((q) => q[0]), ys = place.ring.map((q) => q[1]), R = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 5; for (const [, p] of pts.near(place.x, place.y, R)) if (net.roadAt[p] < 0 && pointInRing(net.x[p], net.y[p], place.ring)) at.add(p); }
  return [...at];
}

// status: 'inside' (can walk there), 'cut-off' (near enough, but a fast road is in the way), 'far'
export function placesIn(world, places) {
  const { net, dist, distIfSafe } = world;
  return places.map((p) => {
    const gates = p.gates || (p.gates = gatesOf(net, p)); let m = Infinity, s = Infinity;
    for (const g of gates) { if (dist[g] < m) m = dist[g]; if (distIfSafe[g] < s) s = distIfSafe[g]; }
    return { ...p, status: m < Infinity ? 'inside' : s < Infinity ? 'cut-off' : 'far', metres: m < Infinity ? Math.round(m) : s < Infinity ? Math.round(s) : null };
  }).sort((a, b) => (a.metres ?? 1e9) - (b.metres ?? 1e9));
}
