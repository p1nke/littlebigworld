// How would they get there? The walk with the fewest crossings of fast roads, and the best-protected ones.
import { gatesOf } from './places.js';

const COST = { signals: 1000, marked: 3000, none: 10000 };   // metres of detour one crossing is worth
const ROAD_WIDTH = 12;

export function routeTo(world, place) {
  if (!world?.ok || !place) return null;
  const { net, door } = world, goals = new Set(place.gates || gatesOf(net, place));
  if (!goals.size) return null;
  const cost = new Float64Array(net.n).fill(Infinity), from = new Int32Array(net.n).fill(-1), done = new Uint8Array(net.n), heap = [[0, door.point]];
  cost[door.point] = 0; let end = -1;
  while (heap.length) {
    const [c, p] = pop(heap);
    if (done[p]) continue;
    done[p] = 1;
    if (goals.has(p)) { end = p; break; }
    if (p !== door.point && isLooseEnd(net, p)) continue;
    const go = (q, w) => { if (c + w < cost[q]) { cost[q] = c + w; from[q] = p; push(heap, [c + w, q]); } };
    for (let e = net.head[p]; e < net.head[p + 1]; e++) go(net.to[e], net.len[e]);
    const r = net.roadAt[p];
    if (r >= 0) { const R = net.roads[r]; for (let k = net.first[r]; k < net.first[r] + R.arms.length; k++) if (k !== p) go(k, ROAD_WIDTH + COST[R.control]); }
  }
  if (end < 0) return null;
  const path = []; for (let p = end; p >= 0; p = from[p]) path.push(p);
  path.reverse();
  let metres = 0; const line = [], crosses = [];
  path.forEach((p, i) => {
    const q = path[i - 1], r = net.roadAt[p], sameSpot = i && r >= 0 && r === net.roadAt[q];
    if (sameSpot) { const R = net.roads[r]; metres += ROAD_WIDTH; crosses.push({ x: R.x, y: R.y, names: [...R.names], speed: R.speed, control: R.control }); return; }
    if (i) metres += Math.hypot(net.x[p] - net.x[q], net.y[p] - net.y[q]);
    line.push([net.x[p], net.y[p]]);
  });
  return { metres: Math.round(metres), line, crosses };
}

// A fast road that simply stops, with no street going on from there, stops because the map does. Nobody walks around that end.
function isLooseEnd(net, p) {
  const r = net.roadAt[p]; if (r < 0 || net.roads[r].arms.length !== 1) return false;
  for (let e = net.head[p]; e < net.head[p + 1]; e++) if (net.roadAt[net.to[e]] !== net.roads[r].arms[0].to) return false;
  return true;
}

function push(h, v) { let i = h.length; h.push(v); while (i) { const j = (i - 1) >> 1; if (h[j][0] <= v[0]) break; h[i] = h[j]; i = j; } h[i] = v; }
function pop(h) {
  const top = h[0], last = h.pop(), n = h.length;
  if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && h[c + 1][0] < h[c][0]) c++; if (h[c][0] >= last[0]) break; h[i] = h[c]; i = c; } h[i] = last; }
  return top;
}
