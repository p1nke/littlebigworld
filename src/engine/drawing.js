// Reads the map as it was drawn and repairs what would let a child slip across a fast road on paper only:
//   lines that cross without sharing a point, loose ends a step short of the next road, doubled points, a short stretch nobody gave a speed.
// Wherever the map leaves a doubt, the lines are taken to meet on the ground.
import { meeting, TOUCH } from './geo.js';
import { segmentGrid, pointGrid } from './grid.js';
import { classifyWay, levelOf, apart, crossingControl, saysNoHelp } from './rules.js';

const LOOSE = 3;            // a fast road that stops this close to another one was meant to join it, metres
const HOLE = 300, SHORT = 50;   // how long a stretch without a speed, or with its own low speed, may be to count as part of the fast street around it
const CROSSING = /^crossing$/;

export function readDrawing(osm, proj, opts) {
  const pts = readPoints(osm, proj), ways = readWays(osm, pts, opts);
  fillHoles(ways, pts, opts);
  separateLevels(ways, pts);
  const loose = joinLooseEnds(ways, pts);
  let met = 0; for (let i = 0; i < 3; i++) { const n = meetWhereTheyCross(ways, pts); met += n; if (!n) break; }
  return { pts, ways, repaired: { met, loose } };
}

// All points in plain lists. `same` says which points turned out to be one and the same.
function readPoints(osm, proj) {
  const x = [], y = [], tags = [], id = [], same = [], index = new Map();
  const add = (px, py, t = null, i = 0) => { x.push(px); y.push(py); tags.push(t); id.push(i); same.push(x.length - 1); return x.length - 1; };
  const real = (p) => { while (same[p] !== p) p = same[p] = same[same[p]]; return p; };
  const unite = (p, q) => { p = real(p); q = real(q); if (p === q) return; if (id[p] === 0) [p, q] = [q, p]; same[q] = p; if (tags[q]) tags[p] = { ...tags[q], ...tags[p] }; };
  for (const e of osm.elements) {
    if (e.type !== 'node' || !Number.isFinite(e.lat) || !Number.isFinite(e.lon)) continue;
    const old = index.get(e.id);
    if (old !== undefined) { if (e.tags) tags[old] = { ...tags[old], ...e.tags }; continue; }
    const [px, py] = proj.toXY(e.lat, e.lon); index.set(e.id, add(px, py, e.tags || null, e.id));
  }
  return { x, y, tags, id, add, real, unite, index };
}

function readWays(osm, pts, opts) {
  const ways = [], seen = new Set(), builtUp = townFinder(osm, pts);
  for (const e of osm.elements) {
    if (e.type !== 'way' || !e.nodes || seen.has(e.id)) continue;
    seen.add(e.id);
    const t = e.tags || {}, guess = /^(unclassified|road)$/.test(t.highway), c = classifyWay(t, opts, { id: e.id, get builtUp() { return guess && builtUp(e); } });
    if (!c) continue;
    // A point missing from the data: a fast road still goes on across the gap, a path is not trusted to.
    const runs = []; let run = [];
    for (const id of e.nodes) {
      const p = pts.index.get(id), last = run[run.length - 1];
      if (p === undefined) { if (c.cls === 'slow' && run.length) { runs.push(run); run = []; } continue; }
      if (last === undefined) run.push(p);
      else if (p !== last) { if (Math.hypot(pts.x[p] - pts.x[last], pts.y[p] - pts.y[last]) < TOUCH) pts.unite(last, p); else run.push(p); }
    }
    runs.push(run);
    const good = runs.filter((r) => r.length > 1); if (!good.length) continue;
    const isCrossing = CROSSING.test(t.footway || t.path || t.cycleway || '');
    ways.push({ id: e.id, name: t.name || t.ref || '', ref: t.ref || '', highway: t.highway || t.railway, tags: t, ...c, runs: good, level: levelOf(t), isCrossing, control: isCrossing ? crossingControl({ ...t, highway: '' }) : 'none' });
  }
  return ways;
}
const lengthOf = (w, pts) => { let s = 0; for (const r of w.runs) for (let i = 1; i < r.length; i++) s += Math.hypot(pts.x[r[i]] - pts.x[r[i - 1]], pts.y[r[i]] - pts.y[r[i - 1]]); return s; };

