// The child's world as a soft shape, and the moment the colour reaches each spot.
//
// Colour flows over a fine grid, outward from the streets the child can walk. Every single step is checked against the
// fast roads, motorways and railways themselves, so nothing leaks however close you look. Gaps between blocks close,
// because a carpet has no holes, and the outer edge stays `pad` metres from the last street.
import { segmentsCross } from '../engine/geo.js';

const VERGE = 5;                    // a pavement runs this far beside the middle of its road, metres
const MEDIAN = 22;                  // two fast roads closer than this are the two halves of one
// the eight steps to a neighbour: dx, dy, which cell keeps the note about it (0 = this one, 1 = the neighbour), its bit
const STEPS = [[1, 0, 0, 1], [-1, 0, 1, 1], [0, 1, 0, 2], [0, -1, 1, 2], [1, 1, 0, 4], [-1, -1, 1, 4], [-1, 1, 0, 8], [1, -1, 1, 8]];

export function shapeOf(world, { step = 4, pad = 26, fill = 62, holeHa = 4 } = {}) {
  const grid = gridAround(world.streets, fill + 3 * step, step);
  if (!grid) return null;
  const fence = fenceOf(world.net.barriers, grid), { w, h } = grid, n = w * h;
  const walked = flood(grid, fence, streetSeeds(world.streets, grid, fence));
  const near = (c) => walked.off[c] <= fill;
  const rim = flood(grid, fence, rimSeeds(grid, fence, near), near, fill);
  const inside = new Float32Array(n), full = 2 * step;       // above 0 = in the world, in metres from its soft edge
  for (let c = 0; c < n; c++) inside[c] = near(c) ? Math.min(full, rim.off[c] - (fill - pad)) : -full;
  fillHoles(grid, fence, inside, (holeHa * 10000) / (step * step), full);
  soften(grid, fence, inside, full);
  const when = new Float32Array(n).fill(Infinity); let last = 0;
  for (let c = 0; c < n; c++) if (inside[c] > -full / 2 && walked.off[c] < Infinity) { when[c] = walked.sd[walked.src[c]] + walked.off[c]; if (inside[c] > 0 && when[c] > last) last = when[c]; }
  const at = (x, y) => { const i = Math.round((x - grid.x0) / step), j = Math.round((y - grid.y0) / step); return i >= 0 && j >= 0 && i < w && j < h ? j * w + i : -1; };
  return {
    ...grid, inside, when, off: walked.off, last, rings: outline(grid, inside, fence),
    contains: (x, y) => { const c = at(x, y); return c >= 0 && inside[c] > 0; },
    whenAt: (x, y) => { const c = at(x, y); return c >= 0 ? when[c] : Infinity; },
  };
}

function gridAround(streets, margin, step) {
  if (!streets.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of streets) { x0 = Math.min(x0, s.ax, s.bx); x1 = Math.max(x1, s.ax, s.bx); y0 = Math.min(y0, s.ay, s.by); y1 = Math.max(y1, s.ay, s.by); }
  x0 -= margin; y0 -= margin;
  return { x0, y0, step, w: Math.ceil((x1 + margin - x0) / step) + 1, h: Math.ceil((y1 + margin - y0) / step) + 1 };
}

// Which steps between neighbouring cells would cross a barrier, and where.
function fenceOf(barriers, { x0, y0, w, h, step }) {
  const cut = new Uint8Array(w * h), near = new Map(), cell = 5 * step;
  for (const b of barriers) {
    const [ax, ay, bx, by] = b, lx = Math.min(ax, bx), hx = Math.max(ax, bx), ly = Math.min(ay, by), hy = Math.max(ay, by);
    if (hx < x0 || hy < y0 || lx > x0 + w * step || ly > y0 + h * step) continue;
    for (let x = Math.floor((lx - x0) / cell); x <= Math.floor((hx - x0) / cell); x++) for (let y = Math.floor((ly - y0) / cell); y <= Math.floor((hy - y0) / cell); y++) { const k = x + y * 65536, list = near.get(k); if (list) list.push(b); else near.set(k, [b]); }
    const i0 = Math.max(0, Math.floor((lx - x0) / step) - 1), i1 = Math.min(w - 1, Math.ceil((hx - x0) / step) + 1), j0 = Math.max(0, Math.floor((ly - y0) / step) - 1), j1 = Math.min(h - 1, Math.ceil((hy - y0) / step) + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + i * step, y = y0 + j * step;
      if (segmentsCross(x, y, x + step, y, ax, ay, bx, by)) cut[j * w + i] |= 1;
      if (segmentsCross(x, y, x, y + step, ax, ay, bx, by)) cut[j * w + i] |= 2;
      if (segmentsCross(x, y, x + step, y + step, ax, ay, bx, by)) cut[j * w + i] |= 4;
      if (segmentsCross(x, y, x - step, y + step, ax, ay, bx, by)) cut[j * w + i] |= 8;
    }
  }
  // how far along the short line a–b the first barrier stands: 0..1, or -1 when the way is free
  const hit = (ax, ay, bx, by) => {
    const i0 = Math.floor((Math.min(ax, bx) - x0) / cell), i1 = Math.floor((Math.max(ax, bx) - x0) / cell), j0 = Math.floor((Math.min(ay, by) - y0) / cell), j1 = Math.floor((Math.max(ay, by) - y0) / cell);
    let best = -1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const s of near.get(i + j * 65536) || []) {
      if (!segmentsCross(ax, ay, bx, by, s[0], s[1], s[2], s[3])) continue;
      const rx = bx - ax, ry = by - ay, sx = s[2] - s[0], sy = s[3] - s[1], den = rx * sy - ry * sx;
      const t = den ? Math.max(0, Math.min(1, ((s[0] - ax) * sy - (s[1] - ay) * sx) / den)) : 0;
      if (best < 0 || t < best) best = t;
    }
    return best;
  };
  return { cut, hit };
}

