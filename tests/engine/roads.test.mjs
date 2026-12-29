// Tiny maps where the right answer is obvious. The home is south of the fast road unless a test says otherwise.
import test from 'node:test';
import assert from 'node:assert/strict';
import { town, walk, idOf, FAST, SLOW } from '../fixtures/tiny.mjs';

const HOME = [0, -60];
// a fast road along y = 0 that goes far beyond the limit, streets to the south and north meeting it at x = 0
const P = { w: [-1500, 0], m: [0, 0], e: [1500, 0], s: [0, -200], n: [0, 200] };
const cross = (tags, roadTags = FAST, side = SLOW) => town({ ...P, m: [0, 0, tags] }, [['w m e', roadTags, 1], ['s m', side], ['m n', side]]);
const NORTH = [0, 200], SOUTH = [0, -200], MODES = ['none', 'signals', 'marked', 'anywhere'];

test('a fast road stops them, a slow one does not', () => {
  assert.equal(walk(cross(), HOME).got(...NORTH), false);
  assert.equal(walk(cross(), HOME).got(...SOUTH), true);
  assert.equal(walk(cross({}, { ...FAST, maxspeed: '30' }), HOME, { cross: 'none' }).got(...NORTH), true);
});

test('they may walk along their own side, not the other', () => {
  const w = walk(cross(), HOME, { cross: 'none' });
  assert.equal(w.gotSide(300, -5), true); assert.equal(w.gotSide(300, 5), false);
});

// [tags at the crossing, first mode that may use it]
const HELP = [
  [{ highway: 'traffic_signals' }, 'signals'], [{ highway: 'crossing', crossing: 'traffic_signals' }, 'signals'], [{ highway: 'crossing', crossing: 'island;traffic_signals' }, 'signals'], [{ highway: 'crossing', crossing_ref: 'pelican' }, 'signals'], [{ highway: 'crossing', 'crossing:signals': 'yes' }, 'signals'],
  [{ highway: 'crossing', crossing: 'zebra' }, 'marked'], [{ highway: 'crossing', crossing: 'uncontrolled' }, 'marked'], [{ highway: 'crossing', crossing: 'marked' }, 'marked'], [{ highway: 'crossing', crossing: 'Zebrastreifen' }, 'marked'], [{ highway: 'crossing', 'crossing:markings': 'lines' }, 'marked'],
  [{ highway: 'crossing', crossing: 'unmarked' }, 'anywhere'], [{ highway: 'crossing', crossing: 'island' }, 'anywhere'], [{ highway: 'crossing' }, 'anywhere'], [{ highway: 'crossing', 'crossing:markings': 'no' }, 'anywhere'], [{ highway: 'traffic_signals', crossing: 'no' }, 'anywhere'], [{ highway: 'traffic_signals', traffic_signals: 'emergency' }, 'anywhere'], [undefined, 'anywhere'],
];
for (const [tags, from] of HELP) test(`crossing ${JSON.stringify(tags || {})} helps from '${from}'`, () => {
  for (const mode of MODES) assert.equal(walk(cross(tags), HOME, { cross: mode }).got(...NORTH), MODES.indexOf(mode) >= MODES.indexOf(from), mode);
});

test('an untyped crossing beside traffic lights is served by them, one marked as unhelped is not', () => {
  const near = (tags) => town({ ...P, m: [0, 0, tags], l: [20, 0, { highway: 'traffic_signals' }], f: [20, 90] }, [['w m l e', { ...FAST, sidewalk: 'no' }], ['s m', SLOW], ['m n', SLOW]]);
  assert.equal(walk(near({ highway: 'crossing' }), HOME).got(...NORTH), true);
  assert.equal(walk(near({ highway: 'crossing', crossing: 'unmarked' }), HOME).got(...NORTH), false);
});