// A fast street that is interrupted by a stretch without a speed, and goes on fast after it under the same name, is fast all along.
// The same holds for a very short stretch with a lower limit: nobody brakes for that.
function fillHoles(ways, pts, opts) {
  const streets = new Map(); for (const w of ways) if (w.name && !w.path && (w.cls === 'fast' || w.cls === 'slow') && !/^(living_street|pedestrian)$/.test(w.highway) && !opts.overrides?.ways?.[w.id]) { const s = streets.get(w.name); if (s) s.push(w); else streets.set(w.name, [w]); }
  for (const street of streets.values()) {
    const fast = street.filter((w) => w.cls === 'fast'), slow = street.filter((w) => w.cls === 'slow'); if (!fast.length || !slow.length) continue;
    const arms = new Map(), by = new Map(), at = new Map(), put = (p, w) => { if (at.has(p)) at.get(p).push(w); else at.set(p, [w]); };
    for (const w of fast) for (const r of w.runs) r.forEach((p, i) => { arms.set(p, (arms.get(p) || 0) + (i && i < r.length - 1 ? 2 : 1)); by.set(p, w); });
    for (const w of slow) { const r = w.runs[0]; if (w.runs.length === 1) { put(r[0], w); put(r[r.length - 1], w); } }
    for (const [start, n] of arms) {
      if (n !== 1 || !at.has(start)) continue;
      const todo = [[start, 0, 0, []]], seen = new Set([start]);
      while (todo.length) {
        const [p, all, own, list] = todo.shift();
        if (p !== start && arms.get(p)) { if (arms.get(p) === 1) for (const w of list) Object.assign(w, { cls: 'fast', speed: by.get(start).speed, speedKnown: false, unsure: true, pave: by.get(start).pave }); continue; }
        for (const w of at.get(p) || []) { const r = w.runs[0], q = r[0] === p ? r[r.length - 1] : r[0], m = lengthOf(w, pts); if (seen.has(q) || all + m > HOLE || (w.speedKnown && own + m > SHORT)) continue; seen.add(q); todo.push([q, all + m, own + (w.speedKnown ? m : 0), [...list, w]]); }
      }
    }
  }
}

// A point shared by a bridge and by the path below it is a slip: both run straight through and nobody can step from one to the other.
function separateLevels(ways, pts) {
  const plain = levelOf({}), suspect = new Map();
  for (const w of ways) if (w.level !== plain) for (const r of w.runs) for (let i = 1; i < r.length - 1; i++) suspect.set(pts.real(r[i]), []);
  if (!suspect.size) return;
  for (const w of ways) for (const r of w.runs) r.forEach((p, i) => { const s = suspect.get(pts.real(p)); if (s) s.push([w, r, i, i === 0 || i === r.length - 1]); });
  for (const [p, l] of suspect) {
    if (l.length < 2 || l.some((q) => q[3] || q[0].isCrossing) || !l.some((q) => q[0].cls !== 'slow')) continue;
    const t = pts.tags[p]; if (t && (t.crossing || t.highway || t.railway)) continue;
    const base = l.find((q) => q[0].cls !== 'slow')[0], away = l.filter((q) => apart(base.level, q[0].level)); if (!away.length) continue;
    const copy = pts.add(pts.x[p], pts.y[p]); for (const [, r, i] of away) r[i] = copy;
  }
}

