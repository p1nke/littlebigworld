// Draft: only the distance part for now, the lab needs it first.

// Metres from any spot to the edge of the shape: above 0 outside, below 0 inside. `area` needs `rings` and `contains(x, y)`.
export function distanceOut(area, { margin = 150 } = {}) {
  const step = area.step || 5, xs = area.rings.flatMap((r) => r.map((p) => p[0])), ys = area.rings.flatMap((r) => r.map((p) => p[1])), least = (l) => l.reduce((a, b) => Math.min(a, b)), most = (l) => l.reduce((a, b) => Math.max(a, b));
  const snap = (v, from) => (area.step ? from + Math.floor((v - from) / step) * step : v), x0 = snap(least(xs) - margin, area.x0), y0 = snap(least(ys) - margin, area.y0), w = Math.ceil((most(xs) + margin - x0) / step) + 1, h = Math.ceil((most(ys) + margin - y0) / step) + 1;
  const on = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) on[j * w + i] = area.contains(x0 + i * step, y0 + j * step) ? 1 : 0;
  const toShape = toNearest(on, 1, w, h), toRest = toNearest(on, 0, w, h), d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = step * (on[i] ? 0.5 - toRest[i] : toShape[i] - 0.5);
  return (x, y) => {
    const fx = (x - x0) / step, fy = (y - y0) / step, cx = Math.max(0, Math.min(w - 1.001, fx)), cy = Math.max(0, Math.min(h - 1.001, fy)), i = Math.floor(cx), j = Math.floor(cy), u = cx - i, v = cy - j, k = j * w + i;
    return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + w] * (1 - u) + d[k + w + 1] * u) * v + step * Math.hypot(fx - cx, fy - cy);
  };
}

// For every square: how many squares to the nearest one with this value. Exact, after Felzenszwalb and Huttenlocher.
export function toNearest(on, value, w, h) {
  const f = new Float64Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n);
  for (let i = 0; i < f.length; i++) f[i] = on[i] === value ? 0 : 1e12;
  const sweep = (m, at) => {
    for (let q = 0; q < m; q++) g[q] = f[at(q)];
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < m; q++) { let s; do s = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * (q - v[k])); while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = Infinity; }
    k = 0; for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; f[at(q)] = (q - v[k]) ** 2 + g[v[k]]; }
  };
  for (let i = 0; i < w; i++) sweep(h, (j) => j * w + i);
  for (let j = 0; j < h; j++) sweep(w, (i) => j * w + i);
  return f.map(Math.sqrt);
}
