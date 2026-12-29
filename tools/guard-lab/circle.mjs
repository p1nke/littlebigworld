// Our shape against the circle that other apps use.
//   node tools/guard-lab/circle.mjs                                          (the four demo maps, a few homes each)
//   node tools/guard-lab/circle.mjs --map leipzig_all.json --homes homes29.json --count 600 [--cross none] [--out file.json]
import fs from 'node:fs';
import path from 'node:path';
import { areaOf } from '../../src/engine/index.js';
import { reach } from '../../src/engine/reach.js';
import { groundOf, spread } from '../../src/guard/walks.js';
import { random } from '../../src/guard/noise.js';
import { toNearest } from '../../src/guard/monitor.js';
import { args, readJson, openMap, homesOnDemo, at, mean, pct, seedOf, REPO, DEMOS } from './lib.mjs';

const STEP = 5, HA = (STEP * STEP) / 10000;

// Everything one home says about circles.
export function studyHome(world, seed) {
  const { home } = world, area = areaOf(world), ground = groundOf(world), r = random(seed), H = [home.x, home.y];
  const cells = []; for (let j = 0; j < area.h; j++) for (let i = 0; i < area.w; i++) if (area.on[j * area.w + i]) cells.push([area.x0 + i * area.step, area.y0 + j * area.step]);
  const cover = Math.max(...cells.map(([x, y]) => Math.hypot(x - H[0], y - H[1])));
  const split = splitter(world, area, H, cover);
  // the circle that covers the child's world, round the home, and the smallest one with a free middle
  const big = split(H, cover), free = smallestCircle(cells), bigFree = split(free.c, free.r);
  // the biggest circle without any fast road, round the home, and with a free middle that still has the home in it
  const none = Math.min(cover, split.toRoad(H[0], H[1])), small = split(H, none), best = emptiest(split, H, free.r, cover), smallFree = split(best.c, best.r);
  // the circle that fits the child's world best, whatever the parent would have to know to draw it
  const fit = bestFit(cells), fitted = split(fit.c, fit.r);
  // stepping over the nearest fast road, and over any of them, and walking on
  const spots = ground.spots.map((s) => ({ ...s, left: cover - Math.hypot(ground.xs[s.far] - H[0], ground.ys[s.far] - H[1]) })), nearest = spots.length ? spots.reduce((a, b) => (b.metres < a.metres ? b : a)) : null;
  const walks = []; for (let k = 0; k < 40 && walks.length < 20 && spots.length; k++) { const s = spots[Math.floor(r() * spots.length)], w = walkOn(ground, s, r); if (w) walks.push({ stays: w.every(([x, y]) => Math.hypot(x - H[0], y - H[1]) <= cover), after: firstOut(w, H, cover) }); }
  const plays = world.places.filter((p) => p.kind === 'playground' && p.status === 'inside');
  return { hectares: cells.length * HA, cover, big, bigFree, freeR: free.r, none, small, best: best.r, smallFree, fit: fit.iou, fitR: fit.r, fitted, nearest: nearest && nearest.left, nearestM: nearest && nearest.metres, spots: spots.map((s) => s.left), walks, playground: plays.length ? Math.hypot(plays[0].x - H[0], plays[0].y - H[1]) <= none : null };
}