test('pavement on one side only', () => {
  const pts = { ...P, a: [300, 0], b: [300, -200], c: [300, 200], m2: [0, 0] };
  const map = (tags) => town(pts, [['w m a e', { ...FAST, ...tags }], ['s m', SLOW], ['a b', SLOW], ['m n', SLOW], ['a c', SLOW]]);
  // the road is drawn from west to east, so its right side is the south
  assert.equal(walk(map({ sidewalk: 'right' }), HOME).got(300, -200), true);
  assert.equal(walk(map({ sidewalk: 'left' }), HOME).got(300, -200), false);
  assert.equal(walk(map({ sidewalk: 'left' }), [0, 60]).got(300, 200), true);
  assert.equal(walk(map({ 'sidewalk:right': 'no' }), HOME).got(300, -200), false);
  assert.equal(walk(map({ foot: 'no' }), HOME).got(300, -200), false);
  assert.equal(walk(map({ maxspeed: '80' }), HOME).got(300, -200), false, 'no pavement mapped at 80');
  assert.equal(walk(map({ maxspeed: '80', sidewalk: 'both' }), HOME).got(300, -200), true);
});

test('T-junction of two fast roads: turn your own corner, do not cross the mouth', () => {
  const w = walk(town({ ...P, t: [0, -1500], a: [-200, -100], b: [200, -100], x: [0, -100] }, [['w m e', FAST], ['m x t', { ...FAST, name: 'Side Road' }], ['a x', SLOW], ['x b', SLOW]]), [-100, -90], { cross: 'none' });
  assert.equal(w.got(-200, -100), true); assert.equal(w.got(200, -100), false);
  assert.equal(w.gotSide(-300, -5), true, 'around the corner'); assert.equal(w.gotSide(300, -5), false); assert.equal(w.gotSide(-300, 5), false);
});

test('a lone home on a fast road with nothing else', () => {
  const w = walk(town(P, [['w m e', FAST]]), [100, -20], { cross: 'none' });
  assert.equal(w.gotSide(700, -5), true); assert.equal(w.gotSide(100, 5), false);
});

const flyover = (up, down, roadTags = {}) => walk(town({ w: [-1500, 0], e: [1500, 0], s: [0, -200], s1: [0, -30], n1: [0, 30], n: [0, 200] }, [['w e', { ...FAST, ...roadTags }], ['s s1', SLOW], ['s1 n1', { highway: 'footway', ...up, ...down }], ['n1 n', SLOW]]), HOME, { cross: 'none' }).got(...NORTH);
test('a path over or under the road works when the map says so', () => {
  for (const tags of [{ bridge: 'yes' }, { tunnel: 'yes' }, { layer: '-1' }, { layer: '1' }, { covered: 'yes' }, { level: '-1' }, { location: 'underground' }]) assert.equal(flyover(tags), true, JSON.stringify(tags));
  assert.equal(flyover({}, {}, { bridge: 'yes' }), true); assert.equal(flyover({}, {}, { tunnel: 'building_passage' }), true, 'paths on top of a road through a building');
});
test('a path drawn across the road without a shared point is on the ground', () => {
  for (const tags of [{}, { layer: '0' }, { bridge: 'no' }, { tunnel: 'no' }, { level: '0' }, { tunnel: 'building_passage' }]) assert.equal(flyover(tags), false, JSON.stringify(tags));
  assert.equal(flyover({ layer: '1' }, {}, { layer: '1' }), false, 'both on the same level');
});
test('an unlinked crossing with its own lights still helps', () => {
  const map = town({ w: [-1500, 0], e: [1500, 0], s: [0, -200], s1: [0, -8], n1: [0, 8], n: [0, 200] }, [['w e', FAST], ['s s1', SLOW], ['s1 n1', { highway: 'footway', footway: 'crossing', crossing: 'traffic_signals' }], ['n1 n', SLOW]]);
  assert.equal(walk(map, HOME).got(...NORTH), true); assert.equal(walk(map, HOME, { cross: 'none' }).got(...NORTH), false);
});

