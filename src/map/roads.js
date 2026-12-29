// Streets, fast roads and railways as lines to draw, name and tap. No page and no canvas here.
import { mayCross } from '../engine/rules.js';
import { spanOf } from '../engine/span.js';

const LANE = /^(service|living_street|pedestrian|track|road)$/;
export const lookOf = (w) => (w.cls === 'slow' ? (w.path ? 'path' : LANE.test(w.highway) ? 'lane' : 'street') : w.cls);

// How wide each kind is drawn, in screen pixels, at `s` pixels per metre. True to life when close, never thinner than it can be seen from far.
const WIDE = { street: [7.5, 2.4], lane: [5, 1.5], path: [2.2, 0.8], fast: [12, 3.6], motorway: [15, 3.8], rail: [5, 1.6] };
export const widthOf = (look, s) => { const [m, least] = WIDE[look]; return m * s + least * Math.max(0, 1 - s / 1.6); };

// Is this way under the ground, or up on a bridge? The network does not say, the map data does.
export function levelsOf(osm) {
  const at = new Map();
  for (const e of osm?.elements || []) {
    if (e.type !== 'way' || !e.tags || !(e.tags.highway || e.tags.railway)) continue;
    const t = e.tags; if ((t.tunnel && t.tunnel !== 'no') || +t.layer < 0) at.set(e.id, -1); else if ((t.bridge && t.bridge !== 'no') || +t.layer > 0) at.set(e.id, 1);
  }
  return at;
}

// Cuts all lines into squares of `size` metres, so that only what is on the screen gets drawn.
// → [{ box, lines: { street: [[x,y,…]…], … } }]
export function chunksOf(ways, levels, size = 320) {
  const chunks = new Map();
  const chunkAt = (x, y) => { const i = Math.floor(x / size), j = Math.floor(y / size), k = i + ':' + j; let c = chunks.get(k); if (!c) chunks.set(k, (c = { box: [i * size - 30, j * size - 30, (i + 1) * size + 30, (j + 1) * size + 30], lines: {} })); return c; };
  for (const w of ways) {
    const level = levels.get(w.id) || 0, look = lookOf(w), slot = look + (level > 0 && w.cls !== 'fast' && w.cls !== 'motorway' ? ':up' : level < 0 ? ':down' : '') + (w.unsure ? ':unsure' : '');
    let last = null, run = null;
    for (let i = 1; i < w.line.length; i++) {
      const a = w.line[i - 1], b = w.line[i], c = chunkAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      if (c !== last) { run = [a]; (c.lines[slot] ||= []).push(run); last = c; }
      run.push(b);
    }
  }
  return [...chunks.values()];
}