// Two points in one place, and fast roads that stop a step short of the next one.
function joinLooseEnds(ways, pts) {
  const arms = new Map(), place = new Map(); let n = 0;
  for (const w of ways) for (const r of w.runs) for (const p of [r[0], r[r.length - 1]]) {
    const k = (Math.round(pts.x[p] * 20) + 4e6) * 8e6 + Math.round(pts.y[p] * 20) + 4e6 + (w.level.z + (w.level.kind ? 0.5 : 0)) / 64, q = place.get(k); if (q === undefined) place.set(k, p); else pts.unite(q, p);
  }
  const roads = ways.filter((w) => w.cls === 'fast' || w.cls === 'motorway'), segs = [];
  for (const w of roads) for (const r of w.runs) for (let i = 1; i < r.length; i++) { const a = pts.real(r[i - 1]), b = pts.real(r[i]); segs.push([pts.x[a], pts.y[a], pts.x[b], pts.y[b], a, b, w, r, i]); arms.set(a, (arms.get(a) || 0) + 1); arms.set(b, (arms.get(b) || 0) + 1); }
  const grid = segmentGrid(segs, 60), joins = [];
  for (const w of roads) for (const r of w.runs) for (const end of [0, r.length - 1]) {
    const p = pts.real(r[end]), x = pts.x[p], y = pts.y[p]; if (arms.get(p) !== 1) continue;
    let best = LOOSE, to = null;
    for (const s of grid.along(x - LOOSE, y - LOOSE, x + LOOSE, y + LOOSE)) {
      if (s[4] === p || s[5] === p || (s[7] === r && Math.abs(s[8] - (end || 1)) < 3)) continue;
      const dx = s[2] - s[0], dy = s[3] - s[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / L2)), d = Math.hypot(x - s[0] - t * dx, y - s[1] - t * dy);
      if (d >= best || (apart(w.level, s[6].level) && !(d < 0.5 && (t === 0 || t === 1)))) continue;
      best = d; to = [s, t];
    }
    if (!to) continue;
    const [s, t] = to, L = Math.hypot(s[2] - s[0], s[3] - s[1]), q = t * L < TOUCH ? s[4] : (1 - t) * L < TOUCH ? s[5] : pts.add(s[0] + t * (s[2] - s[0]), s[1] + t * (s[3] - s[1]));
    n++; if (best < TOUCH) { pts.unite(q, p); continue; }
    if (q !== s[4] && q !== s[5]) joins.push([s, t, q]);
    ways.push({ ...w, runs: [[p, q]], mend: true });
  }
  for (const [s, , q] of joins.sort((a, b) => b[0][8] - a[0][8] || b[1] - a[1])) s[7].splice(s[8], 0, q);
  return n;
}

// Lines that cross on the ground get a shared point, as if the map had been drawn that way. Then the ordinary rules decide.
function meetWhereTheyCross(ways, pts) {
  const { x, y, real, unite, add } = pts, plain = levelOf({}), hard = [], events = new Map(); let seg = 0, met = 0;
  const put = (g, t, p) => { const l = events.get(g); if (l) l.push([t, p]); else events.set(g, [[t, p]]); };
  for (const w of ways) for (const r of w.runs) for (let i = 1; i < r.length; i++, seg++) if (w.cls !== 'slow') { const a = real(r[i - 1]), b = real(r[i]); if (a !== b) hard.push([x[a], y[a], x[b], y[b], a, b, w, seg]); }
  if (!hard.length) return 0;
  const grid = segmentGrid(hard, 60); seg = 0;
  for (const w of ways) for (const r of w.runs) for (let i = 1; i < r.length; i++, seg++) {
    const a = real(r[i - 1]), b = real(r[i]); if (a === b) continue;
    const ax = x[a], ay = y[a], bx = x[b], by = y[b], pad = 2 * TOUCH;
    const close = grid.along(Math.min(ax, bx) - pad, Math.min(ay, by) - pad, Math.max(ax, bx) + pad, Math.max(ay, by) + pad); if (!close.length) continue;
    for (const h of close) {
      if (w.cls !== 'slow' && h[7] <= seg) continue;                       // every pair once
      const ends = [a, b, h[4], h[5]], o = h[6]; if ((a === h[4] && b === h[5]) || (a === h[5] && b === h[4])) continue;
      if (w.wall && o.wall) continue;
      if ((w.level !== plain || o.level !== plain) && (w.cls === 'slow' ? apart(o.level, w.level) : apart(o.level, w.level) && apart(w.level, o.level))) continue;
      const m = meeting(ax, ay, bx, by, h[0], h[1], h[2], h[3]); if (!m) continue;
      if (m.hits) {
        for (const [end, t] of m.hits) {
          const p = ends[end], other = end < 2 ? [h[4], h[5], h[7]] : [a, b, seg]; if (p === other[0] || p === other[1]) continue;
          const L = Math.hypot(x[other[0]] - x[other[1]], y[other[0]] - y[other[1]]);
          met++; if (t * L <= TOUCH) unite(other[0], p); else if ((1 - t) * L <= TOUCH) unite(other[1], p); else put(other[2], t, p);
        }
      } else if (a !== h[4] && a !== h[5] && b !== h[4] && b !== h[5]) {
        const p = add(ax + m.t * (bx - ax), ay + m.t * (by - ay)); if (w.control !== 'none') pts.tags[p] = { crossing: w.control === 'signals' ? 'traffic_signals' : 'marked' };
        put(seg, m.t, p); put(h[7], m.u, p); met++;
      }
    }
  }
  if (!met) return 0;
  seg = 0;
  for (const w of ways) w.runs = w.runs.map((r) => {
    const out = [r[0]];
    for (let i = 1; i < r.length; i++, seg++) { const l = events.get(seg); if (l) for (const [, p] of l.sort((a, b) => a[0] - b[0])) out.push(p); out.push(r[i]); }
    for (let i = 1; i < out.length; i++) { const p = real(out[i - 1]), q = real(out[i]); if (p !== q && Math.hypot(x[p] - x[q], y[p] - y[q]) < TOUCH) unite(p, q); }
    return out;
  });
  return met;
}