test('two paths that touch in the middle of the road do not join its sides', () => {
  assert.equal(walk(town({ w: [-1500, 0], e: [1500, 0], s: [0, -200], m: [0, 0], n: [0, 200] }, [['w e', FAST], ['s m', SLOW], ['m n', SLOW]]), HOME).got(...NORTH), false);
});
test('two fast roads that cross without a shared point: the pavement does not run on over the other', () => {
  const w = walk(town({ w: [-1500, 0], e: [1500, 0], s: [0, -1500], n: [0, 1500] }, [['w e', FAST], ['s n', { ...FAST, name: 'Other Road' }]]), [-100, -15], { cross: 'none' });
  assert.equal(w.gotSide(-300, -5), true); assert.equal(w.gotSide(-5, -300), true, 'around the corner'); assert.equal(w.gotSide(300, -5), false); assert.equal(w.gotSide(-5, 300), false);
});
test('a path drawn on top of the road is not a way across it', () => {
  // the plaza shares three points with the road and lies north of it
  const map = town({ w: [-1500, 0], a: [-60, 0], m: [0, 0], b: [60, 0], e: [1500, 0], s: [0, -200], c: [60, 80], d: [-60, 80] }, [['w a m b e', FAST], ['s m', SLOW], ['a m b c d a', { highway: 'pedestrian', area: 'yes' }]]);
  assert.equal(walk(map, HOME).got(60, 80), false); assert.equal(walk(map, HOME, { cross: 'anywhere' }).got(60, 80), true);
});
test('a road drawn twice along the same points has no gap in it', () => {
  assert.equal(walk(town(P, [['w m e', FAST], ['e m w', { ...FAST, name: 'Again' }], ['s m', SLOW], ['m n', SLOW]]), HOME).got(...NORTH), false);
});

test('a shared point where a path runs under a bridge joins nothing', () => {
  const map = town(P, [['w m e', { ...FAST, bridge: 'yes', layer: '1' }], ['s m n', { highway: 'path' }]]);
  assert.equal(walk(map, HOME, { cross: 'none' }).got(...NORTH), true);
  const steps = town(P, [['w m e', { ...FAST, bridge: 'yes', layer: '1' }], ['s m', { highway: 'steps' }], ['m n', { highway: 'steps' }]]);
  assert.equal(walk(steps, HOME, { cross: 'none' }).got(...NORTH), false, 'steps that end on the bridge do join it');
});

const TWO = { w1: [-1500, 0], a: [0, 0], e1: [1500, 0], w2: [-1500, 14], b: [0, 14], e2: [1500, 14], s: [0, -200], n: [0, 214], c: [-60, 0], d: [-52, 14] };
const EASTWARD = { ...FAST, oneway: 'yes' };
const wide = (extra = {}, ways = [], tags = {}) => town({ ...TWO, ...extra }, [['w1 c a e1', { ...EASTWARD, ...tags }], ['e2 b d w2', { ...EASTWARD, ...tags }], ['s a', SLOW], ['b n', SLOW], ...ways]);
test('two halves of a wide road: nobody strolls along the middle, with or without one-way tags', () => {
  for (const tags of [{}, { oneway: 'no' }]) {
    const w = walk(wide({ a: [0, 0, { highway: 'crossing', crossing: 'traffic_signals' }] }, [['a b', SLOW]], tags), HOME);
    assert.equal(w.got(...[0, 214]), false, 'the second half has no lights');
    assert.equal(w.gotSide(400, 5), false, 'inner side of the first half'); assert.equal(w.gotSide(400, 9), false, 'inner side of the second half'); assert.equal(w.gotSide(400, -5), true);
  }
});
test('two halves of a wide road: crossing in two steps, linked on the map or not', () => {
  const lights = { highway: 'crossing', crossing: 'traffic_signals' };
  assert.equal(walk(wide({ a: [0, 0, lights], b: [0, 14, lights] }, [['a b', SLOW]]), HOME).got(0, 214), true);
  assert.equal(walk(wide({ c: [-60, 0, lights], d: [-52, 14, lights] }), HOME).got(0, 214), true, 'staggered lights, no path drawn between them');
  assert.equal(walk(wide({ c: [-60, 0, lights], d: [-52, 14, lights] }), HOME, { cross: 'none' }).got(0, 214), false);
  assert.equal(walk(wide({ c: [-60, 0, lights] }), HOME).got(0, 214), false, 'lights on one half only');
  assert.equal(walk(wide({ c: [-20, 0, lights], b: [0, 14, lights] }, [['a b', SLOW]]), HOME).got(0, 214), true, 'a few steps along the middle to the side street');
});
test('two halves of a wide road: a new crossing spans both, and "anywhere" gets over', () => {
  assert.equal(walk(wide(), HOME, { cross: 'anywhere' }).got(0, 214), true);
  const { net } = walk(wide(), HOME), r = net.roads.findIndex((q) => Math.hypot(q.x + 60, q.y) < 1);
  assert.ok(net.roads[r].across >= 0); assert.equal(walk(wide(), HOME, {}, new Set([r])).got(0, 214), true);
});
test('two different fast roads side by side keep their pavements', () => {
  const w = walk(town({ w1: [-1500, 0], e1: [1500, 0], w2: [-1500, 30], e2: [1500, 30] }, [['w1 e1', FAST], ['w2 e2', { ...FAST, name: 'Other Road' }]]), [0, 15], { cross: 'none' });
  assert.equal(w.gotSide(300, 5), true);
});

