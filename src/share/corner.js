// The spot a letter names. The best crossing often lies right outside the front door, so a letter never uses that point
// as it is: it moves to the nearest street corner, and everything said about it is worked out from the corner alone.
import { worldAt } from '../engine/world.js';
import { placesIn } from '../engine/places.js';
import { whoElse } from '../engine/crossings.js';
import { mayCross } from '../engine/rules.js';

const NEAR = 160;      // how far along the road a corner may be, metres
const known = new WeakMap();

// → { road, names, corner, lat, lon, x, y, speed, control, before, after, opens }: two worlds that both start at the corner, not at a home
export function cornerOf(world, crossing) {
  if (!world?.ok || !crossing) return null;
  const mine = known.get(world) || new Map(), key = crossing.road; known.set(world, mine);
  if (!mine.has(key)) mine.set(key, look(world, crossing));
  return mine.get(key);
}

function look(world, crossing) {
  const { net, dist } = world, side = (r) => { for (let c = net.first[r], k = 0; k < net.roads[r].arms.length; k++, c++) if (dist[c] < Infinity) return k; return -1; };
  const streets = streetsAt(net), names = new Set(crossing.names), here = net.roads[crossing.road], near = [];
  net.roads.forEach((r, i) => {
    const d = Math.hypot(r.x - here.x, r.y - here.y); if (d >= NEAR || !streets.has(i) || !r.arms.length || mayCross(world.options.cross, r.control)) return;
    if (names.size ? ![...r.names].some((n) => names.has(n)) : r.names.size) return;
    if (side(i) < 0 || ![...Array(r.arms.length).keys()].some((k) => dist[net.first[i] + k] === Infinity)) return;
    near.push([d, i]);
  });
  // the nearest corner where a crossing really opens something; if none does, the nearest corner; if there is no corner, the point itself
  const tried = near.sort((a, b) => a[0] - b[0]).slice(0, 4).map(([, i]) => i).concat(crossing.road).map((i) => standAt(world, i, side(i), names, streets)).filter(Boolean);
  return tried.find((c) => c.gain > 0 || c.opens.length) || tried[0] || null;
}

function standAt(world, r, k, names, streets) {
  const { net } = world, R = net.roads[r]; if (k < 0) return null;
  // stand three metres into the child's own corner of the crossroads
  const a = R.arms[k].angle, b = R.arms[(k + 1) % R.arms.length].angle, mid = a + (((b - a + 2 * Math.PI) % (2 * Math.PI)) || 2 * Math.PI) / 2, from = net.proj.toLatLon(R.x + 3 * Math.cos(mid), R.y + 3 * Math.sin(mid));
  const base = { ...world.options, extra: null }, before = worldAt(net, from, base), after = worldAt(net, from, { ...base, extra: new Set([r]) });
  if (!before.ok || !after.ok) return null;
  before.places = placesIn(before, world.places || []); after.places = placesIn(after, world.places || []);
  const had = new Set(before.places.filter((p) => p.status === 'inside').map((p) => p.id)), opens = after.places.filter((p) => p.status === 'inside' && !had.has(p.id));
  const all = [...R.names], road = all.find((n) => names.has(n)) || all[0] || '', corner = (streets.get(r) || []).find((n) => n !== road) || all.find((n) => n !== road) || '';
  return { road: r, names: all, name: road, corner, ...net.proj.toLatLon(R.x, R.y), x: R.x, y: R.y, speed: R.speed, control: R.control, gain: after.hectares - before.hectares, before, after, opens };
}

// Named ordinary streets that meet a fast road, by point of the fast road.
function streetsAt(net) {
  if (net._corners) return net._corners;
  const key = (x, y) => Math.round(x * 10) + ',' + Math.round(y * 10), at = new Map(), out = new Map();
  net.roads.forEach((r, i) => at.set(key(r.x, r.y), i));
  for (const w of net.ways) if (w.cls === 'slow' && !w.path && w.name && w.highway !== 'service') for (const [x, y] of w.line) { const r = at.get(key(x, y)); if (r !== undefined && !out.get(r)?.includes(w.name)) out.set(r, [...(out.get(r) || []), w.name]); }
  return (net._corners = out);
}

// Kilometres of streets that would gain a walk, for a letter. The map has to reach twice the walk around the corner; if it does not, the
// number would be a guess, so there is none. `wide` = { net, places } of a bigger map around the corner, when the app has loaded one.
export function gainOf(world, spot, wide = null) {
  const net = wide?.net || world.net, places = wide?.places || world.places || [], [x, y] = net.proj.toXY(spot.lat, spot.lon), need = 2 * world.options.limitM;
  // single long roads stick out of every map, so the edge is where the outermost hundredth of all points begins
  const edge = (v) => { const a = Float64Array.from(v).sort(); return [a[Math.floor(a.length * 0.01)], a[Math.floor(a.length * 0.99)]]; }, [x0, x1] = edge(net.x), [y0, y1] = edge(net.y);
  if (Math.min(x - x0, x1 - x, y - y0, y1 - y) < need * 0.95) return null;
  return whoElse(net, spot, places, world.options);
}