// Splits any circle by what lies within 25 m of a street or path (the same yardstick as the child's world):
//   inside   the child's world
//   behind   near enough to walk to, but a fast road is in the way (what the app calls cut off)
//   far      too far to walk even if no road were in the way; `blocked` counts the part of behind and far where a fast road
//            makes the walk at least 100 m longer
//   none     no street within 25 m: yards, fields, water, railway land
function splitter(world, area, [hx, hy], cover) {
  const { net, dist, distIfSafe } = world, s = net.segments, R = cover * 2 + 50, w = Math.ceil((2 * R) / STEP), x0 = hx - R, y0 = hy - R, kind = new Uint8Array(w * w), road = new Uint8Array(w * w);
  const free = reach(net, world.door.point, { limitM: 4 * R, cross: 'anywhere' }).dist, own = reach(net, world.door.point, { limitM: 4 * R, cross: world.options.cross }).dist, blocked = (p) => own[p] > free[p] + 100;
  const X = (i) => x0 + i * STEP, Y = (j) => y0 + j * STEP, behind = [], far = [], farBlocked = [];
  for (let i = 0; i < s.a.length; i++) {
    const a = s.a[i], b = s.b[i]; if (Math.abs(net.x[a] - hx) > R || Math.abs(net.y[a] - hy) > R || (dist[a] < Infinity && dist[b] < Infinity)) continue;
    (distIfSafe[a] < Infinity && distIfSafe[b] < Infinity ? behind : blocked(a) && blocked(b) ? farBlocked : far).push({ ax: net.x[a], ay: net.y[a], bx: net.x[b], by: net.y[b], side: s.side[i] });
  }
  const B = areaOf({ ...world, streets: behind }), F = areaOf({ ...world, streets: far }), FB = areaOf({ ...world, streets: farBlocked });
  let all = 0;
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const x = X(i), y = Y(j); if (area.contains(x, y)) { kind[j * w + i] = 1; all++; } else if (B?.contains(x, y)) kind[j * w + i] = 2; else if (F?.contains(x, y)) kind[j * w + i] = 3; else if (FB?.contains(x, y)) kind[j * w + i] = 4; }
  for (const [ax, ay, bx, by, f] of net.barriers) {
    if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x0 + 2 * R || Math.max(ay, by) < y0 || Math.min(ay, by) > y0 + 2 * R || (f < 0 && isRail(net, ax, ay, bx, by))) continue;   // only fast roads and motorways, no railways
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2) || 1;
    for (let k = 0; k <= n; k++) { const i = Math.round((ax + ((bx - ax) * k) / n - x0) / STEP), j = Math.round((ay + ((by - ay) * k) / n - y0) / STEP); if (i >= 0 && j >= 0 && i < w && j < w) road[j * w + i] = 1; }
  }
  const gap = toNearest(road, 1, w, w).map((d) => d * STEP);
  const split = ([cx, cy], radius) => {
    const n = [0, 0, 0, 0, 0], i0 = Math.max(0, Math.floor((cx - radius - x0) / STEP)), i1 = Math.min(w - 1, Math.ceil((cx + radius - x0) / STEP)), j0 = Math.max(0, Math.floor((cy - radius - y0) / STEP)), j1 = Math.min(w - 1, Math.ceil((cy + radius - y0) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot(X(i) - cx, Y(j) - cy) <= radius) n[kind[j * w + i]]++;
    const sum = n.reduce((a, b) => a + b, 0) || 1; return { inside: n[1] / sum, behind: n[2] / sum, far: (n[3] + n[4]) / sum, blocked: (n[2] + n[4]) / sum, none: n[0] / sum, wrong: n[2] / (n[1] + n[2] || 1), covers: n[1] / all };
  };
  split.toRoad = (x, y) => gap[Math.round((y - y0) / STEP) * w + Math.round((x - x0) / STEP)];
  return split;
}
const railCache = new WeakMap();
function isRail(net, ax, ay, bx, by) {
  let set = railCache.get(net); if (!set) { set = new Set(); for (const w of net.ways) if (w.cls === 'rail') for (let i = 1; i < w.line.length; i++) set.add(w.line[i - 1].join() + '|' + w.line[i].join()); railCache.set(net, set); }
  return set.has(`${ax},${ay}|${bx},${by}`);
}

// Biggest circle that has the home in it and no fast road. Never bigger than needed to cover the child's world.
function emptiest(split, [hx, hy], cap, reachM) {
  let best = { c: [hx, hy], r: Math.min(cap, split.toRoad(hx, hy)) };
  for (let dy = -reachM; dy <= reachM; dy += 10) for (let dx = -reachM; dx <= reachM; dx += 10) { const x = hx + dx, y = hy + dy, r = Math.min(cap, split.toRoad(x, y)); if (r > best.r && Math.hypot(dx, dy) <= r) best = { c: [x, y], r }; }
  return best;
}
// Smallest circle round all points: step towards the farthest point, ever more gently (Badoiu and Clarkson).
function smallestCircle(points) {
  let cx = points[0][0], cy = points[0][1], r = 0; const every = points.filter((_, i) => i % 3 === 0);
  for (let k = 1; k <= 600; k++) { let f = null, d = -1; for (const p of every) { const e = (p[0] - cx) ** 2 + (p[1] - cy) ** 2; if (e > d) { d = e; f = p; } } cx += (f[0] - cx) / (k + 1); cy += (f[1] - cy) / (k + 1); }
  for (const p of points) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cy));
  return { c: [cx, cy], r };
}
// The circle with the best overlap (shared area divided by joint area).
function bestFit(cells) {
  const some = cells.filter((_, i) => i % 7 === 0), each = (cells.length / some.length) * STEP * STEP, xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]), x0 = xs.reduce((a, b) => Math.min(a, b)), x1 = xs.reduce((a, b) => Math.max(a, b)), y0 = ys.reduce((a, b) => Math.min(a, b)), y1 = ys.reduce((a, b) => Math.max(a, b));
  let best = { iou: 0 };
  const tryAt = (cx, cy) => { const d = Float64Array.from(some, ([x, y]) => Math.hypot(x - cx, y - cy)).sort(); for (let i = 0; i < d.length; i += 5) { const inn = (i + 1) * each, circle = Math.PI * d[i] ** 2, iou = inn / (some.length * each + Math.max(circle, inn) - inn); if (iou > best.iou) best = { iou, c: [cx, cy], r: d[i] }; } };
  for (let y = y0; y <= y1; y += 60) for (let x = x0; x <= x1; x += 60) tryAt(x, y);
  const [bx, by] = best.c; for (let dy = -45; dy <= 45; dy += 15) for (let dx = -45; dx <= 45; dx += 15) tryAt(bx + dx, by + dy);
  return best;
}
// Over the road and 150 to 500 m on, as points on the ground.
function walkOn(ground, spot, r) {
  const out = spread(ground, spot.far, { ok: (j) => !ground.inside[j], cross: () => 60, limit: 700 }), ends = []; for (let i = 0; i < ground.n; i++) if (out.cost[i] >= 150 && out.cost[i] <= 500) ends.push(i);
  if (!ends.length) return null;
  const trail = []; for (let p = ends[Math.floor(r() * ends.length)]; p >= 0; p = out.prev[p]) trail.unshift([ground.xs[p], ground.ys[p]]);
  return trail;
}
function firstOut(trail, [hx, hy], R) { let m = 0; for (let k = 0; k < trail.length; k++) { if (k) m += Math.hypot(trail[k][0] - trail[k - 1][0], trail[k][1] - trail[k - 1][1]); if (Math.hypot(trail[k][0] - hx, trail[k][1] - hy) > R) return m; } return null; }

