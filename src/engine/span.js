// What it takes to get right across a road at one spot, and what lies open once you can.
import { pointsOf } from './network.js';
import { angleOf } from './geo.js';
import { mayCross } from './rules.js';
const ROAD_WIDTH = 12, MEDIAN = 45;      // metres: added when crossing, and the widest gap between two halves of one road

// A road with a strip in the middle is drawn as two roads. Crossing one of them only gets a child to the strip, so this finds the other half.
// → { roads: [this one, its other half?], hop: [corner, corner, metres] | null, far: the corner of the last road that faces the strip, or -1 }
export function spanOf(net, r) {
  const cache = (net._spans ||= new Map()); if (cache.has(r)) return cache.get(r);
  const R = net.roads[r], out = { roads: [r], hop: null, far: -1 }; cache.set(r, out);
  for (const [d, p] of pointsOf(net).near(R.x, R.y, MEDIAN)) {
    const o = net.roadAt[p]; if (o < 0 || o === r || d < 3 || R.arms.some((a) => a.to === o)) continue;
    const O = net.roads[o]; if (R.names.size || O.names.size ? ![...R.names].some((n) => O.names.has(n)) : false) continue;
    const over = angleOf(R.x, R.y, O.x, O.y);
    // side by side: the two run the same way, and the line between them goes across
    if (!R.arms.some((a) => Math.abs(Math.cos(a.angle - over)) < 0.5 && O.arms.some((b) => Math.abs(Math.sin(a.angle - b.angle)) < 0.4))) continue;
    const from = net.cornerFacing(r, over), to = net.cornerFacing(o, angleOf(O.x, O.y, R.x, R.y));
    out.roads.push(o); out.hop = [from, to, d]; out.far = to; break;
  }
  return out;
}

// Walks on from what is already reached, through newly opened spans. Changes `dist` in place and tells `onChange(point, old)` about every point that got nearer.
export function spread(net, dist, spans, { limitM, cross }, onChange = null) {
  const open = new Set(spans.flatMap((s) => s.roads)), hops = new Map(), heap = [];
  for (const { hop } of spans) if (hop) { const [a, b, m] = hop; hops.set(a, [b, m]); hops.set(b, [a, m]); }
  for (const r of open) for (let c = net.first[r]; c < net.first[r] + net.roads[r].arms.length; c++) if (dist[c] < Infinity) push(heap, [dist[c], c]);
  while (heap.length) {
    const [d, p] = pop(heap); if (d > dist[p]) continue;
    const go = (q, w) => { const nd = Math.fround(d + w); if (nd <= limitM && nd < dist[q]) { onChange?.(q, dist[q]); dist[q] = nd; push(heap, [nd, q]); } };
    for (let e = net.head[p]; e < net.head[p + 1]; e++) go(net.to[e], net.len[e]);
    const r = net.roadAt[p];
    if (r >= 0 && (open.has(r) || mayCross(cross, net.roads[r].control))) for (let c = net.first[r]; c < net.first[r] + net.roads[r].arms.length; c++) if (c !== p) go(c, ROAD_WIDTH);
    const hop = hops.get(p); if (hop) go(...hop);
  }
}

// A small heap of [cost, ...], cheapest first.
export function push(h, v) { let i = h.length; h.push(v); while (i) { const j = (i - 1) >> 1; if (h[j][0] <= v[0]) break; h[i] = h[j]; i = j; } h[i] = v; }
export function pop(h) {
  const top = h[0], last = h.pop(), n = h.length;
  if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && h[c + 1][0] < h[c][0]) c++; if (h[c][0] >= last[0]) break; h[i] = h[c]; i = c; } h[i] = last; }
  return top;
}
