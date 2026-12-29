// Small made-up streets, each showing one thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { explore, routeTo, worldAt, bestCrossings } from '../../src/engine/index.js';

const LAT = 51, LON = 12, KX = 111320 * Math.cos((LAT * Math.PI) / 180), KY = 110574;
const at = (x, y) => ({ lat: LAT + y / KY, lon: LON + x / KX }), node = (id, x, y, tags) => ({ type: 'node', id, ...at(x, y), ...(tags ? { tags } : {}) }), way = (id, nodes, tags) => ({ type: 'way', id, nodes, tags });
const FAST = { highway: 'primary', maxspeed: '50', name: 'Ring' }, SLOW = { highway: 'residential', maxspeed: '30', name: 'Weg' }, home = at(5, -40);
// two carriageways, 16 m apart, with a street up to each of them at x = 0 and a playground in the north
const dual = (lights) => [node(1, -2500, 0), node(2, 0, 0, lights), node(3, 2500, 0), node(4, 2500, 16), node(5, 0, 16, lights), node(6, -2500, 16), way(1, [1, 2, 3], { ...FAST, oneway: 'yes' }), way(2, [4, 5, 6], { ...FAST, oneway: 'yes' }),
  node(10, 0, -200), way(3, [10, 2], SLOW), node(11, 0, 200), way(4, [5, 11], { ...SLOW, name: 'Nordweg' }), node(12, 20, 150, { leisure: 'playground' })];

