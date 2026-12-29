import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { explore } from '../../src/engine/index.js';
import { markStreet, markWalk, markLines, dealLists, cleanDeal, isMarked, walkable, emptyDeal } from '../../src/ui/dealmodel.js';
import { createMemory } from '../../src/ui/memory.js';
const osm = JSON.parse(readFileSync(new URL('../../demo/leipzig-suedvorstadt.json', import.meta.url), 'utf8')), w = explore(osm, osm.home, { cross: 'signals' }), street = (n) => w.net.ways.find((x) => x.name === n && walkable(w).has(x.id));
const metres = (l) => l.reduce((s, { line }) => s + line.slice(1).reduce((m, p, i) => m + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0), 0);

test('a street is marked in one tap and unmarked in a second, and nothing beyond their world can be marked', () => {
  const m = markStreet(w, {}, street('Kantstraße'), 'alone'); assert.deepEqual(dealLists(w, m).alone, { names: ['Kantstraße'], nameless: 0 }); assert.deepEqual(markStreet(w, m, street('Kantstraße'), 'alone'), {});
  assert.deepEqual(dealLists(w, markStreet(w, m, street('Kantstraße'), 'us')).us.names, ['Kantstraße']);
  assert.equal(markStreet(w, {}, w.net.ways.find((x) => x.cls === 'slow' && !walkable(w).has(x.id)), 'alone'), null);
});
test('a tapped place marks the walk there, about as long as the walk, and never loosens a stricter mark', () => {
  const school = w.places.find((p) => p.kind === 'primary'), m = markWalk(w, {}, school, 'alone'), long = metres(markLines(w, m)[0].lines); assert.ok(Math.abs(long - school.metres) < 60, `${long} m marked, ${school.metres} m walk`);
  const strict = markWalk(w, {}, school, 'us'); assert.equal(metres(markLines(w, markWalk(w, strict, school, 'alone'))[0].lines), 0);
  assert.equal(markWalk(w, {}, w.places.find((p) => p.status === 'cut-off'), 'us'), null);
});
test('a deal survives being kept, drops nonsense, and is forgotten with the home', () => {
  const marks = markWalk(w, markStreet(w, {}, street('Kantstraße'), 'friend'), w.places.find((p) => p.kind === 'primary'), 'alone'), d = { ...emptyDeal(), marks, off: ['tell'], own: 'Moss', by: '18:00' }, back = cleanDeal(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(back, d); assert.ok(isMarked(w, back)); assert.deepEqual(cleanDeal({ marks: { x: 'alone', 5: 'fly' }, by: '99:99', off: 'all' }), emptyDeal());
  const box = new Map(), mem = createMemory({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }); mem.set('home', { lat: 1, lon: 2 }); mem.set('deal', d); mem.forgetHome(); assert.ok(![...box.values()].join().includes('Moss'));
});
