// "Our deal": which streets a child may walk alone, with a friend, or only with us, and what both sides promise.
// No page in here, only the sums, so all of it can be tested.
import { straightWay } from './explorer.js';
import { piecesOf } from './corrections.js';

// A mark belongs to a whole street (its number on the map) or, after tapping a place, to one short stretch of it (`bit`).
export const LEVELS = ['alone', 'friend', 'us'], PROMISES = ['tell', 'stop', 'cross', 'help', 'first'];
export const emptyDeal = () => ({ marks: {}, off: [], own: '', by: '' });

export function cleanDeal(d) {
  const out = emptyDeal(); if (!d || typeof d !== 'object') return out;
  for (const [id, level] of Object.entries(d.marks || {})) if (/^\d+(:-?\d+){0,3}$/.test(id) && LEVELS.includes(level)) out.marks[id] = level;
  out.off = PROMISES.filter((p) => Array.isArray(d.off) && d.off.includes(p)); out.own = String(d.own || '').slice(0, 90); out.by = /^([01]\d|2[0-3]):[0-5]\d$/.test(d.by) ? d.by : ''; return out;
}

const bit = (id, side, ax, ay, bx, by) => `${id}:${side}:${Math.round(ax + bx)}:${Math.round(ay + by)}`, wayOf = (k) => +k.split(':')[0];
const levelOf = (net, marks, s) => { const id = net.ways[s.way].id; return marks[id] || marks[bit(id, s.side, s.ax, s.ay, s.bx, s.by)]; };

// The streets the child can walk at all: only those can be part of a deal.
const reached = new WeakMap();
export function walkable(world) { if (!reached.has(world)) reached.set(world, new Set(world.streets.map((s) => world.net.ways[s.way].id))); return reached.get(world); }

// Tapping a street marks all of it; tapping it again with the same stamp takes the mark away.
export function markStreet(world, marks, way, level) {
  const can = walkable(world), ids = (way.name ? piecesOf(world.net, way) : [way]).map((w) => w.id).filter((id) => can.has(id)); if (!ids.length) return null;
  const next = Object.fromEntries(Object.entries(marks).filter(([k]) => !k.includes(':') || !ids.includes(wayOf(k)))), off = ids.every((id) => marks[id] === level); for (const id of ids) if (off) delete next[id]; else next[id] = level; return next;
}
// Tapping a place marks the walk there, and only that part of each street. What already has a stricter mark keeps it.
export function markWalk(world, marks, place, level) {
  if (place.status !== 'inside') return null; const { net } = world, points = straightWay(world, place, world.dist)?.points; if (!points) return null;
  const seg = net._pairs || (net._pairs = pairs(net.segments)), next = { ...marks };
  for (let i = 1; i < points.length; i++) { const k = seg.get(key(points[i - 1], points[i])); if (k === undefined) continue;
    const g = net.segments, id = net.ways[g.way[k]].id, b = bit(id, g.side[k], net.x[g.a[k]], net.y[g.a[k]], net.x[g.b[k]], net.y[g.b[k]]); if (LEVELS.indexOf(next[id] || next[b]) < LEVELS.indexOf(level)) { if (next[id]) next[id] = level; else next[b] = level; } }
  return next;
}
const key = (a, b) => (a < b ? a + ':' + b : b + ':' + a), pairs = (s) => { const m = new Map(); for (let i = 0; i < s.a.length; i++) m.set(key(s.a[i], s.b[i]), i); return m; };

// → [{ level, lines: [{ line, side }] }] for the map: only the stretches the child can reach
export function markLines(world, marks) {
  const out = LEVELS.map((level) => ({ level, lines: [] })), open = new Map();       // the two pavements of a fast road take turns in the list, so each has its own open end
  for (const s of world.streets) {
    const k = s.way + ':' + s.side, last = open.get(k), level = levelOf(world.net, marks, s); if (!level) { open.delete(k); continue; }
    const end = last?.line.at(-1);
    if (last && last.level === level && end[0] === s.ax && end[1] === s.ay) { last.line.push([s.bx, s.by]); continue; }
    const l = { level, side: s.side, line: [[s.ax, s.ay], [s.bx, s.by]] }; out[LEVELS.indexOf(level)].lines.push(l); open.set(k, l);
  }
  return out;
}
// → { alone: { names, nameless }, … } for the lists. A street with two kinds of mark is listed under the stricter one.
export function dealLists(world, marks) {
  const ofWay = new Map(), ofName = new Map(), out = Object.fromEntries(LEVELS.map((l) => [l, { names: [], nameless: 0 }])), rank = (l) => LEVELS.indexOf(l);
  for (const s of world.streets) { const l = levelOf(world.net, marks, s); if (l && rank(ofWay.get(s.way)) < rank(l)) ofWay.set(s.way, l); }
  for (const [w, l] of ofWay) { const { name } = world.net.ways[w]; if (!name) out[l].nameless++; else if (rank(ofName.get(name)) < rank(l)) ofName.set(name, l); }
  for (const [name, l] of ofName) out[l].names.push(name); for (const l of LEVELS) out[l].names.sort((a, b) => a.localeCompare(b)); return out;
}
export const isMarked = (world, deal) => world.streets.some((s) => levelOf(world.net, deal.marks, s));
