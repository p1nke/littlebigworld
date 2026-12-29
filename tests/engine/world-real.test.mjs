// Promises that have to hold on real neighbourhoods, from many front doors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildNetwork, worldAt, findPlaces, placesIn, bestCrossings, whoElse, areaOf, toGeoJSON, routeTo } from '../../src/engine/index.js';
import { lineCrossesBarrier } from '../../src/engine/network.js';
import { pointInRing } from '../../src/engine/geo.js';
import { mayCross } from '../../src/engine/rules.js';

const files = ['leipzig-south', 'utrecht', 'heidelberg'].map((f) => {
  const osm = JSON.parse(readFileSync(new URL(`../../demo/${f}.json`, import.meta.url))), net = buildNetwork(osm, osm.home);
  return { f, osm, net, all: findPlaces(osm, net) };
});
const homes = (osm) => [[0, 0], [300, 150], [-350, 200], [150, -400], [-250, -300]].map(([x, y]) => ({ lat: osm.home.lat + y / 110574, lon: osm.home.lon + x / 70000 }));
const worlds = files.flatMap((d) => homes(d.osm).map((home) => { const w = worldAt(d.net, home, {}); if (w.ok) w.places = placesIn(w, d.all); return { ...d, home, w }; })).filter((d) => d.w.ok);

test('trying out a suggested crossing gives exactly what was promised', () => {
  let n = 0;
  for (const { f, net, home, w, all } of worlds) {
    const list = bestCrossings(w, w.places);
    for (const c of list) {
      const after = worldAt(net, home, { extra: new Set([c.road]) }), now = placesIn(after, all); n++;
      assert.equal(after.hectares - w.hectares, c.gain, `${f} ${c.names}`);
      for (const p of c.opens) assert.equal(now.find((q) => q.id === p.id).status, 'inside', `${f} ${p.kind} ${p.name}`);
      assert.ok(!mayCross('signals', net.roads[c.road].control), 'no crossing where there already is one');
    }
    for (const a of list) for (const b of list) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 150);
  }
  assert.ok(n >= 15, `only ${n} suggestions looked at`);
});

test('the area holds the home and never a spot over a road the child cannot cross', () => {
  let looked = 0;
  for (const { f, net, w } of worlds) {
    const a = areaOf(w); assert.ok(a.contains(w.home.x, w.home.y), `${f}: home`); assert.ok(a.contains(w.door.x, w.door.y) || w.door.onFastRoad, `${f}: door`);
    for (const wall of w.walls) for (const [ax, ay, bx, by, side] of wall.lines) {
      const L = Math.hypot(bx - ax, by - ay), nx = (by - ay) / L * side, ny = -(bx - ax) / L * side, mx = (ax + bx) / 2, my = (ay + by) / 2;     // away from the child
      for (const m of [0.5, 2, 6]) {
        const x = mx + nx * m, y = my + ny * m; if (!a.contains(x, y)) continue;
        // allowed only if the child gets there from a reached street on that side
        const seen = (x, y) => w.streets.some((s) => { const t = Math.max(0.02, Math.min(0.98, ((x - s.ax) * (s.bx - s.ax) + (y - s.ay) * (s.by - s.ay)) / ((s.bx - s.ax) ** 2 + (s.by - s.ay) ** 2 || 1))), l = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1, qx = s.ax + t * (s.bx - s.ax) - s.side * (s.by - s.ay) / l / 2, qy = s.ay + t * (s.by - s.ay) + s.side * (s.bx - s.ax) / l / 2; return Math.hypot(qx - x, qy - y) < 32 && !lineCrossesBarrier(net, x, y, qx, qy); });
        // straight, or with one bend, but never over a road
        const own = seen(x, y) || [0, 1, 2, 3, 4, 5, 6, 7].some((k) => { const u = x + 5 * Math.cos(k * Math.PI / 4), v = y + 5 * Math.sin(k * Math.PI / 4); return !lineCrossesBarrier(net, x, y, u, v) && seen(u, v); });
        const ground = w.places.some((p) => p.ring && p.status === 'inside' && pointInRing(x, y, p.ring));
        assert.ok(own || ground, `${f}: ${m} m over ${wall.name}`);
      }
      looked++;
    }
  }
  assert.ok(looked > 200, `only ${looked} stretches`);
});

test('holes and separate pieces survive the export, with the right directions', () => {
  const size = (r) => { let s = 0; for (let i = 1; i < r.length; i++) s += r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]; return s; }; let holes = 0, pieces = 0;
  for (const { f, w } of worlds) {
    const a = areaOf(w), g = toGeoJSON(w, a), rings = g.features.flatMap((x) => x.geometry.coordinates); pieces += g.features.length;
    assert.equal(rings.length, a.rings.length, `${f}: every ring kept`);
    for (const { geometry } of g.features) geometry.coordinates.forEach((r, i) => {
      assert.deepEqual(r[0], r[r.length - 1]); assert.ok(i ? size(r) < 0 : size(r) > 0); if (i) holes++;
      assert.equal(new Set(r.slice(1).map(String)).size, r.length - 1, 'a ring never meets itself');
      if (i) assert.ok(geometry.coordinates[0].length >= 5);
    });
  }
  assert.ok(holes > 10 && pieces >= worlds.length, `${holes} holes, ${pieces} pieces`);
  // no sample falls into two pieces today, so two made-up squares stand in for one that does
  const box = (x) => [[x, 0], [x + 50, 0], [x + 50, 50], [x, 50]], two = toGeoJSON(worlds[0].w, { rings: [box(0), box(200)] });
  assert.equal(two.features.length, 2);
});

test('a place inside has a walk without forbidden crossings', () => {
  for (const { f, w } of worlds.slice(0, 6)) for (const p of w.places.filter((q) => q.status === 'inside').slice(0, 8)) {
    const r = routeTo(w, p); assert.ok(r, `${f} ${p.kind}`); assert.ok(r.metres >= p.metres - 2, `${f} ${p.kind} ${r.metres} ${p.metres}`);
    assert.ok(r.crosses.every((c) => c.control === 'signals'), `${f} ${p.kind} ${p.name}`);
  }
});

test('who else gains does not depend on the home', () => {
  const { net, osm, all } = files[0], w = worldAt(net, osm.home), c = bestCrossings(w, placesIn(w, all))[0], a = whoElse(net, c, all);
  const home = homes(osm)[1], other = buildNetwork(osm, home), b = whoElse(other, c, findPlaces(osm, other));
  assert.ok(a.km > 0 && a.streets.length > 0); assert.deepEqual(b.streets.toSorted(), a.streets.toSorted()); assert.ok(Math.abs(a.km - b.km) <= 0.2, `${a.km} ${b.km}`);
});
