// How would they get there? The walk with the fewest crossings of fast roads, and the best-protected ones.
import { gateList } from './places.js';
import { spanOf, push, pop } from './span.js';

const DETOUR = { signals: 400, marked: 1000, none: 3000 };   // how many extra metres are worth avoiding one crossing of this kind
const WEAKER = { signals: 0, marked: 1, none: 2 }, ROAD_WIDTH = 12;

export function routeTo(world, place) {
  if (!world?.ok || !place) return null;
  const { net, door } = world, goals = new Set(gateList(net, place)); if (!goals.size) return null;
  const tried = new Set(), hops = new Map();
  for (const r of world.options.extra || []) { const s = spanOf(net, r); s.roads.forEach((o) => tried.add(o)); if (s.hop) { const [a, b, m] = s.hop; hops.set(a, [b, m]); hops.set(b, [a, m]); } }
  const control = (r) => (tried.has(r) ? 'signals' : net.roads[r].control);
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
    if (r >= 0) for (let k = net.first[r]; k < net.first[r] + net.roads[r].arms.length; k++) if (k !== p) go(k, ROAD_WIDTH + DETOUR[control(r)]);
    if (hops.has(p)) go(...hops.get(p));
  }
  if (end < 0) return null;
  const path = []; for (let p = end; p >= 0; p = from[p]) path.push(p);
  path.reverse();
  let metres = 0; const line = [], crosses = [];
  path.forEach((p, i) => {
    const q = path[i - 1], r = net.roadAt[p];
    if (i && r >= 0 && r === net.roadAt[q]) {
      const R = net.roads[r], last = crosses[crosses.length - 1], here = { x: R.x, y: R.y, names: [...R.names], speed: R.speed, control: control(r), at: metres }; metres += ROAD_WIDTH;
      // the two halves of one road are one crossing, as good as its weaker half
      if (last && here.at - last.at < 60 && last.names.some((n) => R.names.has(n))) { if (WEAKER[here.control] > WEAKER[last.control]) last.control = here.control; last.speed = Math.max(last.speed, here.speed); } else crosses.push(here);
      return;
    }
    if (i) metres += Math.hypot(net.x[p] - net.x[q], net.y[p] - net.y[q]);
    line.push([net.x[p], net.y[p]]);
  });
  return { metres: Math.round(metres), line, crosses: crosses.map(({ at, ...c }) => c) };
}

// A fast road that simply stops, with no street going on from there, stops because the map does. Nobody walks around that end.
function isLooseEnd(net, p) {
  const r = net.roadAt[p]; if (r < 0 || net.roads[r].arms.length !== 1) return false;
  for (let e = net.head[p]; e < net.head[p + 1]; e++) if (net.roadAt[net.to[e]] !== net.roads[r].arms[0].to) return false;
  return true;
}
