// The property that matters most: with `cross: 'none'` nobody ends up on the other side of a fast road, on tangled made-up maps and on real ones.
// Checked from the outside: lines are compared with lines, and paint is poured out at home to see where it cannot get.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildNetwork, worldAt } from '../../src/engine/index.js';
import { reach } from '../../src/engine/reach.js';
import { classifyWay, DEFAULTS } from '../../src/engine/rules.js';
import { town, walk, paint, reachedLinks, FAST, SLOW } from '../fixtures/tiny.mjs';

let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), int = (n) => Math.floor(rnd() * n);
const proper = (a, b, c, d, e, f, g, h) => { const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px); const p = o(a, b, c, d, e, f), q = o(a, b, c, d, g, h), r = o(e, f, g, h, a, b), s = o(e, f, g, h, c, d); return p * q < -1e-3 && r * s < -1e-3; };

test('random tangles: every reached street is where paint from home can get', () => {
  let looked = 0, cutOff = 0;
  for (let n = 0; n < +(process.env.TANGLES || 300); n++) {
    // points on a rough lattice, so that shared points, touching ends, overlaps and exact crossings all happen a lot
    const pts = {}, names = []; for (let i = 0; i < 14; i++) { const k = 'p' + i; names.push(k); pts[k] = [(int(9) - 4) * 20 + (int(3) ? 0 : int(5)), (int(9) - 4) * 20 + (int(3) ? 0 : int(5))]; }
    pts.h1 = [1, 3]; pts.h2 = [5, 7];
    const line = () => { const m = 2 + int(3), l = []; for (let i = 0; i < m; i++) l.push(names[int(names.length)]); return l.join(' '); };
    const ways = [['h1 h2 ' + names[int(14)], SLOW]]; for (let i = 0; i < 4; i++) ways.push([line(), { ...FAST, name: 'F' + int(2) }]); for (let i = 0; i < 6; i++) ways.push([line(), { highway: 'footway' }]);
    const osm = town(pts, ways, { radius: 5000 }), w = walk(osm, [2, 5], { cross: 'none' }); if (!w.door) continue;
    const walls = []; for (const e of osm.elements) if (e.type === 'way' && e.tags.highway === 'primary') for (let i = 1; i < e.nodes.length; i++) walls.push([...pts[Object.keys(pts)[e.nodes[i - 1] - 1]], ...pts[Object.keys(pts)[e.nodes[i] - 1]]]);
    // two roads a hand's breadth apart are neither joined nor passable; no real map has them and paint cannot tell
    const gap = ([x, y], [a, b, c, d]) => { const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))); return Math.hypot(a + t * (c - a) - x, b + t * (d - b) - y); };
    if (walls.some((q) => walls.some((r) => [[r[0], r[1]], [r[2], r[3]]].some((e) => gap(e, q) > 0.01 && gap(e, q) < 1)))) continue;
    const wet = paint(walls, [2, 5], 110, 0.5), { net } = w, s = net.segments;
    if (walls.some(([a, b, c, d]) => { const L2 = (c - a) ** 2 + (d - b) ** 2 || 1, t = Math.max(0, Math.min(1, ((2 - a) * (c - a) + (5 - b) * (d - b)) / L2)); return Math.hypot(a + t * (c - a) - 2, b + t * (d - b) - 5) < 2; })) continue;      // home on the road itself
    for (const i of reachedLinks(w)) for (const f of [0.2, 0.5, 0.8]) {
      const a = s.a[i], b = s.b[i], L = Math.hypot(net.x[b] - net.x[a], net.y[b] - net.y[a]); if (L < 1) continue;
      const off = s.side[i] * 1.6, x = net.x[a] + (net.x[b] - net.x[a]) * f - ((net.y[b] - net.y[a]) / L) * off, y = net.y[a] + (net.y[b] - net.y[a]) * f + ((net.x[b] - net.x[a]) / L) * off, ok = wet(x, y);
      if (ok === null || (off && walls.some((q) => proper(net.x[a] + (net.x[b] - net.x[a]) * f - ((net.y[b] - net.y[a]) / L) * off * 0.01, net.y[a] + (net.y[b] - net.y[a]) * f + ((net.x[b] - net.x[a]) / L) * off * 0.01, x, y, ...q)))) continue; looked++; assert.equal(ok, true, `map ${n}: reached ${x.toFixed(1)}, ${y.toFixed(1)}`);
    }
    if (net.x.some((x, p) => w.dist[p] === Infinity && wet(x, net.y[p]) === false)) cutOff++;
  }
  assert.ok(looked > 2000, `${looked} spots looked at`); assert.ok(cutOff > 25, `${cutOff} maps with something out of reach`);
});

