// The other side of a fast road is another world. Nothing over there may count as reached, however near it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { explore, areaOf, routeTo } from '../../src/engine/index.js';

const LAT = 51, LON = 12, KX = 111320 * Math.cos((LAT * Math.PI) / 180), KY = 110574;
const at = (x, y) => ({ lat: LAT + y / KY, lon: LON + x / KX });
const node = (id, x, y, tags) => ({ type: 'node', id, ...at(x, y), ...(tags ? { tags } : {}) });
const way = (id, nodes, tags) => ({ type: 'way', id, nodes, tags });
const box = (id, x0, y0, x1, y1, tags) => [node(id * 10 + 1, x0, y0), node(id * 10 + 2, x1, y0), node(id * 10 + 3, x1, y1), node(id * 10 + 4, x0, y1), way(id, [id * 10 + 1, id * 10 + 2, id * 10 + 3, id * 10 + 4, id * 10 + 1], tags)];

// A fast road runs east-west along y = 0, so long that nobody gets around its ends. The home is 15 m south of it.
const mainRoad = [node(1, -2500, 0), node(2, 2500, 0), way(1, [1, 2], { highway: 'primary', maxspeed: '50', name: 'Hauptstraße' })];
const home = at(100, -15);
const KINDS = { kindergarten: { amenity: 'kindergarten', name: 'Kita' }, primary: { amenity: 'school', name: 'Grundschule Nord' }, playground: { leisure: 'playground' } };
const statusOf = (elements, options) => explore({ elements }, home, options).places.map((p) => p.status);

for (const [kind, tags] of Object.entries(KINDS)) for (const cross of ['none', 'signals']) {
  test(`${kind} right beside a fast road, cross: ${cross}`, () => {
    const far = explore({ elements: [...mainRoad, node(9, 0, 15, tags)] }, home, { cross });
    assert.equal(far.places.length, 1);
    assert.equal(far.places[0].kind, kind);
    assert.equal(far.places[0].status, 'cut-off', 'on the other side of the road');
    assert.deepEqual(statusOf([...mainRoad, node(9, 0, -15, tags)], { cross }), ['inside'], 'on the home side of the road');
    assert.deepEqual(statusOf([...mainRoad, node(9, 0, 15, tags)], { cross: 'anywhere' }), ['inside'], 'a child who may cross anywhere gets there');
  });

  test(`${kind} drawn as an outline that touches or overlaps the road, cross: ${cross}`, () => {
    // lower edge 5 m away, exactly on the centre line, and drawn 2 m too far
    for (const edge of [5, 0, -2]) {
      assert.deepEqual(statusOf([...mainRoad, ...box(7, -30, edge, 30, 60, tags)], { cross }), ['cut-off'], `lower edge at ${edge} m`);
      assert.deepEqual(statusOf([...mainRoad, ...box(7, -30, -60, 30, -edge, tags)], { cross }), ['inside'], `mirrored, edge at ${-edge} m`);
    }
  });

  test(`${kind} whose outline shares a point with the road, cross: ${cross}`, () => {
    const road = [node(1, -2500, 0), node(3, 0, 0), node(2, 2500, 0), way(1, [1, 3, 2], { highway: 'primary', maxspeed: '50', name: 'Hauptstraße' })];
    const north = [node(71, 30, 30), node(72, 0, 60), node(73, -30, 30), way(7, [3, 71, 72, 73, 3], tags)], south = [node(71, 30, -30), node(72, 0, -60), node(73, -30, -30), way(7, [3, 71, 72, 73, 3], tags)];
    assert.deepEqual(statusOf([...road, ...north], { cross }), ['cut-off']);
    assert.deepEqual(statusOf([...road, ...south], { cross }), ['inside']);
  });
}

test('a side street on the home side does not reach over the road to an outline drawn on the centre line', () => {
  const side = [node(20, 0, 0), node(21, 0, -80), way(2, [20, 21], { highway: 'residential', name: 'Seitenweg' })];
  const road = [node(1, -2500, 0), node(2, 2500, 0), way(1, [1, 20, 2], { highway: 'primary', maxspeed: '50', name: 'Hauptstraße' })];
  for (const edge of [4, 0, -2]) assert.deepEqual(statusOf([...road, ...side, ...box(7, -30, edge, 30, 60, { leisure: 'playground' })], { cross: 'none' }), ['cut-off'], `edge at ${edge}`);
});

test('no walk is found to a place on the far side when there is no way over, and one crossing when there is', () => {
  const w = explore({ elements: [...mainRoad, node(9, 0, 15, KINDS.kindergarten)] }, home, { cross: 'none' }), r = routeTo(w, w.places[0]);
  assert.equal(r.crosses.length, 1, 'crossing the road has to be on the list');
  assert.equal(r.crosses[0].control, 'none');
  const near = explore({ elements: [...mainRoad, node(9, 0, -15, KINDS.kindergarten)] }, home, { cross: 'none' });
  assert.equal(routeTo(near, near.places[0]).crosses.length, 0);
});

test('the area never spills over the road where a side street meets it', () => {
  const road = [node(1, -2500, 0), node(20, 0, 0), node(2, 2500, 0), way(1, [1, 20, 2], { highway: 'primary', maxspeed: '50', name: 'Hauptstraße' })];
  const side = [node(21, 0, -80), way(2, [20, 21], { highway: 'residential', name: 'Seitenweg' })];
  const w = explore({ elements: [...road, ...side] }, home, { cross: 'none' }), a = areaOf(w), has = (x, y) => { const p = at(x, y); return a.contains(...w.net.proj.toXY(p.lat, p.lon)); };
  let over = 0, under = 0;
  for (let x = -200; x <= 200; x += 2) for (let y = 0.5; y <= 40; y += 1.5) { if (has(x, y)) over++; if (has(x, -y)) under++; }
  assert.equal(over, 0, 'spots north of the road');
  assert.ok(under > 1000, 'spots south of the road');
});

test('water on the far side of a fast road is not beside the child\'s streets', () => {
  const canal = (y) => [node(30, -400, y), node(31, 400, y), way(3, [30, 31], { waterway: 'canal', name: 'Kanal' })];
  const kinds = (y) => explore({ elements: [...mainRoad, ...canal(y)] }, home, { cross: 'none' }).checks.filter((c) => c.kind === 'water').length;
  assert.equal(kinds(14), 0, 'canal north of the road');
  assert.equal(kinds(-30), 1, 'canal on the home side');
});
