// Why does the walk end? And: a tunnel drawn exactly under a street is no way down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNetwork, worldAt } from '../../src/engine/index.js';
import { town, walk, at as spot, ORIGIN } from '../fixtures/tiny.mjs';

const world = (osm) => worldAt(buildNetwork(osm, ORIGIN, {}), spot(0, 0), {});

const lane = { highway: 'residential' }, country = { highway: 'tertiary', name: 'Long Road', maxspeed: '80' };
const farm = (road) => town({ a: [0, 0], b: [60, 0], n: [60, 900], s: [60, -900], c: [60, 300], d: [300, 300] }, [['a b', lane], ['n c b s', road], ['c d', lane]], { radius: 1100 });
test('a house whose only way on is a fast road without a pavement: the page is told so', () => {
  const w = world(farm(country)); assert.ok(w.share > 0.97, 'no crossing would help'); assert.deepEqual(w.noPavement, { name: 'Long Road' });
  assert.deepEqual(world(farm({ ...country, name: undefined })).noPavement, { name: '' });
});
test('with a pavement there is nothing to tell', () => { const w = world(farm({ ...country, sidewalk: 'both' })); assert.equal(w.noPavement, null); assert.ok(w.hectares > 5); });
test('from the pavement of a street nobody gets into the tunnel under it, and the pavement goes on', () => {
  const street = { highway: 'primary', name: 'Street', maxspeed: '50' }, tunnel = { highway: 'primary', tunnel: 'yes', layer: '-1', maxspeed: '50' };
  // the street runs east; at m a tunnel starts on exactly the same line, then bends away north to t, 90 m long
  const osm = town({ h1: [-100, -20], h2: [-100, 0], m: [0, 0], x: [30, 0], y: [30, 0], e: [200, 0], t: [60, 50] }, [['h1 h2', { highway: 'footway' }], ['h2 m', street], ['m x e', street], ['m y t', tunnel]], { radius: 1100 });
  const w = walk(osm, [-100, -20], { cross: 'none' }), at = (x, y) => w.order.some((p) => Math.hypot(w.net.x[p] - x, w.net.y[p] - y) < 1);
  assert.ok(at(200, 0), 'the pavement goes on'); assert.ok(!at(60, 50), 'the tunnel stays shut');
});
test('nobody walks past a construction site, and taking it away opens the way again', () => {
  const osm = town({ a: [0, 0], b: [200, 0], c: [400, 0], p: [0, 6], q: [400, 6], r: [0, 60], s: [400, 60] }, [['a b c', lane], ['a p r', lane], ['p q', { highway: 'footway' }], ['r s', lane]], { radius: 1100 }), site = spot(200, 0);
  const got = (sites, x, y) => { const w = worldAt(buildNetwork(osm, ORIGIN, { overrides: { ways: {}, crossings: {}, sites } }), spot(0, 0), {}); return w.order.some((i) => Math.hypot(w.net.x[i] - x, w.net.y[i] - y) < 1); };
  assert.ok(got([], 400, 0)); assert.ok(!got([[site.lat, site.lon]], 400, 0), 'the street'); assert.ok(!got([[site.lat, site.lon]], 400, 6), 'the path right beside it'); assert.ok(got([[site.lat, site.lon]], 400, 60), 'the next street is still open');
});
