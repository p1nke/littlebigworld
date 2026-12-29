// The moment that matters: colour runs out from the front door along the streets, meets the fast roads and stops.
// Keeps a small picture with one pixel per grid cell that says how far the colour has come.
export function growthOf(shape, before, tint) {
  const { w, h, when } = shape, n = w * h, at = new Float32Array(n).fill(Infinity); let first = Infinity, last = 0;
  for (let c = 0; c < n; c++) {
    let d = when[c]; if (shape.inside[c] <= 0) { d = Infinity; for (const q of [c - 1, c + 1, c - w, c + w, c - w - 1, c - w + 1, c + w - 1, c + w + 1]) if (when[q] < d && shape.inside[q] > 0) d = when[q]; }   // one cell more, so the edge itself is covered
    if (d === Infinity) continue;
    if (before?.contains(shape.x0 + (c % w) * shape.step, shape.y0 + ((c / w) | 0) * shape.step)) d = -1e3; else { if (d < first) first = d; if (d > last && shape.inside[c] > 0) last = d; }
    at[c] = d;
  }
  // cells sorted by the metre in which they are reached, so each picture only touches the front
  const bins = []; for (let c = 0; c < n; c++) if (at[c] < Infinity) (bins[Math.max(0, Math.round(at[c]))] ||= []).push(c);
  const order = Int32Array.from(bins.flat());
  const layer = () => { const el = document.createElement('canvas'); el.width = w; el.height = h; const g = el.getContext('2d'), img = g.createImageData(w, h); for (let i = 0; i < n; i++) { img.data[4 * i] = tint[0]; img.data[4 * i + 1] = tint[1]; img.data[4 * i + 2] = tint[2]; } return { el, g, img, done: 0 }; };
  const SOFT = 14, spread = (l, d) => {
    let k = l.done, full = true;
    for (; k < order.length; k++) { const c = order[k], a = (d - at[c]) / SOFT; if (a <= -0.1) break; if (a < 1) full = false; if (full) l.done = k + 1; l.img.data[4 * ((h - 1 - ((c / w) | 0)) * w + (c % w)) + 3] = Math.max(0, Math.min(255, a * 255)); }
    l.g.putImageData(l.img, 0, 0); return l.el;
  };
  const wash = layer(), solid = layer(), start = first === Infinity ? 0 : first;
  return { empty: first === Infinity, start, end: last + 40, wash: (d) => spread(wash, d), solid: (d) => spread(solid, d - 16), box: [shape.x0 - shape.step / 2, -(shape.y0 + (h - 0.5) * shape.step), w * shape.step, h * shape.step] };
}
