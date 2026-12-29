// The child's world as a shape on the ground: every spot within `pad` metres of a street they can reach, on their own side of the fast roads.
// Used for the alarm area, for export to other apps and for the soft shape on the map.
import { segmentsCross } from './geo.js';
import { segmentGrid } from './grid.js';
import { barriersOf } from './network.js';

export function areaOf(world, { pad = 25, step = 5 } = {}) {
  const { net, streets } = world; if (!streets.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of streets) { x0 = Math.min(x0, s.ax, s.bx); x1 = Math.max(x1, s.ax, s.bx); y0 = Math.min(y0, s.ay, s.by); y1 = Math.max(y1, s.ay, s.by); }
  x0 -= pad + 2 * step; y0 -= pad + 2 * step; const w = Math.ceil((x1 + pad + 2 * step - x0) / step), h = Math.ceil((y1 + pad + 2 * step - y0) / step), on = new Uint8Array(w * h), walls = barriersOf(net);
  for (const s of streets) {
    const dx = s.bx - s.ax, dy = s.by - s.ay, L2 = dx * dx + dy * dy || 1;
    const i0 = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - pad - x0) / step)), i1 = Math.min(w - 1, Math.ceil((Math.max(s.ax, s.bx) + pad - x0) / step)), j0 = Math.max(0, Math.floor((Math.min(s.ay, s.by) - pad - y0) / step)), j1 = Math.min(h - 1, Math.ceil((Math.max(s.ay, s.by) + pad - y0) / step));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (on[j * w + i]) continue;
      const x = x0 + i * step, y = y0 + j * step, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / L2)), px = s.ax + t * dx, py = s.ay + t * dy;
      if ((x - px) ** 2 + (y - py) ** 2 > pad * pad) continue;
      if (s.side) { if (Math.sign(dx * (y - s.ay) - dy * (x - s.ax)) !== s.side) continue; }         // a pavement: only its own side of the road
      // nudge the start off the street line so that touching the line itself is not mistaken for crossing it
      const nx = px + (x - px) * 0.02, ny = py + (y - py) * 0.02;
      if (walls.along(x, y, nx, ny).some((b) => segmentsCross(x, y, nx, ny, b[0], b[1], b[2], b[3]))) continue;
      on[j * w + i] = 1;
    }
  }
  return { x0, y0, step, w, h, on, hectares: (on.reduce((a, b) => a + b, 0) * step * step) / 10000, rings: outline(on, w, h).map((r) => r.map(([i, j]) => [x0 + (i - 0.5) * step, y0 + (j - 0.5) * step])), contains: (x, y) => { const i = Math.round((x - x0) / step), j = Math.round((y - y0) / step); return i >= 0 && j >= 0 && i < w && j < h && !!on[j * w + i]; } };
}

// Walks around the filled squares. Outer rings run anticlockwise, holes clockwise.
function outline(on, w, h) {
  const at = (i, j) => i >= 0 && j >= 0 && i < w && j < h && on[j * w + i], next = new Map(), put = (a, b) => { const k = a.join(); if (!next.has(k)) next.set(k, []); next.get(k).push(b); };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (!at(i, j)) continue; if (!at(i, j - 1)) put([i, j], [i + 1, j]); if (!at(i + 1, j)) put([i + 1, j], [i + 1, j + 1]); if (!at(i, j + 1)) put([i + 1, j + 1], [i, j + 1]); if (!at(i - 1, j)) put([i, j + 1], [i, j]); }
  const rings = [];
  for (const [k] of next) {
    while (next.get(k)?.length) {
      const start = k.split(',').map(Number), ring = [start]; let cur = start;
      for (;;) { const list = next.get(cur.join()); if (!list || !list.length) break; const to = list.pop(); if (to[0] === start[0] && to[1] === start[1]) break; ring.push(to); cur = to; }
      const slim = ring.filter((p, i) => { const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length]; return (b[0] - a[0]) * (p[1] - a[1]) !== (b[1] - a[1]) * (p[0] - a[0]); });
      if (slim.length > 3) rings.push(slim);
    }
  }
  return rings;
}

export function toGeoJSON(world, area, name = 'My Little World') {
  const ll = ([x, y]) => { const p = world.net.proj.toLatLon(x, y); return [+p.lon.toFixed(6), +p.lat.toFixed(6)]; }, size = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const outer = area.rings.filter((r) => size(r) > 0).sort((a, b) => size(b) - size(a)).map((r) => [r]);
  return { type: 'FeatureCollection', features: outer.map(([r], i) => ({ type: 'Feature', properties: { name: i ? `${name} ${i + 1}` : name, source: '© OpenStreetMap contributors, ODbL' }, geometry: { type: 'Polygon', coordinates: [[...r, r[0]].map(ll)] } })) };
}