// Starting points: every reached street, and the child's own pavement beside a fast road.
function streetSeeds(streets, { x0, y0, w, h, step }, { cut, hit }) {
  const cell = [], sx = [], sy = [], sd = [];
  for (const s of streets) {
    const dx = s.bx - s.ax, dy = s.by - s.ay, L = Math.hypot(dx, dy) || 1, n = Math.max(1, Math.ceil(L / step)), nx = (-dy / L) * s.side, ny = (dx / L) * s.side;
    // from the middle of the stretch, a hair onto the child's side: whatever can be seen from here is on that side too
    const mx = s.ax + dx / 2 + nx * 0.2, my = s.ay + dy / 2 + ny * 0.2;
    if (s.side && hit(mx, my, mx + nx * MEDIAN, my + ny * MEDIAN) >= 0) continue;      // the strip inside a dual carriageway is no place to colour in
    for (let k = 0; k <= n; k++) {
      // never right at an end: that may be a point on a fast road, and rounding would pick a side at random
      const t = Math.max(Math.min(0.3 / L, 0.5), Math.min(1 - Math.min(0.3 / L, 0.5), k / n)); let x = s.ax + dx * t, y = s.ay + dy * t;
      if (s.side) { const v = [VERGE, 1].find((m) => hit(mx, my, x + nx * m, y + ny * m) < 0); if (!v) continue; x += nx * v; y += ny * v; }
      const d = Math.min(s.da + t * L, s.db + (1 - t) * L), i = Math.floor((x - x0) / step), j = Math.floor((y - y0) / step), c = j * w + i;
      const free = !((cut[c] & 7) || (cut[c + 1] & 10) || (cut[c + w] & 1));     // no barrier passes through this little square
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        if (i + a < 0 || j + b < 0 || i + a >= w || j + b >= h) continue;
        if (free || hit(x, y, x0 + (i + a) * step, y0 + (j + b) * step) < 0) { cell.push(c + a + b * w); sx.push(x); sy.push(y); sd.push(d); }
      }
    }
  }
  return { cell, sx, sy, sd };
}

// The first cells outside: too far from any street to colour, right next to one that is near enough.
function rimSeeds({ x0, y0, w, h, step }, { cut }, near) {
  const cell = [], sx = [], sy = [], sd = [];
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const c = j * w + i; if (near(c)) continue;
    for (const [dx, dy, who, bit] of STEPS) { const q = c + dx + dy * w; if (near(q) && !(cut[who ? q : c] & bit)) { cell.push(q); sx.push(x0 + i * step); sy.push(y0 + j * step); sd.push(0); break; } }
  }
  return { cell, sx, sy, sd };
}

// Spreads from the seeds to every cell that can be reached without crossing a barrier. Each cell remembers which seed
// it was reached from, so distances are true circles and not the octagons of a plain grid.
function flood({ x0, y0, w, h, step }, { cut }, seeds, allowed = () => true, max = Infinity) {
  const off = new Float32Array(w * h).fill(Infinity), src = new Int32Array(w * h).fill(-1), { sx, sy } = seeds, slot = step / 2, buckets = [];
  const put = (c, o, s) => { off[c] = o; src[c] = s; const b = (o / slot) | 0; if (buckets[b]) buckets[b].push(c); else buckets[b] = [c]; };
  seeds.cell.forEach((c, s) => { const o = Math.fround(Math.hypot(x0 + (c % w) * step - sx[s], y0 + ((c / w) | 0) * step - sy[s])); if (o < off[c]) put(c, o, s); });
  for (let b = 0; b < buckets.length; b++) {
    const list = buckets[b]; if (!list) continue;
    for (let k = 0; k < list.length; k++) {
      const c = list[k], o = off[c], s = src[c]; if (((o / slot) | 0) !== b) continue;
      const i = c % w, j = (c / w) | 0;
      for (const [dx, dy, who, bit] of STEPS) {
        const p = i + dx, q = j + dy; if (p < 0 || q < 0 || p >= w || q >= h) continue;
        const e = q * w + p; if (cut[who ? e : c] & bit) continue;
        const no = Math.fround(Math.max(o, Math.hypot(x0 + p * step - sx[s], y0 + q * step - sy[s])));     // rounded like the array, or two cells would "improve" each other for ever
        if (no < off[e] && no <= max && allowed(e)) put(e, no, s);
      }
    }
    buckets[b] = null;
  }
  return { off, src, sd: seeds.sd };
}

