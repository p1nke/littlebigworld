// Made-up children on the real street network. They play, walk to places, stand at the edge, walk along the fast road on
// their own pavement, and some of them really cross it. Used to test the alarm. It is not a claim about what children do.
//
// The engine draws a fast road as one line. Here both pavements get their true place beside it, 4.5 to 10 m from the middle.
import { barriersOf, PAVEMENT } from '../engine/network.js';
import { mayCross } from '../engine/rules.js';
import { segmentsCross, pointInRing, angleOf } from '../engine/geo.js';
import { reach } from '../engine/reach.js';
import { between } from './noise.js';

// Everything that was assumed about the children.
export const CHILD = {
  outing: [60, 150],                                               // minutes
  does: { place: 40, yard: 25, along: 15, edge: 10, friend: 10 },  // of 100 things they do
  likes: { playground: 3, park: 3, pitch: 2, water_play: 1, ice_cream: 1, primary: 1, shop: 1, library: 0.5 },
  play: [10, 40], edge: [3, 15], friend: [15, 45], shop: [4, 12],  // minutes
  along: [100, 400],                                               // metres along the fast road
  walk: [0.8, 1.5], run: [2, 3.2],                                 // metres per second
  home: 5,                                                         // minutes indoors before and after
};
export const DOING = ['home', 'walking', 'playing', 'at the edge', 'along the fast road', 'indoors', 'on the road', 'beyond', 'too far'];
const [HOME, WALK, PLAY, EDGE, ALONG, INDOORS, ROAD, BEYOND, TOOFAR] = DOING.keys();
const HALF = { trunk: [7, 10], primary: [6.5, 10], secondary: [5.5, 9], tertiary: [5, 8] };   // metres from the middle of the road to the middle of the pavement
const share = (text) => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };   // 0..1, always the same for the same road
const pick = (r, list, weight = () => 1) => { let sum = 0; for (const e of list) sum += weight(e); let at = r() * sum; for (const e of list) if ((at -= weight(e)) <= 0) return e; return list[list.length - 1]; };

// Is there another fast road just beside this pavement, running the same way? Then it is the strip between two carriageways, and nobody walks there.
function betweenCarriageways(net, i) {
  const known = (net._strips ||= new Uint8Array(net.segments.a.length)); if (known[i]) return known[i] === 2;
  const s = net.segments, a = s.a[i], b = s.b[i], dx = net.x[b] - net.x[a], dy = net.y[b] - net.y[a], L = Math.hypot(dx, dy) || 1, ux = (-dy / L) * s.side[i], uy = (dx / L) * s.side[i];
  const strip = !!parallelRoad(net, (net.x[a] + net.x[b]) / 2, (net.y[a] + net.y[b]) / 2, ux, uy, 25); known[i] = strip ? 2 : 1;
  return strip;
}
// The farthest fast road that runs across the line of sight from (x, y) towards (ux, uy), within `far` metres.
function parallelRoad(net, x, y, ux, uy, far) {
  let best = null;
  const ax = x + ux, ay = y + uy, bx = x + ux * far, by = y + uy * far;
  for (const c of barriersOf(net).along(ax, ay, bx, by)) {
    if (c[4] < 0 || !segmentsCross(ax, ay, bx, by, c[0], c[1], c[2], c[3])) continue;
    const ex = c[2] - c[0], ey = c[3] - c[1], M = Math.hypot(ex, ey) || 1;
    if (Math.abs(ex * ux + ey * uy) / M > 0.45) continue;             // not running the same way as our road
    const d = ((c[0] - x) * ey - (c[1] - y) * ex) / (ux * ey - uy * ex);
    if (!best || d > best.d) best = { d, road: Math.hypot(c[0] - bx, c[1] - by) < Math.hypot(c[2] - bx, c[3] - by) ? c[4] : c[5] };
  }
  return best;
}