for (const name of fs.readdirSync(new URL('../../demo/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))) {
  test(`${name}: nothing reached lies across a fast road, unless the map has a bridge or tunnel there`, () => {
    const osm = JSON.parse(fs.readFileSync(new URL(`../../demo/${name}.json`, import.meta.url))), net = buildNetwork(osm, osm.home), s = net.segments, tagsOf = new Map(osm.elements.filter((e) => e.type === 'way').map((e) => [e.id, e.tags || {}]));
    const split = (t) => (t.bridge && t.bridge !== 'no') || (t.tunnel && t.tunnel !== 'no') || t.layer || t.covered || t.level || t.location;
    // fast roads straight from the raw file, not from the engine
    const at = new Map(osm.elements.filter((e) => e.type === 'node').map((e) => [e.id, net.proj.toXY(e.lat, e.lon)])), fast = [];
    for (const e of osm.elements) if (e.type === 'way') { const c = classifyWay(e.tags || {}, DEFAULTS, { id: e.id, builtUp: true }); if (c && c.cls !== 'slow') for (let i = 1; i < e.nodes.length; i++) { const a = at.get(e.nodes[i - 1]), b = at.get(e.nodes[i]); if (a && b) fast.push([...a, ...b, !!split(e.tags)]); } }
    const byRow = new Map(); fast.forEach((f) => { for (let j = Math.floor(Math.min(f[1], f[3]) / 50); j <= Math.floor(Math.max(f[1], f[3]) / 50); j++) (byRow.get(j) || byRow.set(j, []).get(j)).push(f); });
    const off = (p, f) => { const dx = f[2] - f[0], dy = f[3] - f[1], t = Math.max(0, Math.min(1, ((net.x[p] - f[0]) * dx + (net.y[p] - f[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(net.x[p] - f[0] - t * dx, net.y[p] - f[1] - t * dy); };
    // 1. no stretch of the network, reached or not, runs over a fast road on the ground. Pavements are looked at 0.1 m to their side,
    //    and only against other roads: at a bend of their own road or a junction the paint below is the judge.
    const over = new Uint8Array(s.a.length); let bad = 0;
    for (let i = 0; i < s.a.length; i++) {
      const a = s.a[i], b = s.b[i], L = Math.hypot(net.x[b] - net.x[a], net.y[b] - net.y[a]); if (L < 0.1) continue;
      const cut = Math.min(0.4, 0.5 / L) * (s.side[i] ? 1 : 0.05), ox = (-(net.y[b] - net.y[a]) / L) * 0.1 * s.side[i], oy = ((net.x[b] - net.x[a]) / L) * 0.1 * s.side[i], mix = (f) => [net.x[a] + (net.x[b] - net.x[a]) * f + ox, net.y[a] + (net.y[b] - net.y[a]) * f + oy], [ax, ay] = mix(cut), [bx, by] = mix(1 - cut);
      const own = split(tagsOf.get(net.ways[s.way[i]].id) || {});
      for (let j = Math.floor(Math.min(ay, by) / 50); j <= Math.floor(Math.max(ay, by) / 50); j++) for (const f of byRow.get(j) || []) if (proper(ax, ay, bx, by, f[0], f[1], f[2], f[3]) && !(s.kind[i] && (off(a, f) < 0.3 || off(b, f) < 0.3))) { over[i] = 1; if (!own && !f[4]) bad++; }
    }
    assert.equal(bad, 0, 'stretches across a fast road on the ground');
    // 2. from random homes, without ever using a bridge or tunnel over a fast road, everything reached is where paint can get
    const paths = { ...net, head: new Int32Array(net.n + 1), to: [], len: [] }, list = Array.from({ length: net.n }, () => []);
    for (let i = 0; i < s.a.length; i++) if (!over[i]) { const L = Math.hypot(net.x[s.a[i]] - net.x[s.b[i]], net.y[s.a[i]] - net.y[s.b[i]]); list[s.a[i]].push([s.b[i], L]); list[s.b[i]].push([s.a[i], L]); }
    list.forEach((l, i) => { for (const [q, d] of l) { paths.to.push(q); paths.len.push(d); } paths.head[i + 1] = paths.to.length; });
    let looked = 0, homes = 0;
    for (let n = 0; n < 12; n++) {
      const home = net.proj.toLatLon((rnd() - 0.5) * 1200, (rnd() - 0.5) * 1200), world = worldAt(net, home, { cross: 'none' }); if (!world.ok) continue;
      const lines = net.barriers.filter((q) => Math.abs(q[0] - world.home.x) < 1100 && Math.abs(q[1] - world.home.y) < 1100).map((q) => [q[0] - world.home.x, q[1] - world.home.y, q[2] - world.home.x, q[3] - world.home.y]), wet = paint(lines, [0, 0], 1000);
      if (wet(0, 0) !== true) continue; homes++;
      const { dist } = reach(paths, world.door.point, { limitM: 800, cross: 'none' });
      for (const i of reachedLinks({ net, dist })) {
        if (over[i]) continue; const a = s.a[i], b = s.b[i], L = Math.hypot(net.x[b] - net.x[a], net.y[b] - net.y[a]); if (L < 4) continue;
        if (['tunnel', 'bridge'].some((k) => tagsOf.get(net.ways[s.way[i]].id)?.[k])) continue;
        const x = (net.x[a] + net.x[b]) / 2 - ((net.y[b] - net.y[a]) / L) * 3.2 * s.side[i] - world.home.x, y = (net.y[a] + net.y[b]) / 2 + ((net.x[b] - net.x[a]) / L) * 3.2 * s.side[i] - world.home.y, ok = wet(x, y);
        if (ok === null) continue; looked++; assert.equal(ok, true, `home ${home.lat.toFixed(5)}, ${home.lon.toFixed(5)}: ${net.ways[s.way[i]].id} at ${net.proj.toLatLon(x + world.home.x, y + world.home.y).lat.toFixed(5)}, ${net.proj.toLatLon(x + world.home.x, y + world.home.y).lon.toFixed(5)}`);
      }
    }
    assert.ok(homes >= 6 && looked > 500, `${homes} homes, ${looked} stretches`);
  });
}
