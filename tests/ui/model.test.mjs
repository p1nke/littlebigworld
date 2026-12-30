import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { pitches, minutes, shareWord, listPlaces, shortList, roadsInTheWay, opensList, worthTrying, missingKinds, KIND_ORDER } from '../../src/ui/model.js';
import { createExplorer, straightWay } from '../../src/ui/explorer.js';
import { piecesOf, addCorrection, undoCorrection, overridesFrom } from '../../src/ui/corrections.js';
import { DEFAULTS } from '../../src/engine/index.js';

const place = (kind, metres, extra = {}) => ({ id: kind + metres, kind, metres, name: '', status: 'inside', x: metres * 10, y: 0, ...extra });

test('a pitch is 0.714 hectares, a child walks 60 m a minute', () => {
  assert.equal(pitches(24.75), 35); assert.equal(pitches(0.25), 0); assert.equal(pitches(0.75), 1);
  assert.equal(minutes(800), 13); assert.equal(minutes(10), 1);
});
test('a share is told as the nearest simple fraction', () => {
  for (const [s, w] of [[0.03, 'tiny'], [0.11, 'tenth'], [0.294, 'third'], [0.52, 'half'], [0.8, 'threequarters'], [0.94, 'most'], [1, 'all']]) assert.equal(shareWord(s), w);
});
test('kindergartens and primary schools lead the list, then playgrounds, however far they are', () => {
  const rows = listPlaces([place('shop', 5), place('playground', 40), place('primary', 700), place('kindergarten', 600), place('kindergarten', 100)], 'inside');
  assert.deepEqual(rows.map((r) => r.place.id), ['kindergarten100', 'kindergarten600', 'primary700', 'playground40', 'shop5']);
  assert.deepEqual(KIND_ORDER.slice(0, 3), ['kindergarten', 'primary', 'playground']);
});
test('nameless neighbours of one kind become one line, named ones do not', () => {
  const near = { x: 0 }; const rows = listPlaces([place('pitch', 10, near), place('pitch', 20, near), place('pitch', 30, { ...near, name: 'Bolzplatz' })], 'inside');
  assert.deepEqual(rows.map((r) => r.n), [2, 1]);
});
test('a long list is cut, keeps its order and never hides a single line', () => {
  const rows = listPlaces([1, 2, 3, 4, 5].flatMap((i) => [place('shop', i, { name: 's' + i }), place('kindergarten', i, { name: 'k' + i })]), 'inside'), some = shortList(rows);
  assert.equal(some.length, 6); assert.ok(some.some((r) => r.place.kind === 'shop')); assert.deepEqual(some, rows.filter((r) => some.includes(r)));
  assert.equal(shortList(rows.slice(0, 7)).length, 7);
});
test('only roads this child may not cross are in the way', () => {
  const walk = { crosses: [{ names: ['A', 'B'], control: 'none' }, { names: ['B'], control: 'none' }, { names: ['C'], control: 'signals' }, { names: ['D'], control: 'marked' }, { names: [], control: 'none' }] };
  assert.deepEqual(roadsInTheWay(walk, 'signals'), ['B', 'D', '']); assert.deepEqual(roadsInTheWay(walk, 'marked'), ['B', '']);
  assert.deepEqual(roadsInTheWay({ crosses: [{ names: ['A', 'B'], control: 'none' }] }, 'none', [{ name: 'B' }]), ['B']);
});
test('a crossing is offered only when it changes something', () => {
  assert.equal(worthTrying({ gain: 0.25, opens: [] }), false); assert.equal(worthTrying({ gain: 0.25, opens: [{}] }), true); assert.equal(worthTrying(undefined), false);
  assert.equal(worthTrying({ gain: 1, opens: [] }, 102), false, 'one pitch more in a world of 142'); assert.equal(worthTrying({ gain: 4, opens: [] }, 102), true);
  assert.deepEqual(opensList([place('pitch', 1), place('pitch', 2), place('library', 3, { name: 'L' })]).map((o) => [o.kind, o.name, o.n]), [['library', 'L', 1], ['pitch', '', 2]]);
  assert.deepEqual(missingKinds([place('kindergarten', 1, { status: 'cut-off' }), place('primary', 1, { status: 'far' })]), ['primary', 'playground']);
});

const osm = JSON.parse(readFileSync(new URL('../../demo/leipzig-south.json', import.meta.url))), rules = { ...DEFAULTS, overrides: { ways: {}, crossings: {} } };

test('Leipzig: the walk read back is as long as the engine says, and names the road in the way', async () => {
  const ex = createExplorer(osm, osm.home); await ex.build(rules); const w = ex.world(rules), cut = w.places.filter((p) => p.status === 'cut-off'); assert.ok(cut.length > 3);
  for (const p of cut) { const s = straightWay(w, p); assert.ok(s && s.metres <= p.metres + 1, p.name); assert.ok(roadsInTheWay(s, 'signals', w.walls).length > 0, p.name); }
});
test('Leipzig: correcting the street that holds them in makes the world bigger, and undoing it brings the old one back', async () => {
  const ex = createExplorer(osm, osm.home); await ex.build(rules); const small = ex.world(rules), way = ex.net.ways.find((x) => x.name === 'Rathausstraße' && x.cls === 'fast'), pieces = piecesOf(ex.net, way);
  assert.ok(pieces.length > 1); assert.ok(pieces.every((p) => p.name === way.name && !p.path));
  const list = addCorrection([], { kind: 'way', name: way.name, ids: pieces.map((p) => p.id), says: 'slow', was: 'fast' }), o = { ...rules, overrides: overridesFrom(list) };
  await ex.build(o); assert.ok(ex.world(o).hectares > small.hectares * 1.5);
  const back = { ...rules, overrides: overridesFrom(undoCorrection(list, list[0])) }; await ex.build(back); assert.equal(ex.world(back).hectares, small.hectares);
});
test('Leipzig: trying the best crossing gives exactly the gain it promised, and the new walk uses it', async () => {
  const ex = createExplorer(osm, osm.home); await ex.build(rules); const w = ex.world(rules); await ex.finish(w); const c = w.crossings[0], big = ex.world(rules, c);
  assert.equal(big.hectares - w.hectares, c.gain);
  const goal = big.places.find((p) => p.id === c.opens[0].id); assert.equal(goal.status, 'inside');
  assert.ok(ex.route(big, goal, c).crosses.some((x) => x.x === c.x && x.y === c.y));
});
import { howMany } from '../../src/ui/sites.js';
test('a long work with several signs is one work', () => { const w = { source: 'A', name: 'Long Street', until: '2027-01-01' }; assert.equal(howMany([w, { ...w }, { ...w, name: 'Other' }]), 2); });