// The part of the network around one home (`around` metres on foot), with true places for the pavements.
// `half`: metres from the middle of every fast road to its pavements, for somebody who only knows the map and has to guess.
export function groundOf(world, { around = 1500, half: guess = 0 } = {}) {
  const { net, options } = world, s = net.segments, local = new Int32Array(net.n).fill(-1), of = reach(net, world.door.point, { limitM: around, cross: 'anywhere' }).order;
  of.forEach((p, i) => { local[p] = i; });
  const n = of.length, half = (w) => guess || between(() => share(w.name || w.id), HALF[w.highway.replace('_link', '')] || [4.5, 6.5]);
  const xs = new Float64Array(n), ys = new Float64Array(n), road = new Int32Array(n), inside = new Uint8Array(n), links = Array.from({ length: n }, () => []);
  of.forEach((p, i) => { [xs[i], ys[i]] = standingAt(net, p, half); road[i] = net.roadAt[p]; inside[i] = world.dist[p] < Infinity ? 1 : 0; });
  for (let e = 0; e < s.a.length; e++) {
    const a = local[s.a[e]], b = local[s.b[e]];
    if (a < 0 || b < 0 || (s.kind[e] === PAVEMENT && betweenCarriageways(net, e))) continue;
    const len = Math.hypot(xs[a] - xs[b], ys[a] - ys[b]), w = net.ways[s.way[e]], kind = s.kind[e] === PAVEMENT ? 'pavement' : w.path ? 'path' : 'street';
    links[a].push({ to: b, len, kind }); links[b].push({ to: a, len, kind });
  }
  const corners = (i) => { const r = road[i]; if (r < 0) return []; const out = []; for (let c = net.first[r]; c < net.first[r] + net.roads[r].arms.length; c++) if (c !== of[i] && local[c] >= 0) out.push(local[c]); return out; };
  const ground = { world, net, n, of, local, xs, ys, road, inside, links, corners, door: local[world.door.point], mayCrossAt: (i) => mayCross(options.cross, net.roads[road[i]].control) };
  // where the child itself can get, without the strips between carriageways
  const own = spread(ground, ground.door, { ok: (j) => inside[j], cross: (i) => (ground.mayCrossAt(i) ? 12 : Infinity) });
  ground.reached = [...own.cost.keys()].filter((i) => own.cost[i] < Infinity);
  ground.metres = own.cost;
  ground.spots = leavingSpots(ground);
  return ground;
}

// Where somebody at this network point stands: on the pavement in its corner of the fast road, or on the street itself.
function standingAt(net, p, half) {
  const r = net.roadAt[p]; if (r < 0) return [net.x[p], net.y[p]];
  const { x, y, arms } = net.roads[r], k = p - net.first[r]; if (arms.length < 2) return [x, y];
  const a = arms[k], b = arms[(k + 1) % arms.length], open = (b.angle - a.angle + 2 * Math.PI) % (2 * Math.PI), h = (half(net.ways[a.way]) + half(net.ways[b.way])) / 2, d = Math.min(2.5 * h, h / Math.max(0.2, Math.sin(open / 2)));
  return [x + d * Math.cos(a.angle + open / 2), y + d * Math.sin(a.angle + open / 2)];
}

// Shortest ways from one point to all others. `ok(j)`: may they be at j? `cross(i)`: extra metres for crossing the fast road at i.
export function spread(ground, from, { ok = () => true, cross = () => Infinity, limit = Infinity } = {}) {
  const { n, links, road, corners, xs, ys } = ground, cost = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), heap = [[0, from]];
  cost[from] = 0;
  while (heap.length) {
    const [d, i] = heap[0], last = heap.pop();
    if (heap.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[k] = heap[c]; k = c; } heap[k] = last; }
    if (d > cost[i]) continue;
    const go = (j, w) => { const nd = d + w; if (nd < cost[j] && nd <= limit && ok(j)) { cost[j] = nd; prev[j] = i; let k = heap.length; heap.push([nd, j]); while (k) { const u = (k - 1) >> 1; if (heap[u][0] <= nd) break; heap[k] = heap[u]; k = u; } heap[k] = [nd, j]; } };
    for (const l of links[i]) go(l.to, l.len);
    if (road[i] >= 0) { const extra = cross(i); if (extra < Infinity) for (const j of corners(i)) go(j, extra + Math.hypot(xs[i] - xs[j], ys[i] - ys[j])); }
  }
  return { cost, prev };
}
const wayTo = (s, to) => { const out = [to]; while (s.prev[out[0]] >= 0) out.unshift(s.prev[out[0]]); return out; };

