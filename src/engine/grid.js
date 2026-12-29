// Small lookup grids, so "what is near here?" stays quick even for a whole city.
const key = (i, j) => i * 73856093 + j * 19349663;

export function pointGrid(xs, ys, size = 60) {
  const cells = new Map();
  for (let i = 0; i < xs.length; i++) { const k = key(Math.floor(xs[i] / size), Math.floor(ys[i] / size)); const c = cells.get(k); if (c) c.push(i); else cells.set(k, [i]); }
  return {
    // every point within r metres of (x, y): [[metres, index], ...], nearest first
    near(x, y, r) {
      const out = [], i0 = Math.floor((x - r) / size), i1 = Math.floor((x + r) / size), j0 = Math.floor((y - r) / size), j1 = Math.floor((y + r) / size);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const p of cells.get(key(i, j)) || []) { if (Math.floor(xs[p] / size) !== i || Math.floor(ys[p] / size) !== j) continue; const d = Math.hypot(xs[p] - x, ys[p] - y); if (d <= r) out.push([d, p]); }
      return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    },
  };
}

// segs: [ax, ay, bx, by, ...anything]
export function segmentGrid(segs, size = 60) {
  const cells = new Map();
  segs.forEach((s, n) => {
    const i0 = Math.floor(Math.min(s[0], s[2]) / size), i1 = Math.floor(Math.max(s[0], s[2]) / size), j0 = Math.floor(Math.min(s[1], s[3]) / size), j1 = Math.floor(Math.max(s[1], s[3]) / size);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j), c = cells.get(k); if (c) c.push(n); else cells.set(k, [n]); }
  });
  return {
    // every segment that might touch the box around the line a–b
    along(ax, ay, bx, by) {
      const seen = new Set(), i0 = Math.floor(Math.min(ax, bx) / size), i1 = Math.floor(Math.max(ax, bx) / size), j0 = Math.floor(Math.min(ay, by) / size), j1 = Math.floor(Math.max(ay, by) / size);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const n of cells.get(key(i, j)) || []) seen.add(n);
      return [...seen].map((n) => segs[n]);
    },
  };
}
