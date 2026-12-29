// The child's world as a shape on the ground: every spot within `pad` metres of a street they can reach, on their own side of the fast roads,
// and the parks, playgrounds and school grounds they can walk to. Used for the alarm area, for export and for the soft shape on the map.
import { segmentsCross, pointInRing } from './geo.js';
import { barriersOf } from './network.js';

const GROUNDS = new Set(['park', 'playground', 'pitch', 'kindergarten', 'primary', 'school']), DEEP = 150;      // a big park counts up to this many metres from its paths

export function areaOf(world, { pad = 25, step = 5, places = true } = {}) {
  const { net, streets, home, door } = world, walls = barriersOf(net); if (!streets.length) return null;
  const grounds = places ? (world.places || []).filter((p) => p.ring && p.status === 'inside' && GROUNDS.has(p.kind)) : [];
  const lines = [{ ax: home.x, ay: home.y, bx: door.x, by: door.y, side: 0 }, ...streets], xs = [], ys = [];      // also the way from the front door to the street
  for (const s of lines) { xs.push(s.ax, s.bx); ys.push(s.ay, s.by); }
  const [sx0, sx1] = ends(xs), [sy0, sy1] = ends(ys), x0 = sx0 - DEEP, y0 = sy0 - DEEP, w = Math.ceil((sx1 + DEEP - x0) / step), h = Math.ceil((sy1 + DEEP - y0) / step), on = new Uint8Array(w * h);
  const blocked = (list, ax, ay, bx, by) => list.some((b) => segmentsCross(ax, ay, bx, by, b[0], b[1], b[2], b[3]));
  for (const s of lines) {
    const dx = s.bx - s.ax, dy = s.by - s.ay, L2 = dx * dx + dy * dy || 1, L = Math.sqrt(L2), e = Math.min(0.5, 0.5 / L), off = (s.side || 0) / L / 2;
    const lx = Math.min(s.ax, s.bx) - pad, hx = Math.max(s.ax, s.bx) + pad, ly = Math.min(s.ay, s.by) - pad, hy = Math.max(s.ay, s.by) + pad, near = walls.along(lx, ly, hx, hy);
    for (let j = Math.floor((ly - y0) / step); j <= Math.ceil((hy - y0) / step); j++) for (let i = Math.floor((lx - x0) / step); i <= Math.ceil((hx - x0) / step); i++) {
      if (on[j * w + i]) continue;
      const x = x0 + i * step, y = y0 + j * step, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / L2));
      if ((x - s.ax - t * dx) ** 2 + (y - s.ay - t * dy) ** 2 > pad * pad) continue;
      if (s.side && Math.sign(dx * (y - s.ay) - dy * (x - s.ax)) !== s.side) continue;         // a pavement: only its own side of the road
      // Look from just beside the street, on the child's side of it: a pavement is moved half a metre off the middle of the road, and a street
      // that ends at a fast road is looked at from half a metre before its end. Then every fast road counts, also the one it touches.
      const u = near.length ? Math.max(e, Math.min(1 - e, t)) : 0;
      if (near.length && blocked(near, x, y, s.ax + u * dx - off * dy, s.ay + u * dy + off * dx)) continue;
      on[j * w + i] = 1;
    }
  }
  for (const p of grounds) fillGround(p.ring);
  // the squares are open to each other from here on, so two that touch only at a corner would make a shape that crosses itself
  for (let again = true; again;) { again = false; for (let k = 0; k < on.length - w - 1; k++) { if (on[k] && on[k + w + 1] && !on[k + 1] && !on[k + w]) { on[k + w + 1] = 0; again = true; } else if (!on[k] && !on[k + w + 1] && on[k + 1] && on[k + w]) { on[k + w] = 0; again = true; } } }

  // Fills a park or playground from the squares already reached, never over a fast road.
  function fillGround(ring) {
    const rx = ends(ring.map((q) => q[0])), ry = ends(ring.map((q) => q[1])), near = walls.along(rx[0], ry[0], rx[1], ry[1]), inside = new Set(); let edge = [];
    for (let j = Math.max(1, Math.ceil((ry[0] - y0) / step)); j <= Math.min(h - 2, (ry[1] - y0) / step); j++) for (let i = Math.max(1, Math.ceil((rx[0] - x0) / step)); i <= Math.min(w - 2, (rx[1] - x0) / step); i++) if (pointInRing(x0 + i * step, y0 + j * step, ring)) { const k = j * w + i; inside.add(k); if (on[k]) edge.push(k); }
    for (let n = 0; n < DEEP / step && edge.length; n++) {
      const next = [];
      for (const k of edge) { const x = x0 + (k % w) * step, y = y0 + Math.floor(k / w) * step; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = k + di + dj * w; if (!on[q] && inside.has(q) && !blocked(near, x, y, x + di * step, y + dj * step)) { on[q] = 1; next.push(q); } } }
      edge = next;
    }
  }
  // Is this exact spot inside? Its square may reach over a fast road, so the spot also has to be on the same side as the middle of a filled square.
  const free = (x, y, i, j) => !blocked(walls.along(x, y, x0 + i * step, y0 + j * step), x, y, x0 + i * step, y0 + j * step), sees = (x, y, i, j) => i >= 0 && j >= 0 && i < w && j < h && !!on[j * w + i] && free(x, y, i, j);
  const contains = (x, y) => {
    const i = Math.round((x - x0) / step), j = Math.round((y - y0) / step); if (sees(x, y, i, j)) return true;
    if (Math.abs(x - home.x) < 0.01 && Math.abs(y - home.y) < 0.01) return true;
    if (free(x, y, i, j)) return false;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (sees(x, y, i + a, j + b)) return true;    // its own square belongs to the other side
    return false;
  };
  return { x0, y0, step, w, h, on, hectares: (on.reduce((a, b) => a + b, 0) * step * step) / 10000, rings: outline(on, w, h).map((r) => r.map(([i, j]) => [x0 + (i - 0.5) * step, y0 + (j - 0.5) * step])), contains };
}
const ends = (a) => { let lo = Infinity, hi = -Infinity; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };

