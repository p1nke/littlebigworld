// The city tool against slow, plain ways of getting the same answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as City from '../../tools/city.mjs';
import { worldAt, findPlaces, placesIn } from '../../src/engine/index.js';
import { reach } from '../../src/engine/reach.js';
import { spanOf } from '../../src/engine/span.js';

const load = (f) => JSON.parse(fs.readFileSync(new URL(`../../${f}`, import.meta.url)));
// demo maps hold no buildings, so homes are put on a grid across the middle of the map
function gridOfHomes(osm, half = 700, step = 70) {
  const lat = [], lon = []; for (let y = -half; y <= half; y += step) for (let x = -half; x <= half; x += step) { lat.push(Math.round((osm.centre.lat + y / 110574) * 1e5)); lon.push(Math.round((osm.centre.lon + x / (111320 * Math.cos((osm.centre.lat * Math.PI) / 180))) * 1e5)); }
  return { lat, lon, doors: lat.map(() => 1) };
}
const osm = load('demo/leipzig-south.json'), homes = gridOfHomes(osm), city = City.prepare(osm, homes); City.survey(city);

test('walking from the places gives the same answer as walking from every home', () => {
  const places = findPlaces(osm, city.net); let checked = 0;
  for (const [mode, cross] of [['never', 'none'], ['lights', 'signals']]) for (let i = 0; i < homes.lat.length; i++) {
    const door = city.doors[city.doorOf[i]]; if (!door) continue;
    const world = worldAt(city.net, { lat: homes.lat[i] / 1e5, lon: homes.lon[i] / 1e5 }, { cross }), mine = placesIn(world, places);
    City.KINDS.forEach((kind, k) => {
      const all = mine.filter((p) => p.kind === kind); if (all.some((p) => p.metres > 799)) return;      // rounding may tip a walk of exactly 800 m
      assert.equal(door[mode][k], all.some((p) => p.status === 'inside'), `${mode} ${kind} home ${i}`); assert.equal(door.near[k], all.some((p) => p.status !== 'far')); checked++;
    });
  }
  assert.ok(checked > 1000, `only ${checked} checked`);
});

test('a promised gain is what the homes really gain, counted home by home', () => {
  const search = City.crossingSearch(city), net = city.net, best = [...search.gain].filter(([r]) => spanOf(net, r).roads.length === 1).sort((a, b) => b[1] - a[1]).slice(0, 3); assert.ok(best[0][1] > 0);
  for (const [r, promised] of best) {
    let n = 0;
    for (const d of city.doors) { const { dist } = reach(net, d.point, { limitM: 800, cross: 'signals', extra: new Set([r]) }); if (City.KINDS.some((kind, k) => d.near[k] && !d.lights[k] && city.places.some((p) => p.kind === kind && p.gates.some((g) => dist[g] < Infinity)))) n += d.n; }
    assert.ok(Math.abs(n - promised) <= 1, `road point ${r}: promised ${promised}, counted ${n}`);
  }
});

test('the second pick counts only what the first left over, and no other spot would do better', () => {
  const search = City.crossingSearch(city), first = search.best(); search.build(first);
  const second = search.best(), n = search.gain.get(second);
  for (const r of City.candidates(city)) { const again = search.homes(search.wins([...search.built, spanOf(city.net, r)])); assert.equal(again, search.gain.get(r)); assert.ok(again <= n); }
  const { picks, start, left } = City.newCrossings(city, { top: 5 }); assert.ok(picks.length >= 2);
  for (const p of picks) assert.equal(p.homes, p.promised);
  for (const k of City.KINDS) assert.equal(start[k] - left[k], picks.reduce((s, p) => s + p.kinds[k], 0));
});

test('a kindergarten across a main road is cut off, and counting both sides as its gate hides that', () => {
  const ky = 110574, kx = 111320 * Math.cos((51 * Math.PI) / 180), at = (id, x, y, tags) => ({ type: 'node', id, lat: 51 + y / ky, lon: 12 + x / kx, ...(tags ? { tags } : {}) });
  const map = { centre: { lat: 51, lon: 12 }, radius: 480, elements: [at(1, -500, 0), at(2, 0, 0), at(5, 500, 0), at(3, 0, -200), at(9, 0, 15, { amenity: 'kindergarten' }), { type: 'way', id: 1, nodes: [1, 2, 5], tags: { highway: 'primary', maxspeed: '50', name: 'Hauptstrasse' } }, { type: 'way', id: 2, nodes: [2, 3], tags: { highway: 'residential' } }] };
  const one = { lat: [Math.round((51 - 150 / ky) * 1e5)], lon: [1200010], doors: [1] }, run = (options) => { const c = City.prepare(map, one, options); City.survey(c); return c; };
  const right = run({}), wrong = run({ farSideGates: true });
  assert.deepEqual([right.doors[0].near[0], right.doors[0].lights[0], wrong.doors[0].lights[0]], [true, false, true]);
  const [pick] = City.newCrossings(right, { top: 1 }).picks; assert.equal(pick.homes, 1); assert.deepEqual(pick.road, ['Hauptstrasse']);
  const [road] = City.slowestFirst(right, { top: 1 }); assert.equal(road.homes, 1); assert.equal(road.name, 'Hauptstrasse');
});

test('homes.py keeps homes and leaves out sheds, shops and school buildings', (t) => {
  try { execFileSync('python3', ['-I', '-c', 'import osmium']); } catch { return t.skip('needs Python with osmium'); }
  const out = execFileSync('python3', ['-c', `
import sys; sys.path.insert(0, sys.argv[1]); import homes, json
def sq(x, side): a=51+x*1e-3; d=side/110574; e=side/70056; return [[(a,12.0),(a,12.0+e),(a+d,12.0+e),(a+d,12.0),(a,12.0)]]
B=[({'building':'house'},sq(1,8),[]),({'building':'yes'},sq(2,10),[]),({'building':'yes'},sq(3,5),[]),({'building':'yes','shop':'bakery'},sq(4,10),[]),({'building':'garage'},sq(5,10),[]),({'building':'yes'},sq(6,10),[]),({'building':'yes'},sq(7,70),[])]
f,h=homes.pick(B,[(sq(6,40),[],'school')],[])
print(json.dumps([[round((x[0]-51)*1e3),round(x[2]),x[4]] for x in f]))`, new URL('../../tools', import.meta.url).pathname]).toString();
  assert.deepEqual(JSON.parse(out), [[1, 64, 1], [2, 100, 0]]);
});
