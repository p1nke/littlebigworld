// Small lookup grids, so "what is near here?" stays quick even for a whole city.

// Which squares hold something? A plain table when the area is small enough, so looking up costs next to nothing.
function cellTable(x0, y0, x1, y1, size) {
  while (((x1 - x0) / size + 1) * ((y1 - y0) / size + 1) > 400000) size *= 2;
  const w = Math.max(1, Math.floor((x1 - x0) / size) + 1), h = Math.max(1, Math.floor((y1 - y0) / size) + 1), cells = new Array(w * h).fill(null);
  const col = (x) => Math.max(0, Math.min(w - 1, Math.floor((x - x0) / size))), row = (y) => Math.max(0, Math.min(h - 1, Math.floor((y - y0) / size)));
  return {
    put(xa, ya, xb, yb, n) { for (let j = row(ya); j <= row(yb); j++) for (let i = col(xa); i <= col(xb); i++) { const c = cells[j * w + i]; if (c) c.push(n); else cells[j * w + i] = [n]; } },
    // the squares themselves, for the inner loops where every call counts
    cells, w, col, row,
    each(xa, ya, xb, yb, see) { for (let j = row(ya), J = row(yb); j <= J; j++) for (let i = col(xa), I = col(xb); i <= I; i++) { const c = cells[j * w + i]; if (c) for (let k = 0; k < c.length; k++) see(c[k]); } },
  };
}

export function pointGrid(xs, ys, size = 60) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const n = xs.length;
  for (let i = 0; i < n; i++) { if (xs[i] < x0) x0 = xs[i]; if (xs[i] > x1) x1 = xs[i]; if (ys[i] < y0) y0 = ys[i]; if (ys[i] > y1) y1 = ys[i]; }
  const table = cellTable(n ? x0 : 0, n ? y0 : 0, n ? x1 : 0, n ? y1 : 0, size);
  for (let i = 0; i < n; i++) table.put(xs[i], ys[i], xs[i], ys[i], i);
  return {
    // every point within r metres of (x, y): [[metres, index], ...], nearest first
    near(x, y, r) {
      const out = [];
      table.each(x - r, y - r, x + r, y + r, (p) => { const d = Math.hypot(xs[p] - x, ys[p] - y); if (d <= r) out.push([d, p]); });
      return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    },
  };
}

// segs: [ax, ay, bx, by, ...anything]
export function segmentGrid(segs, size = 60) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of segs) { x0 = Math.min(x0, s[0], s[2]); x1 = Math.max(x1, s[0], s[2]); y0 = Math.min(y0, s[1], s[3]); y1 = Math.max(y1, s[1], s[3]); }
  const some = segs.length > 0, table = cellTable(some ? x0 : 0, some ? y0 : 0, some ? x1 : 0, some ? y1 : 0, size), stamp = new Uint32Array(segs.length), box = new Float64Array(4 * segs.length); let turn = 0;
  segs.forEach((s, n) => { const xa = Math.min(s[0], s[2]), xb = Math.max(s[0], s[2]), ya = Math.min(s[1], s[3]), yb = Math.max(s[1], s[3]); box[4 * n] = xa; box[4 * n + 1] = ya; box[4 * n + 2] = xb; box[4 * n + 3] = yb; table.put(xa, ya, xb, yb, n); });
  const { cells, w, col, row } = table, none = [];
  return {
    // every segment that might touch the box around the line a–b
    along(ax, ay, bx, by) {
      const xa = ax < bx ? ax : bx, xb = ax < bx ? bx : ax, ya = ay < by ? ay : by, yb = ay < by ? by : ay, i0 = col(xa), i1 = col(xb), j1 = row(yb); let out = none; turn++;
      for (let j = row(ya); j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const c = cells[j * w + i]; if (!c) continue;
        for (let k = 0; k < c.length; k++) { const n = c[k], b = 4 * n; if (stamp[n] === turn) continue; stamp[n] = turn; if (box[b] > xb || box[b + 2] < xa || box[b + 1] > yb || box[b + 3] < ya) continue; if (out === none) out = [segs[n]]; else out.push(segs[n]); }
      }
      return out;
    },
  };
}
