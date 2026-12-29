// What lies between the streets: grass, parks, woods, water, pitches, school grounds.
// Turns raw map data into flat shapes in metres. No page and no canvas here, so it can be tested on its own.
import { pointInRing } from '../engine/geo.js';

export const GROUND = ['grass', 'park', 'wood', 'school', 'square', 'sand', 'play', 'pitch', 'water'];      // painted in this order
const GREEN = /^(garden|common|recreation_ground|dog_park|village_green|cemetery|allotments)$/, WATERWAYS = { river: 9, canal: 8, stream: 2.5 };

export function groundKind(t = {}) {
  const { leisure: l = '', landuse: u = '', natural: n = '', amenity: a = '', waterway: w = '' } = t;
  if (n === 'water' || n === 'bay' || w === 'riverbank' || w === 'dock' || u === 'basin' || u === 'reservoir' || l === 'swimming_pool') return 'water';
  if (l === 'playground') return 'play';
  if (l === 'pitch') return 'pitch';
  if (a === 'school' || a === 'kindergarten' || a === 'childcare') return 'school';
  if (n === 'beach' || n === 'sand' || n === 'shingle') return 'sand';
  if (u === 'forest' || n === 'wood' || n === 'scrub') return 'wood';
  if (l === 'park' || GREEN.test(l) || GREEN.test(u)) return 'park';
  if (u === 'grass' || u === 'meadow' || l === 'nature_reserve' || /^(grassland|heath|wetland)$/.test(n)) return 'grass';
  if (t.place === 'square' || (t.area === 'yes' && /^(pedestrian|footway)$/.test(t.highway || ''))) return 'square';
  return null;
}

// → { areas: [{ kind, id, name, sport, rings:[[[x,y]]], box, size }], rivers: [{ line, width, name }] }; big shapes come first
export function groundOf(osm, proj) {
  const nodes = new Map(), ways = new Map(), areas = [], rivers = [];
  for (const e of osm.elements) if (e.type === 'node') nodes.set(e.id, e); else if (e.type === 'way') ways.set(e.id, e);
  const line = (ids) => ids.map((id) => nodes.get(id)).filter(Boolean).map((n) => proj.toXY(n.lat, n.lon));
  const add = (kind, e, rings) => {
    rings = rings.filter((r) => r.length > 2); if (!rings.length) return;
    const box = boxOf(rings), t = e.tags; areas.push({ kind, id: e.type[0] + e.id, name: t.name || '', sport: t.sport || '', rings, box, size: rings.reduce((s, r) => s + sizeOf(r), 0) });
  };
  for (const e of osm.elements) {
    if (!e.tags || e.type === 'node') continue;
    const t = e.tags, kind = groundKind(t);
    if (e.type === 'relation') { if (kind) add(kind, e, joinRings(e.members || [], ways).map(line)); continue; }
    if (!e.nodes) continue;
    if (WATERWAYS[t.waterway] && !hidden(t)) rivers.push({ line: line(e.nodes), width: WATERWAYS[t.waterway], name: t.name || '' });
    else if (kind && !hidden(t) && e.nodes.length > 3 && e.nodes[0] === e.nodes.at(-1)) add(kind, e, [line(e.nodes.slice(1))]);
  }
  areas.sort((a, b) => GROUND.indexOf(a.kind) - GROUND.indexOf(b.kind) || b.size - a.size);
  return { areas, rivers: rivers.filter((r) => r.line.length > 1) };
}
const hidden = (t) => t.tunnel === 'yes' || t.tunnel === 'culvert' || +t.layer < 0;

// A lake can be drawn as many short shore lines. This joins them end to end.
export function joinRings(members, ways) {
  const open = members.map((m) => ways.get(m.ref)?.nodes?.slice()).filter((n) => n && n.length > 1), rings = [];
  while (open.length) {
    let ring = open.shift();
    for (let i = 0; ring[0] !== ring.at(-1) && i < open.length; i++) {
      const o = open[i], end = ring.at(-1);
      if (o[0] !== end && o.at(-1) !== end) continue;
      ring = ring.concat((o[0] === end ? o : o.reverse()).slice(1)); open.splice(i, 1); i = -1;
    }
    rings.push(ring);
  }
  return rings;
}

export const boxOf = (rings) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const r of rings) for (const [x, y] of r) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; } return b; };
export const sizeOf = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
export const insideArea = (x, y, a) => x >= a.box[0] && x <= a.box[2] && y >= a.box[1] && y <= a.box[3] && a.rings.reduce((n, r) => n + pointInRing(x, y, r), 0) % 2 === 1;

// Toy trees for woods and parks: close together in a wood, a few in a park, always the same ones, never on a pitch or in a pond.
export function treesOf(areas, max = 6000) {
  const out = [], bare = areas.filter((a) => /water|pitch|play|sand|school|square/.test(a.kind));
  for (const a of areas) {
    const gap = a.kind === 'wood' ? 13 : a.kind === 'park' ? 34 : 0; if (!gap) continue;
    const [x0, y0, x1, y1] = a.box, near = bare.filter((b) => b.box[0] < x1 && b.box[2] > x0 && b.box[1] < y1 && b.box[3] > y0);
    for (let i = Math.floor(x0 / gap); i * gap < x1; i++) for (let j = Math.floor(y0 / gap); j * gap < y1; j++) {
      if (out.length >= max) return out;
      const p = chance(i, j, 1), q = chance(i, j, 2), x = (i + 0.15 + 0.7 * p) * gap, y = (j + 0.15 + 0.7 * q) * gap;
      if (insideArea(x, y, a) && !near.some((b) => insideArea(x, y, b))) out.push({ x, y, r: (a.kind === 'wood' ? 4.2 : 4) + 2.4 * chance(i, j, 3), wood: a.kind === 'wood' });
    }
  }
  return out;
}
// The same "random" number for the same spot, every time.
export const chance = (i, j, k = 0) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// A pitch from above: its middle, direction and size, for drawing the white lines.
export function pitchFrame(ring) {
  let best = [0, 1, 0]; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > best[0]) best = [d, (q[0] - p[0]) / d, (q[1] - p[1]) / d]; });
  const [, ux, uy] = best; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (const [x, y] of ring) { const a = x * ux + y * uy, b = y * ux - x * uy; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  const a = (a0 + a1) / 2, b = (b0 + b1) / 2, long = a1 - a0, wide = b1 - b0, turn = long < wide;
  return { x: a * ux - b * uy, y: a * uy + b * ux, ux: turn ? -uy : ux, uy: turn ? ux : uy, long: Math.max(long, wide), wide: Math.min(long, wide), full: sizeOf(ring) / (long * wide || 1) };
}

// How far the map data reaches: a circle in which streets are complete. Beyond it the drawing fades to blank paper.
export function reachOf(osm, net) {
  if (osm?.radius) { const c = osm.centre ? net.proj.toXY(osm.centre.lat, osm.centre.lon) : [0, 0]; return { x: c[0], y: c[1], r: osm.radius }; }
  const d = []; for (const w of net.ways) for (let i = 0; i < w.line.length; i += 3) d.push(Math.hypot(w.line[i][0], w.line[i][1]));
  d.sort((a, b) => a - b);
  return { x: 0, y: 0, r: d.length ? Math.max(300, d[Math.floor(d.length * 0.9)] / 0.95) : 1000 };
}