test('a crossing over a road in two halves opens both', () => {
  const osm = { elements: dual() }, w = explore(osm, home); assert.equal(w.places[0].status, 'cut-off');
  const c = w.crossings[0]; assert.equal(c.roads.length, 2); assert.deepEqual(c.opens.map((p) => p.kind), ['playground']);
  assert.ok(Math.abs(w.net.proj.toXY(c.lat, c.lon)[0] - w.net.proj.toXY(LAT, LON)[0]) < 1, 'where the street meets the road');
  const after = worldAt(w.net, home, { extra: new Set([c.road]) }); assert.equal(after.hectares, w.hectares + c.gain);
  const r = routeTo(after, w.places[0]); assert.equal(r.crosses.length, 1); assert.equal(routeTo(worldAt(w.net, home), w.places[0])?.crosses.some((x) => x.control === 'signals') ?? false, false);
});
test('no two suggestions for the same thing', () => {
  const osm = { elements: [node(1, -2500, 0), node(2, -200, 0), node(3, 200, 0), node(4, 2500, 0), way(1, [1, 2, 3, 4], FAST), node(5, -200, 100), node(6, 200, 100), way(2, [2, 5, 6, 3], SLOW)] };
  assert.equal(explore(osm, home).crossings.length, 1);
});
test('walls: named by number, one name per road, and gone where both sides are reached', () => {
  const road = (tags, lights) => ({ elements: [node(1, -2500, 0), node(2, 0, 0, lights), node(3, 2500, 0), way(1, [1, 2, 3], tags), node(10, 0, -200), way(3, [10, 2], SLOW)] });
  assert.equal(explore(road({ highway: 'primary', maxspeed: '50', ref: 'B 2' }), home).walls[0].name, 'B 2');
  const plain = explore(road({ highway: 'primary', maxspeed: '50' }), home).walls; assert.equal(plain.length, 1); assert.equal(plain[0].name, '');
  const lit = explore(road(FAST, { highway: 'traffic_signals' }), home).walls, m = lit.reduce((s, x) => s + x.metres, 0); assert.ok(m < 60, `${m} m of wall left beside lights`);
  assert.equal(explore({ elements: dual() }, home).walls.length, 1);
});
test('doubles become one, neighbours with other names do not', () => {
  const box = (id, x0, tags) => [node(id * 10 + 1, x0, -160), node(id * 10 + 2, x0 + 60, -160), node(id * 10 + 3, x0 + 60, -100), node(id * 10 + 4, x0, -100), way(id, [1, 2, 3, 4, 1].map((k) => id * 10 + k), tags)];
  const base = [node(1, 0, -300), node(2, 0, 300), way(1, [1, 2], SLOW)], kinds = (...more) => explore({ elements: [...base, ...more.flat()] }, home).places.map((p) => `${p.kind}:${p.name}`).sort();
  assert.deepEqual(kinds(box(7, 10, { amenity: 'school' }), node(90, 30, -120, { amenity: 'school', name: 'Grundschule Süd' })), ['primary:Grundschule Süd']);
  assert.deepEqual(kinds(box(7, 10, { leisure: 'playground' }), node(90, 30, -120, { leisure: 'playground' })), ['playground:']);
  assert.equal(kinds(box(7, 10, { amenity: 'school', name: 'Grundschule Süd' }), node(90, 30, -120, { amenity: 'school', name: 'Goethe-Gymnasium' })).length, 2);
});
test('a mapped gate decides, and a canal is in the way', () => {
  // a school between two streets; the only gate is on the far street, which cannot be reached
  const els = (gate) => [node(1, -2500, 0), node(2, 2500, 0), way(1, [1, 2], SLOW), node(3, -2500, 90), node(4, 2500, 90), way(2, [3, 4], { ...SLOW, name: 'Oben' }), node(11, 0, 10), node(12, 60, 10), node(13, 60, 80), node(14, 30, 80, gate), node(15, 0, 80), way(5, [11, 12, 13, 14, 15, 11], { amenity: 'school', name: 'Grundschule' })];
  assert.equal(explore({ elements: els() }, home).places[0].status, 'inside'); assert.equal(explore({ elements: els({ barrier: 'gate' }) }, home).places[0].status, 'far');
  const play = [node(1, -2500, 0), node(2, 2500, 0), way(1, [1, 2], SLOW), node(9, 0, 30, { leisure: 'playground' })];
  assert.equal(explore({ elements: play }, home).places[0].status, 'inside');
  assert.equal(explore({ elements: [...play, node(20, -300, 15), node(21, 300, 15), way(7, [20, 21], { waterway: 'canal' })] }, home).places[0].status, 'far');
});
test('the walk takes a detour to the lights, and says what helps at each crossing', () => {
  const els = [node(1, -2500, 0), node(2, 0, 0), node(3, 200, 0, { highway: 'traffic_signals' }), node(4, 2500, 0), way(1, [1, 2, 3, 4], FAST), node(5, 0, -200), way(2, [5, 2], SLOW), node(6, 0, 100), way(3, [2, 6], SLOW), node(9, 5, 90, { amenity: 'school', name: 'Grundschule' })], w = explore({ elements: els }, home), r = routeTo(w, w.places[0]);
  assert.deepEqual(r.crosses.map((c) => [c.names[0], c.control, c.speed]), [['Ring', 'signals', 50]]); assert.ok(r.metres > 450);
});
test('checks: one line per name, tracks under the street left out', () => {
  const els = (rail) => [node(1, -900, 0), node(2, 900, 0), way(1, [1, 2], { highway: 'residential', name: 'Weg', sidewalk: 'no' }), node(3, -300, 20), node(4, 0, 20), node(5, 300, 20), way(2, [3, 4], { waterway: 'river', name: 'Elster' }), way(3, [4, 5], { waterway: 'river', name: 'Elster' }), node(6, 100, -200), node(7, 100, 200), way(4, [6, 7], rail)];
  const kinds = (rail) => explore({ elements: els(rail) }, home).checks.map((c) => `${c.kind}:${c.name}`).sort();
  assert.deepEqual(kinds({ railway: 'tram' }), ['no-pavement:Weg', 'tram:', 'unsure-speed:Weg', 'water:Elster']);
  assert.deepEqual(kinds({ railway: 'rail', tunnel: 'yes', layer: '-1' }), ['no-pavement:Weg', 'unsure-speed:Weg', 'water:Elster']);
});
