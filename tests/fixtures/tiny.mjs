// Tiny hand-made maps in metres, and an independent way to check that nobody got across a fast road.
import { buildNetwork, doorstep } from '../../src/engine/network.js';
import { reach } from '../../src/engine/reach.js';

const LAT = 51, LON = 12, KX = 111320 * Math.cos((LAT * Math.PI) / 180), KY = 110574;
export const ORIGIN = { lat: LAT, lon: LON };
export const at = (x, y) => ({ lat: LAT + y / KY, lon: LON + x / KX });
export const FAST = { highway: 'primary', maxspeed: '50', name: 'Main Road' };
export const SLOW = { highway: 'residential', maxspeed: '30' };

// town({ a: [0, 0], b: [10, 0, { highway: 'crossing' }] }, [['a b', FAST], ['b c', SLOW, 77]]) – names become ids in order: a = 1, b = 2, …
// A name used in a way but not listed is a point missing from the data.
export function town(points, ways, more = {}) {
  const names = Object.keys(points), id = (n) => (names.includes(n) ? names.indexOf(n) + 1 : 9000 + n.charCodeAt(0));
  return { ...more, elements: [...names.map((n) => ({ type: 'node', id: id(n), ...at(points[n][0], points[n][1]), ...(points[n][2] ? { tags: points[n][2] } : {}) })), ...ways.map(([list, tags, wid], i) => ({ type: 'way', id: wid ?? 100 + i, nodes: list.split(' ').filter(Boolean).map(id), tags }))] };
}
export const idOf = (points, n) => Object.keys(points).indexOf(n) + 1;

// What can a child who lives at (x, y) reach? near(x, y) = metres walked to the closest reached point within 3 m, or null
export function walk(osm, [x, y], options = {}, extra = null) {
  const net = buildNetwork(osm, ORIGIN, options), door = doorstep(net, x, y); if (!door) return { net, door: null, got: () => false, gotSide: () => false, order: [] };
  const w = reach(net, door.point, { limitM: 800, ...options, extra });
  return { net, door, ...w, got: (a, b, r = 3) => w.order.some((p) => net.roadAt[p] < 0 && Math.hypot(net.x[p] - a, net.y[p] - b) <= r), gotSide: (a, b) => w.order.some((p) => net.roadAt[p] >= 0 && Math.hypot(net.x[p] - a, net.y[p] - b) < 13 && net.cornerFacing(net.roadAt[p], Math.atan2(b - net.y[p], a - net.x[p]) + (b < net.y[p] ? Math.PI * 2 : 0)) === p) };
}
export const reachedLinks = ({ net, dist }) => { const s = net.segments, out = []; for (let i = 0; i < s.a.length; i++) if (dist[s.a[i]] < Infinity && dist[s.b[i]] < Infinity) out.push(i); return out; };

// Paint spreads from home and stops at every fast road. Whatever a child reaches on the ground has to be painted.
// lines: [ax, ay, bx, by], drawn so that paint cannot slip through diagonally.
export function paint(lines, [hx, hy], R, step = 1) {
  const n = Math.ceil((2 * R) / step), wall = new Uint8Array(n * n), wet = new Uint8Array(n * n), cell = (v) => Math.floor((v + R) / step);
  for (const [ax, ay, bx, by] of lines) { const m = Math.ceil(Math.hypot(bx - ax, by - ay) / step * 3) || 1; let pi = -9, pj = -9; for (let k = 0; k <= m; k++) { const i = cell(ax + ((bx - ax) * k) / m), j = cell(ay + ((by - ay) * k) / m); if (i !== pi && j !== pj && pi > -9 && j >= 0 && j < n && pi >= 0 && pi < n) wall[j * n + pi] = 1; if (i >= 0 && j >= 0 && i < n && j < n) wall[j * n + i] = 1; pi = i; pj = j; } }
  const todo = [cell(hy) * n + cell(hx)]; wet[todo[0]] = 1;
  while (todo.length) { const c = todo.pop(), i = c % n; for (const d of [i ? c - 1 : -1, i < n - 1 ? c + 1 : -1, c - n, c + n]) if (d >= 0 && d < n * n && !wet[d] && !wall[d]) { wet[d] = 1; todo.push(d); } }
  // null: outside the picture or too close to a wall to say
  return (x, y) => { const i = cell(x), j = cell(y); if (i < 2 || j < 2 || i >= n - 2 || j >= n - 2) return null; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (wall[(j + a) * n + i + b]) return null; return !!wet[j * n + i]; };
}
