// Walks outward from home and records how far each point is, without ever crossing a road the child may not cross.
import { mayCross } from './rules.js';
const ROAD_WIDTH = 12;      // metres added when crossing

export function reach(net, start, { limitM = net.opts.limitM, cross = net.opts.cross, extra = null, along = null } = {}) {      // along: more stretches to walk, as point → [[point, metres], …]
  const dist = new Float32Array(net.n).fill(Infinity), order = [];
  // a new crossing on one half of a wide road is built across both halves
  const open = extra && new Set([...extra].flatMap((r) => (net.roads[r]?.across >= 0 ? [r, net.roads[r].across] : [r])));
  const starts = Array.isArray(start) ? start : [start];
  const heapD = [], heapP = [];
  const push = (d, p) => { let i = heapD.length; heapD.push(d); heapP.push(p); while (i) { const j = (i - 1) >> 1; if (heapD[j] <= d) break; heapD[i] = heapD[j]; heapP[i] = heapP[j]; i = j; } heapD[i] = d; heapP[i] = p; };
  const pop = () => { const d = heapD[0], p = heapP[0], ld = heapD.pop(), lp = heapP.pop(), n = heapD.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && heapD[c + 1] < heapD[c]) c++; if (heapD[c] >= ld) break; heapD[i] = heapD[c]; heapP[i] = heapP[c]; i = c; } heapD[i] = ld; heapP[i] = lp; } return [d, p]; };
  for (const s of starts) { dist[s] = 0; push(0, s); }
  const done = new Uint8Array(net.n);
  while (heapD.length) {
    const [d, p] = pop();
    if (done[p]) continue;
    done[p] = 1; order.push(p);
    const go = (q, w) => { const nd = d + w; if (nd <= limitM && nd < dist[q]) { dist[q] = nd; push(nd, q); } };
    for (let e = net.head[p]; e < net.head[p + 1]; e++) go(net.to[e], net.len[e]);
    if (along?.has(p)) for (const [q, m] of along.get(p)) go(q, m);
    const r = net.roadAt[p];
    if (r >= 0 && (mayCross(cross, net.roads[r].control) || (open && open.has(r)))) {
      const f = net.first[r], k = net.roads[r].arms.length;
      for (let c = f; c < f + k; c++) if (c !== p) go(c, ROAD_WIDTH);
    }
  }
  return { dist, order };
}
