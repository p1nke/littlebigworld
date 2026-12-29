import test from 'node:test';
import assert from 'node:assert/strict';
import { playPlaces } from '../../src/share/playmap.js';
const at = (id, kind, i, name = id) => ({ id, kind, name, status: 'inside', metres: 100 + i, x: i * 200, y: 0 });

test('the list to tick: schools and playgrounds before shops, never more than fit, nothing out of reach', () => {
  const places = [...Array(6)].map((_, i) => at('shop' + i, 'shop', i)).concat([at('k', 'kindergarten', 7), at('p', 'primary', 8), at('g', 'playground', 9), at('b', 'library', 10), { ...at('far', 'playground', 11), status: 'cut-off' }]);
  const rows = playPlaces(places, 5).map((r) => r.place.id);
  assert.deepEqual(rows.slice(0, 4), ['k', 'p', 'g', 'b']); assert.equal(rows.length, 5); assert.ok(!rows.includes('far'));
});
test('many of one kind do not push the others out', () => {
  const places = [...Array(12)].map((_, i) => at('g' + i, 'playground', i)).concat([at('b', 'library', 20), at('w', 'park', 21)]);
  const rows = playPlaces(places, 6).map((r) => r.place.kind); assert.ok(rows.includes('library') && rows.includes('park')); assert.equal(rows.length, 6);
});