test('roundabout: along the outside to the next arm, never onto the middle', () => {
  const pts = {}; for (let i = 0; i < 12; i++) pts['r' + i] = [20 * Math.cos((i * Math.PI) / 6), 20 * Math.sin((i * Math.PI) / 6)];
  Object.assign(pts, { w: [-1500, 0], e: [1500, 0], s: [0, -1500], h: [-100, -100], k: [-100, 0], r6: [-20, 0, { highway: 'crossing', crossing: 'zebra' }] });
  const ring = 'r0 r1 r2 r3 r4 r5 r6 r7 r8 r9 r10 r11 r0';
  for (const tags of [{ junction: 'roundabout' }, {}]) {
    const map = town(pts, [[ring, { ...FAST, name: '', ...tags }], ['w k r6', FAST], ['r0 e', FAST], ['s r9', { ...FAST, name: 'South' }], ['h k', SLOW]]);
    const w = walk(map, [-100, -60], { cross: 'marked' });
    assert.equal(w.gotSide(-5, -300), true, 'around the corner into the southern arm'); assert.equal(w.gotSide(5, -300), false, 'over the southern arm');
    assert.equal(w.order.filter((p) => w.net.roadAt[p] >= 0 && Math.abs(Math.hypot(w.net.x[p], w.net.y[p]) - 20) < 1 && p === w.net.cornerFacing(w.net.roadAt[p], (Math.atan2(-w.net.y[p], -w.net.x[p]) + 2 * Math.PI) % (2 * Math.PI))).length <= 1, true, 'the inside of the ring');
  }
});

test('railways and motorways are never crossed on the ground, bridges and tunnels are fine', () => {
  for (const tags of [{ railway: 'rail' }, { railway: 'light_rail' }, { railway: 'subway' }, { highway: 'motorway' }]) {
    for (const m of [undefined, { railway: 'level_crossing' }, { highway: 'traffic_signals' }]) assert.equal(walk(cross(m, tags), HOME, { cross: 'anywhere' }).got(...NORTH), false, JSON.stringify([tags, m]));
    assert.equal(walk(town({ w: [-1500, 0], e: [1500, 0], s: [0, -200], n: [0, 200] }, [['w e', tags], ['s n', SLOW]]), HOME, { cross: 'anywhere' }).got(...NORTH), false, 'no shared point');
    assert.equal(walk(town({ w: [-1500, 0], e: [1500, 0], s: [0, -200], n: [0, 200] }, [['w e', { ...tags, bridge: 'yes' }], ['s n', SLOW]]), HOME, { cross: 'none' }).got(...NORTH), true);
  }
  for (const tags of [{ railway: 'tram' }, { railway: 'abandoned' }, { railway: 'rail', tunnel: 'yes' }]) assert.equal(walk(cross({}, tags), HOME, { cross: 'none' }).got(...NORTH), true, JSON.stringify(tags));
});
test('a level crossing on a fast road stops the pavement too', () => {
  const w = walk(town({ ...P, u: [200, -900], x: [200, 0], v: [200, 900] }, [['w m x e', FAST], ['u x v', { railway: 'rail' }], ['s m', SLOW]]), HOME, { cross: 'anywhere' });
  assert.equal(w.gotSide(150, -5), true); assert.equal(w.gotSide(300, -5), false);
});
test('slip roads: walk past on the other side, cross only at lights, never walk along', () => {
  const slip = (tags) => town({ ...P, x: [200, 0, tags], v: [500, 400] }, [['w m x e', FAST], ['x v', { highway: 'motorway_link' }], ['s m', SLOW], ['m n', SLOW]]);
  assert.equal(walk(slip(), HOME, { cross: 'none' }).gotSide(400, -5), true, 'the slip road leaves on the far side');
  const north = walk(slip(), [0, 60], { cross: 'none' }); assert.equal(north.gotSide(150, 5), true); assert.equal(north.gotSide(400, 5), false); assert.equal(north.gotSide(350, 195), false);
  assert.equal(walk(slip({ highway: 'traffic_signals' }), [0, 60], { cross: 'signals' }).gotSide(400, 5), true);
});