const spot = ([x, y]) => Math.round(x * 10) + ':' + Math.round(y * 10);
const turnBetween = (a, b, c, d) => { const t = Math.atan2(d[1] - c[1], d[0] - c[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); return Math.abs(Math.atan2(Math.sin(t), Math.cos(t))); };

// One street is many short ways on the map. This joins the ones with the same name, so a name has room to be written.
export function namedLines(ways) {
  const groups = new Map(), out = [];
  for (const w of ways) { if (!w.name || w.cls === 'rail') continue; const k = (w.cls === 'slow' ? 's|' : 'f|') + w.name, g = groups.get(k); if (g) g.push(w); else groups.set(k, [w]); }
  for (const list of groups.values()) {
    const left = list.map((w) => ({ line: w.line, look: lookOf(w), cls: w.cls })).sort((a, b) => b.line.length - a.line.length), ends = new Map();
    for (const p of left) for (const e of [p.line[0], p.line.at(-1)]) { const k = spot(e); ends.has(k) ? ends.get(k).push(p) : ends.set(k, [p]); }
    for (const first of left) {
      if (first.used) continue;
      first.used = true; let line = first.line;
      for (let side = 0; side < 2; side++) {
        for (;;) {
          const a = line.at(-2), b = line.at(-1); let best = null, turn = 1;
          for (const p of ends.get(spot(b)) || []) { if (p.used) continue; const l = spot(p.line[0]) === spot(b) ? p.line : [...p.line].reverse(), t = turnBetween(a, b, l[0], l[1]); if (t < turn) { turn = t; best = [p, l]; } }
          if (!best) break;
          best[0].used = true; line = line.concat(best[1].slice(1));
        }
        line = [...line].reverse();
      }
      let metres = 0; for (let i = 1; i < line.length; i++) metres += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      out.push({ name: list[0].name, look: first.look, cls: first.cls, line, metres });
    }
  }
  return out;
}

// The stretches of fast road that hold the child in, joined up, always with the child on the left.
export function stopLines(walls, shortest = 6) {
  const from = new Map(), into = new Set(), out = [];
  for (const w of walls || []) for (const [ax, ay, bx, by, side] of w.lines) {
    const l = side > 0 ? [[ax, ay], [bx, by]] : [[bx, by], [ax, ay]], k = spot(l[0]); l.name = w.name; into.add(spot(l[1]));
    from.has(k) ? from.get(k).push(l) : from.set(k, [l]);
  }
  const follow = (l) => {
    const line = [l[0], l[1]]; l.used = true; let metres = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]);
    for (;;) {
      const a = line.at(-2), b = line.at(-1), next = (from.get(spot(b)) || []).filter((n) => !n.used).sort((p, q) => turnBetween(a, b, p[0], p[1]) - turnBetween(a, b, q[0], q[1]))[0];
      if (!next || turnBetween(a, b, next[0], next[1]) > 2.4) break;
      next.used = true; line.push(next[1]); metres += Math.hypot(next[1][0] - next[0][0], next[1][1] - next[0][1]);
    }
    if (metres >= shortest) out.push(line);
  };
  const all = [...from.values()].flat();
  for (const l of all) if (!l.used && !into.has(spot(l[0]))) follow(l);       // begin where nothing leads in
  for (const l of all) if (!l.used) follow(l);                                 // then whatever runs in a ring
  return out;
}

// The same line, moved `d` metres to its left.
export function offsetLine(line, d) {
  const dir = []; for (let i = 1; i < line.length; i++) { const dx = line[i][0] - line[i - 1][0], dy = line[i][1] - line[i - 1][1], L = Math.hypot(dx, dy) || 1; dir.push([-dy / L, dx / L]); }
  return line.map(([x, y], i) => {
    const a = dir[Math.max(0, i - 1)], b = dir[Math.min(dir.length - 1, i)], mx = a[0] + b[0], my = a[1] + b[1], m = Math.hypot(mx, my) || 1, stretch = Math.min(2, 2 / m);
    return [x + (mx / m) * d * stretch, y + (my / m) * d * stretch];
  });
}

// Which way does the road run at one of its points? In radians. At a junction: along the straightest pair of arms.
export function headingOf(net, road) {
  const arms = net.roads[road]?.arms || []; let best = arms[0]?.angle || 0, off = Infinity;
  for (let i = 0; i < arms.length; i++) for (let k = i + 1; k < arms.length; k++) { const t = Math.abs(Math.PI - Math.abs(arms[k].angle - arms[i].angle)); if (t < off) { off = t; best = arms[i].angle; } }
  return best;
}

// The crossings this child's world really uses: places where the walk outward goes over a fast road.
export function usedCrossings(world, apart = 16) {
  const { net, dist, options } = world, out = [], built = new Set([...(options.extra || [])].flatMap((r) => spanOf(net, r).roads));      // a new crossing goes over both halves of a wide road
  net.roads.forEach((r, i) => {
    const extra = built.has(i); if (!extra && (r.control === 'none' || !mayCross(options.cross, r.control))) return;
    const d = []; for (let c = net.first[i]; c < net.first[i] + r.arms.length; c++) if (dist[c] < Infinity) d.push(dist[c]);
    const near = Math.min(...d); if (!extra && (d.length < 2 || !d.some((v) => Math.abs(v - near - 12) < 0.01))) return;
    if (extra || !out.some((o) => Math.hypot(o.x - r.x, o.y - r.y) < apart)) out.push({ x: r.x, y: r.y, road: i, metres: near, control: r.control, added: !!extra, heading: headingOf(net, i) });
  });
  return out;
}