function report(name, rows) {
  const has = rows.filter((r) => r.spots.length), q = (f, list = rows) => [0.25, 0.5, 0.75].map((p) => at(list.map(f), p)), show = (f, list) => { const [a, b, c] = q(f, list); return `${pct(b)} (${pct(a)} to ${pct(c)})`; }, m = (f, list) => { const [a, b, c] = q(f, list); return `${Math.round(b)} m (${Math.round(a)} to ${Math.round(c)})`; };
  const walks = has.flatMap((r) => r.walks), spots = has.flatMap((r) => r.spots);
  console.log(`\n${name}: ${rows.length} homes, ${has.length} with a fast road that holds them in. Middle home (middle half of the homes in brackets).`);
  console.log(`Circle round the home that covers the child's world: radius ${m((r) => r.cover)}`);
  console.log(`   of it: child's world ${show((r) => r.big.inside)}, behind a fast road ${show((r) => r.big.behind)}, too far to walk ${show((r) => r.big.far)}, no street near ${show((r) => r.big.none)}`);
  console.log(`   of the ground they could walk to if roads were safe, behind a fast road: ${show((r) => r.big.wrong)}; homes held in by a fast road only: ${show((r) => r.big.wrong, has)}`);
  console.log(`   a fast road in the way, near or far: ${show((r) => r.big.blocked)} of the circle`);
  console.log(`   behind a fast road or too far, together: ${show((r) => r.big.behind + r.big.far)}; as a share of all ground near a street: ${show((r) => (r.big.behind + r.big.far) / (1 - r.big.none))}`);
  console.log(`   smallest covering circle with a free middle: radius ${m((r) => r.freeR)}, behind a fast road ${show((r) => r.bigFree.behind)}`);
  console.log(`Stepping over the nearest fast road and still in the circle: ${pct(mean(has.map((r) => +(r.nearest > 0))), 1)} of homes; metres left to go straight on: ${m((r) => r.nearest, has)}`);
  console.log(`   over any fast road that holds them in: ${pct(mean(spots.map((l) => +(l > 0))), 1)} of all crossing spots, at least 100 m left at ${pct(mean(spots.map((l) => +(l > 100))))}`);
  console.log(`   crosses and walks on 150 to 500 m: ${pct(mean(walks.map((w) => +w.stays)))} of ${walks.length} walks never leave the circle, even with perfect positions; the others leave it after ${m((w) => w.after, walks.filter((w) => !w.stays))}`);
  console.log(`Biggest circle without a fast road: radius ${m((r) => r.none)}, covers ${show((r) => r.small.covers)} of the child's world; under 100 m in ${pct(mean(rows.map((r) => +(r.none < 100))))} of homes; nearest playground they may walk to is in it: ${pct(mean(rows.filter((r) => r.playground !== null).map((r) => +r.playground)))}`);
  console.log(`   with a free middle: radius ${m((r) => r.best)}, covers ${show((r) => r.smallFree.covers)}`);
  console.log(`Best fitting circle: overlap ${show((r) => r.fit)}, behind a fast road ${show((r) => r.fitted.behind)}, leaves out ${show((r) => 1 - r.fitted.covers)} of the child's world`);
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const a = args(), options = { cross: a.cross || 'signals' }, all = {};
  const run = (name, map, homes) => { const rows = []; for (const h of homes) { const w = map.worldOf(h, options); if (!w.ok || !w.streets.length) continue; rows.push({ lat: h.lat, lon: h.lon, ...studyHome(w, seedOf(name, h.lat, h.lon)) }); } report(`${name}, crossing allowed: ${options.cross}`, rows); all[name] = rows; };
  if (a.map) { const map = openMap(a.map, options), homes = readJson(a.homes).sample.map(([lat, lon]) => ({ lat, lon })), from = a.from || 0; run(a.name || 'Leipzig', map, homes.slice(from, from + (a.count || 200))); }
  else for (const d of ['leipzig-south', ...DEMOS]) { const map = openMap(path.join(REPO, 'demo', `${d}.json`), options); run(d, map, homesOnDemo(map, a.count || 12, 1)); }
  if (a.out) fs.writeFileSync(a.out, JSON.stringify(all));
}