test('separately drawn pavements and crossings', () => {
  const pts = { ...P, m: [0, 0], s1: [0, -6], n1: [0, 6], a1: [-300, -6], b1: [300, -6], a2: [-300, 6], b2: [300, 6] };
  const map = (way, node) => town({ ...pts, m: [0, 0, node] }, [['w m e', { ...FAST, sidewalk: 'separate' }], ['a1 s1 b1', { highway: 'footway', footway: 'sidewalk' }], ['a2 n1 b2', { highway: 'footway', footway: 'sidewalk' }], ['s1 m n1', { highway: 'footway', footway: 'crossing', ...way }], ['s s1', SLOW]]);
  const over = (way, node, mode) => walk(map(way, node), HOME, { cross: mode }).got(300, 6);
  assert.equal(over({ crossing: 'traffic_signals' }, undefined, 'signals'), true); assert.equal(over({ crossing: 'traffic_signals' }, undefined, 'none'), false);
  assert.equal(over({}, { highway: 'crossing', crossing: 'zebra' }, 'signals'), false); assert.equal(over({}, { highway: 'crossing', crossing: 'zebra' }, 'marked'), true);
  assert.equal(over({ crossing: 'traffic_signals' }, { highway: 'crossing', crossing: 'unmarked' }, 'signals'), false, 'the point itself knows better');
});

test('untidy data: doubled, missing and repeated points, one-point ways, loops', () => {
  // two halves of the road end in the same place under different numbers, one of them on a bridge
  const doubled = town({ w: [-1500, 0], a: [100, 0], b: [100, 0], e: [1500, 0], s: [0, -200], m: [0, 0], n: [0, 200] }, [['w m a', FAST], ['b e', { ...FAST, bridge: 'yes', layer: '1' }], ['s m', SLOW], ['m n', SLOW]]);
  assert.equal(walk(doubled, HOME).got(...NORTH), false);
  const gap = town({ w: [-1500, 0], a: [100, 0], b: [101.5, 0], e: [1500, 0], s: [0, -200], m: [0, 0], n: [0, 200] }, [['w m a', FAST], ['b e', FAST], ['s m', SLOW], ['m n', SLOW]], { radius: 5000 });
  assert.equal(walk(gap, HOME).got(...NORTH), false, 'a gap of a step');
  assert.equal(walk(town(P, [['w m q e', FAST], ['s m', SLOW], ['m n', SLOW]]), HOME).got(...NORTH), false, 'the road goes on over a missing point');
  assert.equal(walk(town({ ...P, k: [50, -100], l: [90, -100] }, [['w m e', FAST], ['s m', SLOW], ['k q l', SLOW], ['s k', SLOW]]), HOME).got(90, -100), false, 'a path over a missing point is not trusted');
  const odd = town({ ...P, k: [50, -100], l: [50, -100] }, [['w w m m q m e', FAST], ['s m', SLOW], ['m n', SLOW], ['s', SLOW], ['', SLOW], ['q', FAST], ['s k l k s', SLOW]]);
  assert.equal(walk(odd, HOME).got(...NORTH), false); assert.equal(walk(odd, HOME).got(50, -100), true);
  const island = town({ a: [-100, -100], b: [100, -100], c: [100, 100], d: [-100, 100], s: [0, 0], k: [50, 0], n: [0, 300], m: [0, 100] }, [['a b c m d a', FAST], ['s k', SLOW], ['m n', SLOW], ['s m', SLOW]]);
  assert.equal(walk(island, [0, 5]).got(0, 300), false, 'a closed loop keeps them in');
});

