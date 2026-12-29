// Things inside the child's world that a map cannot vouch for. Few and useful: one entry per name, nearest first.
import { pointGrid } from './grid.js';
import { lineCrossesBarrier } from './network.js';

const NEAR_WATER = 30, NEAR_RAIL = 25, STEP = 15;      // metres
const WATER = /^(river|canal|dock|riverbank)$/, RAIL = /^(rail|light_rail|narrow_gauge)$/, STREETS = /^(residential|unclassified|road|tertiary|secondary|primary|trunk)(_link)?$/;

export function findChecks(world, osm) {
  if (!world?.ok) return [];
  const { net, streets, door } = world, found = new Map(), xs = [], ys = [], ds = [];
  // One spot on every reached stretch, half a metre to the child's side of a fast road, so that what lies over the road does not count.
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
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n; let best = -1;
        // a track is itself something you cannot cross, so look from a metre before it
        for (const [d, p] of grid.near(x, y, r)) if ((best < 0 || ds[p] < ds[best]) && !lineCrossesBarrier(net, x + (xs[p] - x) / Math.max(d, 1), y + (ys[p] - y) / Math.max(d, 1), xs[p], ys[p])) best = p;
        if (best >= 0) add(kind, name, ds[best], x, y, id);
      }
    }
  };
  if (door.scrap) add('map-gap', '', 0, door.x, door.y);
  const tagsOf = new Map(), nodes = new Map(), wet = new Map();
  for (const e of osm?.elements || []) if (e.type === 'node') nodes.set(e.id, e); else if (e.type === 'way') tagsOf.set(e.id, e.tags || {}); else if (e.tags?.natural === 'water' || e.tags?.waterway === 'riverbank') for (const m of e.members || []) wet.set(m.ref, e.tags.name || '');
  for (const s of streets) {
    const w = net.ways[s.way], t = tagsOf.get(w.id) || {}, m = Math.min(s.da, s.db); if (w.path || !STREETS.test(w.highway)) continue;
    if (!w.speedKnown) add('unsure-speed', w.name || '', m, s.ax, s.ay, w.id);
    if (/^(no|none)$/.test(t.sidewalk || t['sidewalk:both'] || '')) add('no-pavement', w.name || '', m, s.ax, s.ay, w.id);
  }
  for (const e of osm?.elements || []) {
    if (e.type !== 'way' || !e.nodes) continue;
    const t = e.tags || {}, water = WATER.test(t.waterway || '') || t.natural === 'water' || t.natural === 'coastline' || wet.has(e.id), tram = t.railway === 'tram', rail = RAIL.test(t.railway || '');
    if (!(water || tram || rail) || (t.tunnel && t.tunnel !== 'no') || +t.layer < 0 || (!water && ((t.bridge && t.bridge !== 'no') || +t.layer > 0))) continue;      // under or over the street is not beside it
    const line = e.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => net.proj.toXY(n.lat, n.lon));
    if (water) beside('water', line, NEAR_WATER, t.name || wet.get(e.id) || '', e.id); else beside(tram ? 'tram' : 'rail', line, NEAR_RAIL, '', e.id);
  }
  return [...found.values()].sort((a, b) => a.metres - b.metres);
}