// Every place where stepping over the fast road means leaving: { near, far } ground points, far side of both carriageways if there are two.
function leavingSpots(ground) {
  const { net, local, reached, inside, road, xs, ys, of } = ground, out = [];
  for (const i of reached) {
    if (road[i] < 0 || ground.mayCrossAt(i) || !ground.links[i].some((l) => l.kind === 'pavement')) continue;
    for (const j of ground.corners(i)) {
      if (inside[j]) continue;
      const L = Math.hypot(xs[j] - xs[i], ys[j] - ys[i]) || 1, ux = (xs[j] - xs[i]) / L, uy = (ys[j] - ys[i]) / L, other = parallelRoad(net, net.x[of[i]], net.y[of[i]], ux, uy, 40);
      let far = j;
      if (other) far = local[net.cornerFacing(other.road, angleOf(0, 0, ux, uy))];
      if (far < 0 || inside[far] || !ground.links[far].length) continue;
      out.push({ near: i, far, width: Math.hypot(xs[far] - xs[i], ys[far] - ys[i]), metres: ground.metres[i], two: !!other });
    }
  }
  return out;
}

// Writes down where a child is, once per second.
function diary(ground, r) {
  const { net } = ground, x = [], y = [], doing = [], indoors = [], walls = barriersOf(net);
  let px = 0, py = 0, rest = 0, running = 0; const usual = between(r, CHILD.walk);
  const put = (what, inn = 0) => { x.push(px); y.push(py); doing.push(what); indoors.push(inn); };
  const pace = () => { if (running > 0) running--; else if (r() < 1 / 300) running = 10 + 20 * r(); return running > 0 ? between(r, CHILD.run) : usual * (0.85 + 0.3 * r()); };
  const me = {
    x, y, doing, indoors,
    at: (nx, ny) => { px = nx; py = ny; },
    stay(seconds, what, inn = 0) { for (let t = 0; t < seconds; t++) put(what, inn); },
    // walks in a straight line; `steady`: no stopping, as on a road
    go(tx, ty, what, steady = false) {
      for (;;) {
        const d = Math.hypot(tx - px, ty - py); if (d < 0.05) return;
        if (!steady) { if (rest > 0) { rest--; put(what); continue; } if (r() < 1 / 90) rest = 3 + 22 * r(); }
        const v = steady ? Math.max(1, usual) * (running > 0 ? 2 : 1) : pace(), step = Math.min(d, v);
        px += ((tx - px) / d) * step; py += ((ty - py) / d) * step;
        if (step === d && d < v * 0.5) return;                       // the rest of this second belongs to the next stretch
        put(what);
      }
    },
    // follows network points; on slow streets a few metres to one side of the middle
    follow(points, what = WALK) {
      const side = (r() < 0.5 ? 1 : -1) * between(r, [2.5, 5]);
      for (let k = 1; k < points.length; k++) {
        const a = points[k - 1], b = points[k], link = ground.links[a].find((l) => l.to === b), next = k + 1 < points.length && ground.links[b].find((l) => l.to === points[k + 1]);
        if (!link) { if (!ground.mayCrossAt(a) && what === WALK) throw new Error('a child that stays inside must not cross here'); me.stay(Math.floor(40 * r()), what); me.go(ground.xs[b], ground.ys[b], what, true); continue; }
        let gx = ground.xs[b], gy = ground.ys[b]; const along = next || link;
        if (ground.road[b] < 0 && along.kind === 'street') {
          const [p, q] = next ? [b, points[k + 1]] : [a, b], dx = ground.xs[q] - ground.xs[p], dy = ground.ys[q] - ground.ys[p], L = Math.hypot(dx, dy) || 1, ox = gx - (dy / L) * side, oy = gy + (dx / L) * side;
          if (roomFrom(walls, ox, oy) > 5 && !crosses(walls, gx, gy, ox, oy)) { gx = ox; gy = oy; }
        }
        me.go(gx, gy, what === WALK && link.kind === 'pavement' ? ALONG : what);
      }
    },
    // runs about within `radius` of a spot (and inside `ring`), never over a fast road and never closer than 5 m to its middle
    play(cx, cy, radius, seconds, what, ring = null) {
      const end = x.length + seconds;
      while (x.length < end) {
        let tx = cx, ty = cy;
        for (let tries = 0; tries < 12; tries++) { const a = 2 * Math.PI * r(), d = radius * Math.sqrt(r()), qx = cx + d * Math.cos(a), qy = cy + d * Math.sin(a); if ((!ring || pointInRing(qx, qy, ring)) && roomFrom(walls, qx, qy) > 5 && !crosses(walls, px, py, qx, qy)) { tx = qx; ty = qy; break; } }
        if (crosses(walls, px, py, tx, ty)) { me.stay(20, what); continue; }
        me.go(tx, ty, what); me.stay(Math.floor(40 * r() * r()), what);
      }
    },
    done: (extra) => ({ x: Float32Array.from(x), y: Float32Array.from(y), doing: Uint8Array.from(doing), indoors: Uint8Array.from(indoors), ...extra }),
  };
  return me;
}
const crosses = (walls, ax, ay, bx, by) => walls.along(ax, ay, bx, by).some((b) => segmentsCross(ax, ay, bx, by, b[0], b[1], b[2], b[3]));
// metres to the nearest fast road or railway line, looking no further than 30 m
export function roomFrom(walls, x, y, far = 30) {
  let best = far;
  for (const [ax, ay, bx, by] of walls.along(x - far, y - far, x + far, y + far)) { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy)); }
  return best;
}