test('where the road stops: cut edge or real end', () => {
  const short = (more = {}, tags) => town({ w: [-500, 0, tags], e: [500, 0, tags] }, [['w e', FAST]], more), side = (map) => walk(map, [100, -20], { cross: 'none' }).gotSide(300, 5);
  assert.equal(side(short()), false, 'nobody said why it stops');
  assert.equal(side(short({ radius: 400 })), false, 'outside the radius: the map was cut'); assert.equal(side(short({ radius: 1100 })), true, 'inside the radius: it really ends');
  assert.equal(side(short({}, { noexit: 'yes' })), true);
  const on = town({ w: [-500, 0], e: [500, 0], f: [500, -300] }, [['w e', FAST], ['e f', SLOW]]); assert.equal(side(on), true, 'the road turns into a slow street');
  assert.equal(side({ ...on, radius: 400 }), false);
});

test('a stretch without a speed inside a fast street is no gap', () => {
  const S = { ...FAST, highway: 'residential' }, hole = (tags, len = 60) => walk(town({ w: [-1500, 0], a: [-len / 2, 0], m: [0, 0], b: [len / 2, 0], e: [1500, 0], s: [0, -200], n: [0, 200] }, [['w a', S], ['a m b', { highway: 'residential', name: 'Main Road', ...tags }, 7], ['b e', S], ['s m', SLOW], ['m n', SLOW]]), HOME, tags.opts || {}).got(...NORTH);
  assert.equal(hole({}), false); assert.equal(hole({}, 800), true); assert.equal(hole({ maxspeed: '30' }), true, '60 m at 30 is a slow stretch'); assert.equal(hole({ maxspeed: '30' }, 30), false, '30 m is not'); assert.equal(hole({ name: 'Other' }), true);
  assert.equal(hole({ opts: { overrides: { ways: { 7: 'slow' } } } }), true, 'the parent knows better');
});

test('the parent knows better than the map', () => {
  const S = { highway: 'residential', name: 'Quiet' };
  assert.equal(walk(cross({}, S), HOME, { cross: 'none', overrides: { ways: { 1: 'fast' } } }).got(...NORTH), false);
  assert.equal(walk(cross({}, FAST), HOME, { cross: 'none', overrides: { ways: { 1: 'slow' } } }).got(...NORTH), true);
  const id = idOf(P, 'm');
  assert.equal(walk(cross(), HOME, { overrides: { crossings: { [id]: 'signals' } } }).got(...NORTH), true);
  assert.equal(walk(cross({ highway: 'traffic_signals' }), HOME, { overrides: { crossings: { [id]: 'none' } } }).got(...NORTH), false);
  assert.equal(walk(cross({}, { highway: 'motorway' }), HOME, { cross: 'anywhere', overrides: { ways: { 1: 'slow' } } }).got(...NORTH), false, 'a motorway stays one');
});

test('extra: one new crossing opens the other side, only there', () => {
  const { net } = walk(cross(), HOME), r = net.roads.findIndex((q) => q.id === idOf(P, 'm'));
  assert.equal(walk(cross(), HOME, { cross: 'none' }, new Set([r])).got(...NORTH), true);
});

test('garage ramps under the road are not a way across, a pedestrian tunnel is', () => {
  assert.equal(flyover({ highway: 'service', tunnel: 'yes' }), false); assert.equal(flyover({ highway: 'service', tunnel: 'yes', foot: 'yes' }), true);
});