// Walks around the filled squares. Outer rings run anticlockwise, holes clockwise.
function outline(on, w, h) {
  const at = (i, j) => i >= 0 && j >= 0 && i < w && j < h && on[j * w + i], W = w + 2, next = new Map(), put = (i, j, a, b) => next.set(i + j * W, a + b * W);     // no corner has two ways on
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (!on[j * w + i]) continue; if (!at(i, j - 1)) put(i, j, i + 1, j); if (!at(i + 1, j)) put(i + 1, j, i + 1, j + 1); if (!at(i, j + 1)) put(i + 1, j + 1, i, j + 1); if (!at(i - 1, j)) put(i, j + 1, i, j); }
  const rings = [];
  while (next.size) {
    const start = next.keys().next().value, ring = [];
    for (let k = start; next.has(k);) { ring.push([k % W, Math.floor(k / W)]); const to = next.get(k); next.delete(k); k = to; }
    rings.push(ring.filter((p, i) => { const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length]; return (b[0] - a[0]) * (p[1] - a[1]) !== (b[1] - a[1]) * (p[0] - a[0]); }));
  }
  return rings;
}

const sizeOf = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

// Every separate piece is a feature, biggest first, with its own holes. Outer rings anticlockwise, holes clockwise, closed, as the format asks.
export function toGeoJSON(world, area, name = 'Little Big World') {
  const ll = ([x, y]) => { const p = world.net.proj.toLatLon(x, y); return [+p.lon.toFixed(6), +p.lat.toFixed(6)]; }, close = (r) => [...r, r[0]].map(ll);
  const outer = area.rings.filter((r) => sizeOf(r) > 0).sort((a, b) => sizeOf(b) - sizeOf(a)).map((r) => [r]);
  for (const hole of area.rings.filter((r) => sizeOf(r) < 0)) {
    // a spot just inside the hole's own edge, so that shared corners do not matter; the smallest piece around it owns it
    const [a, b] = hole, L = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2 + (b[1] - a[1]) / L, y = (a[1] + b[1]) / 2 - (b[0] - a[0]) / L;
    outer.filter(([r]) => pointInRing(x, y, r)).pop()?.push(hole);
  }
  return { type: 'FeatureCollection', features: outer.map((rings, i) => ({ type: 'Feature', properties: { name: i ? `${name} ${i + 1}` : name, source: '© OpenStreetMap contributors, ODbL' }, geometry: { type: 'Polygon', coordinates: rings.map(close) } })) };
}