// One outing of a child who never leaves. Starts and ends indoors at home.
export function quietOuting(ground, r, { minutes = between(r, CHILD.outing), end = null } = {}) {
  const { world, net, door, xs, ys } = ground, me = diary(ground, r), walls = barriersOf(net), stop = minutes * 60;
  let at = door;
  const inside = { ok: (j) => ground.inside[j] === 1, cross: (i) => (ground.mayCrossAt(i) ? 12 : Infinity) };
  const walkTo = (p) => { if (p !== at) me.follow(wayTo(spread(ground, at, inside), p)); at = p; };
  const nearer = (metres) => (i) => Math.exp(-ground.metres[i] / metres);
  const does = {
    place() {
      const places = (world.places || []).filter((p) => p.status === 'inside' && CHILD.likes[p.kind]); if (!places.length) return does.yard();
      const p = pick(r, places, (q) => CHILD.likes[q.kind] * Math.exp(-q.metres / 500)), gates = p.gates.map((g) => ground.local[g]).filter((g) => g >= 0 && ground.metres[g] < Infinity); if (!gates.length) return;
      walkTo(pick(r, gates));
      if (p.kind === 'shop' || p.kind === 'library') return me.stay(60 * between(r, CHILD.shop), INDOORS, 1);
      if (p.kind === 'ice_cream') return me.play(xs[at], ys[at], 6, 60 * between(r, [3, 8]), PLAY);
      const mid = p.ring && !crosses(walls, xs[at], ys[at], p.x, p.y) && pointInRing(p.x, p.y, p.ring) ? [p.x, p.y] : [xs[at], ys[at]];
      me.play(...mid, 25, 60 * between(r, CHILD.play), PLAY, mid[0] === p.x ? p.ring : null); me.go(xs[at], ys[at], WALK);
    },
    yard() {   // behind or beside the houses, up to 45 m off the street
      const near = ground.reached.filter((i) => ground.road[i] < 0), i = near.length ? pick(r, near, nearer(120)) : at; walkTo(i);
      let cx = xs[i], cy = ys[i];
      for (let k = 0; k < 20; k++) { const a = 2 * Math.PI * r(), d = between(r, [8, 45]), qx = xs[i] + d * Math.cos(a), qy = ys[i] + d * Math.sin(a); if (roomFrom(walls, qx, qy) > 10 && !crosses(walls, xs[i], ys[i], qx, qy)) { cx = qx; cy = qy; break; } }
      me.go(cx, cy, WALK); me.play(cx, cy, 12, 60 * between(r, CHILD.play), PLAY); me.go(xs[i], ys[i], WALK);
    },
    edge() {
      if (!ground.spots.length) return does.yard();
      walkTo(pick(r, ground.spots, (s) => Math.exp(-s.metres / 400)).near); me.play(xs[at], ys[at], 4, 60 * between(r, CHILD.edge), EDGE); me.go(xs[at], ys[at], EDGE);
    },
    along() {
      if (!ground.spots.length) return does.yard();
      walkTo(pick(r, ground.spots, (s) => Math.exp(-s.metres / 400)).near);
      const goal = between(r, CHILD.along), trail = [at], seen = new Set(trail); let m = 0;
      while (m < goal) { const l = ground.links[at].find((e) => e.kind === 'pavement' && ground.inside[e.to] && !seen.has(e.to)); if (!l) break; m += l.len; at = l.to; seen.add(at); trail.push(at); }
      me.follow(trail);
    },
    friend() { walkTo(pick(r, ground.reached, nearer(300))); me.stay(60 * between(r, CHILD.friend), INDOORS, 1); },
  };
  me.at(world.home.x, world.home.y); me.stay(60 * CHILD.home, HOME, 1); me.go(xs[door], ys[door], WALK);
  const names = Object.keys(CHILD.does);
  while (me.x.length < stop) does[pick(r, names, (k) => CHILD.does[k])]();
  if (end !== null) { walkTo(end); return { me, at }; }
  walkTo(door); me.go(world.home.x, world.home.y, WALK); me.stay(60 * CHILD.home, HOME, 1);
  return me.done({ left: null });
}

