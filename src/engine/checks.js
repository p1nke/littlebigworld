// Things inside the child's world that a map cannot vouch for. Few and useful: one entry per name, nearest first.
import { pointGrid } from './grid.js';
import { lineCrossesBarrier } from './network.js';

const NEAR_WATER = 40, NEAR_RAIL = 25, STEP = 20;

export function findChecks(world, osm) {
  if (!world?.ok) return [];
  const { net, streets, door } = world, found = new Map();
  // One spot on every reached stretch, half a metre to the child's side of a fast road, so that what lies over the road does not count.
  const xs = [], ys = [], ds = [];
  for (const s of streets) { const L = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1; xs.push((s.ax + s.bx) / 2 - (s.side * (s.by - s.ay)) / L / 2); ys.push((s.ay + s.by) / 2 + (s.side * (s.bx - s.ax)) / L / 2); ds.push(Math.min(s.da, s.db)); }
  const grid = pointGrid(xs, ys);
  const add = (kind, name, metres, x, y, wayId) => {
    const key = kind + '|' + name, c = found.get(key);
    if (!c) { found.set(key, { kind, name, metres: Math.round(metres), x, y, wayIds: wayId ? [wayId] : [] }); return; }
    if (wayId && !c.wayIds.includes(wayId)) c.wayIds.push(wayId);
    if (metres < c.metres) { c.metres = Math.round(metres); c.x = x; c.y = y; }
  };
  const beside = (kind, line, r, name, id) => {
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1], [bx, by] = line[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / STEP) || 1;
      for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n; for (const [, p] of grid.near(x, y, r)) if (!lineCrossesBarrier(net, x, y, xs[p], ys[p])) add(kind, name, ds[p], x, y, id); }
    }
  };
  if (door.scrap) add('map-gap', '', 0, door.x, door.y);
  for (const s of streets) { const w = net.ways[s.way]; if (!w.path && !w.speedKnown) add('unsure-speed', w.name || '', Math.min(s.da, s.db), s.ax, s.ay, w.id); }
  if (osm) {
    const nodes = new Map(); for (const e of osm.elements) if (e.type === 'node') nodes.set(e.id, e);
    for (const e of osm.elements) {
      const t = e.tags || {}; if (e.type !== 'way' || !e.nodes) continue;
      const water = /^(river|canal|stream|dock|riverbank)$/.test(t.waterway || '') || t.natural === 'water', tram = t.railway === 'tram', rail = /^(rail|light_rail|narrow_gauge)$/.test(t.railway || '');
      if (!(water || tram || rail) || t.tunnel || +t.layer < 0) continue;
      const line = e.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => net.proj.toXY(n.lat, n.lon));
      if (water) beside('water', line, NEAR_WATER, t.name || '', e.id); else beside(tram ? 'tram' : 'rail', line, NEAR_RAIL, '', e.id);
    }
  }
  return [...found.values()].sort((a, b) => a.metres - b.metres);
}