// A block the child can walk all the way around belongs to the carpet, unless a fast road guards it or it is very big.
function fillHoles({ w, h }, { cut }, inside, maxCells, full) {
  const seen = new Uint8Array(w * h), edge = (c) => c < w || c >= w * (h - 1) || c % w === 0 || c % w === w - 1;
  for (let c0 = 0; c0 < w * h; c0++) {
    if (seen[c0] || inside[c0] > 0 || edge(c0)) continue;
    const hole = [c0]; let open = false, joined = false; seen[c0] = 1;
    for (let k = 0; k < hole.length; k++) for (const [dx, dy, who, bit] of STEPS) {
      if (dx && dy) continue;
      const c = hole[k], e = c + dx + dy * w, blocked = cut[who ? e : c] & bit;
      if (inside[e] > 0) { if (blocked) open = true; else joined = true; continue; }
      if (blocked) continue;
      if (edge(e)) open = true; else if (!seen[e]) { seen[e] = 1; hole.push(e); }
    }
    if (joined && !open && hole.length <= maxCells) for (const c of hole) inside[c] = full;
  }
}

// Rounds off the free edge a little. Looks only at neighbours on the same side of every barrier.
function soften({ w, h }, { cut }, v, full, rounds = 4) {
  const soft = []; for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const c = j * w + i; if (Math.abs(v[c]) < full || v[c] * v[c + 1] < 0 || v[c] * v[c + w] < 0) soft.push(c); }
  const next = new Float32Array(soft.length);
  for (let r = 0; r < rounds; r++) {
    soft.forEach((c, k) => {
      let sum = 2 * v[c], n = 2;
      if (!(cut[c] & 1)) { sum += v[c + 1]; n++; } if (!(cut[c - 1] & 1)) { sum += v[c - 1]; n++; }
      if (!(cut[c] & 2)) { sum += v[c + w]; n++; } if (!(cut[c - w] & 2)) { sum += v[c - w]; n++; }
      next[k] = sum / n;
    });
    soft.forEach((c, k) => { v[c] = next[k]; });
  }
}

// Walks around the shape. The corner points sit where the soft edge crosses the grid; at a barrier they sit exactly on it.
// Outer rings run anticlockwise, holes clockwise.
function outline({ x0, y0, w, h, step }, v, { cut, hit }) {
  const next = new Map(), flat = (i, j) => 2 * (j * w + i), tall = (i, j) => 2 * (j * w + i) + 1;
  const LINKS = { 1: ['BL'], 2: ['RB'], 3: ['RL'], 4: ['TR'], 5: ['BL', 'TR'], 6: ['TB'], 7: ['TL'], 8: ['LT'], 9: ['BT'], 10: ['RB', 'LT'], 11: ['RT'], 12: ['LR'], 13: ['BR'], 14: ['LB'] };
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const c = j * w + i, k = (v[c] > 0 ? 1 : 0) | (v[c + 1] > 0 ? 2 : 0) | (v[c + w + 1] > 0 ? 4 : 0) | (v[c + w] > 0 ? 8 : 0);
    if (k === 0 || k === 15) continue;
    const side = { B: flat(i, j), T: flat(i, j + 1), L: tall(i, j), R: tall(i + 1, j) };
    for (const l of LINKS[k]) next.set(side[l[0]], side[l[1]]);
  }
  const point = (e) => {
    const c = e >> 1, up = e & 1, i = c % w, j = (c / w) | 0, d = up ? c + w : c + 1, ax = x0 + i * step, ay = y0 + j * step, bx = ax + (up ? 0 : step), by = ay + (up ? step : 0);
    let t = v[c] / (v[c] - v[d]);
    if (cut[c] & (up ? 2 : 1)) t = v[c] > 0 ? hit(ax, ay, bx, by) : 1 - hit(bx, by, ax, ay);      // the barrier nearest to the coloured side
    return [ax + (bx - ax) * t, ay + (by - ay) * t];
  };
  const rings = [];
  for (const [start] of next) {
    if (!next.has(start)) continue;
    const ring = [];
    for (let e = start; next.has(e);) { const to = next.get(e); next.delete(e); ring.push(point(e)); e = to; }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}