// One outing that ends with leaving. kind:
//   'on'   crosses a fast road where it is not allowed, walks on 150 to 500 m and stays there
//   'back' crosses, spends 10 to 60 s on the far side and comes straight back
//   'far'  crosses nothing, but walks further from home than allowed
// `left` = { from, over, back } in seconds: first step off the pavement, far pavement reached, own pavement reached again (or null).
export function leavingOuting(ground, r, kind = 'on', { lead = between(r, [10, 25]), after = 15 } = {}) {
  const { xs, ys, inside } = ground;
  if (kind === 'far') return tooFar(ground, r, lead, after);
  for (let tries = 0; tries < 40; tries++) {
    if (!ground.spots.length) return null;
    const spot = pick(r, ground.spots), out = spread(ground, spot.far, { ok: (j) => !inside[j], cross: () => 60, limit: 700 });
    const ends = [...out.cost.keys()].filter((i) => out.cost[i] >= 150 && out.cost[i] <= 500); if (!ends.length) continue;
    const { me } = quietOuting(ground, r, { minutes: lead, end: spot.near }), from = me.x.length;
    me.go(xs[spot.far], ys[spot.far], ROAD, true);
    const over = me.x.length; let back = null, trail = null;
    if (kind === 'back') {
      me.stay(between(r, [10, 60]), BEYOND);
      me.go(xs[spot.near], ys[spot.near], ROAD, true); back = me.x.length; me.play(xs[spot.near], ys[spot.near], 5, 60 * after, EDGE);
    } else {
      trail = wayTo(out, pick(r, ends)); me.follow(trail, BEYOND); const e = trail[trail.length - 1]; me.play(xs[e], ys[e], 15, Math.max(60, from + 60 * after - me.x.length), BEYOND);
    }
    return me.done({ left: { from, over, back, kind, width: spot.width, two: spot.two, x: xs[spot.near], y: ys[spot.near] } });
  }
  return null;
}
function tooFar(ground, r, lead, after) {
  const { world, inside, xs, ys } = ground, all = spread(ground, ground.door, { cross: (i) => (ground.mayCrossAt(i) ? 12 : Infinity), limit: world.options.limitM + 400 });
  const ends = [...all.cost.keys()].filter((i) => !inside[i] && all.cost[i] < Infinity && all.cost[i] > world.options.limitM + 150); if (!ends.length) return null;
  const trail = wayTo(all, pick(r, ends)), last = trail.findIndex((p) => !inside[p]) - 1; if (last < 0) return null;
  const { me } = quietOuting(ground, r, { minutes: lead, end: trail[last] }), from = me.x.length;
  me.follow(trail.slice(last), TOOFAR); const e = trail[trail.length - 1]; me.play(xs[e], ys[e], 15, Math.max(60, from + 60 * after - me.x.length), TOOFAR);
  return me.done({ left: { from, over: from, back: null, kind: 'far', width: 0, two: false, x: xs[trail[last]], y: ys[trail[last]] } });
}