// What helps people across at each point: its own sign first, then the crossing drawn through it, then lights right beside it.
export function controlsOf({ pts, ways }, opts) {
  const { tags, x, y, real } = pts, control = new Map(), lights = [], open = [];
  for (let p = 0; p < tags.length; p++) {
    const t = tags[p]; if (!t || real(p) !== p) continue;
    const c = crossingControl(t); if (c !== 'none') control.set(p, c); else if (t.highway === 'crossing' && !saysNoHelp(t)) open.push(p);
    if (c === 'signals') lights.push(p);
  }
  for (const w of ways) {
    if (!w.isCrossing) continue;
    const all = w.runs.flat().map(real); let c = w.control;
    if (c === 'none') { const known = all.map((p) => control.get(p)).filter(Boolean); c = known.includes('marked') ? 'marked' : known[0] || 'none'; }
    if (c !== 'none' && !saysNoHelp(w.tags)) for (const p of all) if (!control.has(p) && !(tags[p] && saysNoHelp(tags[p]))) control.set(p, c);
  }
  const near = open.length && lights.length ? pointGrid(lights.map((p) => x[p]), lights.map((p) => y[p])) : null;
  if (near) for (const p of open) if (!control.has(p) && near.near(x[p], y[p], 25).length) control.set(p, 'signals');
  for (const [id, c] of Object.entries(opts.overrides?.crossings || {})) { const p = pts.index.get(+id); if (p !== undefined) control.set(real(p), c); }
  return control;
}

// Is this road inside a town? Yes if there are at least 400 m of the small ways people live along (house streets, lanes, footpaths)
// within 150 m of its middle. Checked against 1,654 Leipzig roads whose signs say town or countryside, see docs/METHOD.md.
const LIVED_IN = /^(residential|living_street|service|footway|pedestrian|path|steps)$/, NEARBY = 150, ENOUGH = 400;
function townFinder(osm, { x, y, index }) {
  let grid, owner, metres;
  const pieces = (nodes, see) => { let a; for (const id of nodes) { const b = index.get(id); if (b === undefined) continue; if (a !== undefined) see(x[a], y[a], x[b], y[b], Math.hypot(x[b] - x[a], y[b] - y[a])); a = b; } };
  const middle = (nodes) => { let all = 0, at = null; pieces(nodes, (ax, ay, bx, by, m) => { all += m; }); let left = all / 2; pieces(nodes, (ax, ay, bx, by, m) => { if (!at && m && left <= m) at = [ax + ((bx - ax) * left) / m, ay + ((by - ay) * left) / m]; left -= m; }); return at; };
  return (way) => {
    if (!grid) {
      const xs = [], ys = []; owner = []; metres = [];
      for (const e of osm.elements) if (e.type === 'way' && e.nodes && LIVED_IN.test(e.tags?.highway || '')) pieces(e.nodes, (ax, ay, bx, by, m) => { const n = Math.ceil(m / 25); for (let k = 0.5; k < n; k++) { xs.push(ax + ((bx - ax) * k) / n); ys.push(ay + ((by - ay) * k) / n); owner.push(e.id); metres.push(m / n); } });
      grid = pointGrid(xs, ys, NEARBY);
    }
    const at = middle(way.nodes); if (!at) return false;
    let sum = 0; for (const [, i] of grid.near(at[0], at[1], NEARBY)) if (owner[i] !== way.id) sum += metres[i];
    return sum >= ENOUGH;
  };
}
