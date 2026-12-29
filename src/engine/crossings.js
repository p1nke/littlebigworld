// Which single safe crossing would make this child's world grow the most?
import { reach } from './reach.js';
import { mayCross } from './rules.js';
import { squaresOf, HA_PER_SQUARE } from './world.js';

export function bestCrossings(world, places = [], { top = 3, apartM = 150 } = {}) {
  const { net, dist, order, options, door } = world, seen = new Set(), found = [];
  const had = squaresOf(net, order, dist);
  for (const p of order) {
    const r = net.roadAt[p];
    if (r < 0 || seen.has(r) || mayCross(options.cross, net.roads[r].control)) continue;
    seen.add(r);
    const f = net.first[r], k = net.roads[r].arms.length; let other = false;
    for (let c = f; c < f + k; c++) if (dist[c] === Infinity) other = true;
    if (!other || k < 2) continue;
    const w = reach(net, door.point, { ...options, extra: new Set([r]) }), gain = (squaresOf(net, w.order, w.dist).size - had.size) * HA_PER_SQUARE;
    if (gain <= 0) continue;
    const opens = []; for (const pl of places) if (pl.status === 'cut-off' && pl.gates.some((g) => w.dist[g] < Infinity)) opens.push(pl);
    const R = net.roads[r]; found.push({ road: r, x: R.x, y: R.y, ...net.proj.toLatLon(R.x, R.y), names: [...R.names], speed: R.speed, gain, opens, metres: Math.round(dist[p]) });
  }
  found.sort((a, b) => b.gain + 3 * b.opens.length - (a.gain + 3 * a.opens.length) || a.metres - b.metres);
  const out = []; for (const c of found) { if (out.every((o) => Math.hypot(o.x - c.x, o.y - c.y) > apartM)) out.push(c); if (out.length >= top) break; }
  return out;
}
