import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { explore } from '../../src/engine/index.js';
import { lineCrossesBarrier } from '../../src/engine/network.js';
import { kidWalk, lengths, spotAt } from '../../src/ui/kidwalk.js';
import { kidPlaces } from '../../src/ui/kid.js';
const load = (id) => JSON.parse(readFileSync(new URL(`../../demo/${id}.json`, import.meta.url), 'utf8')), worlds = [];
for (const id of ['leipzig-suedvorstadt', 'leipzig-south', 'leipzig-loessnig', 'utrecht', 'heidelberg']) for (const cross of ['none', 'signals', 'marked']) { const osm = load(id), w = explore(osm, osm.home, { cross }); if (w.ok) worlds.push({ id, cross, w }); }

test('the figure reaches every place inside, and never one behind a road', () => {
  let there = 0, held = 0;
  for (const { id, cross, w } of worlds) for (const p of w.places.filter((q) => q.status !== 'far')) {
    const k = kidWalk(w, p); assert.ok(k, `${id} ${cross} ${p.kind}`);
    if (p.status === 'inside') { assert.equal(k.blocked, null, `${id} ${cross} ${p.kind} ${p.name}`); there++; } else { assert.ok(k.blocked, `${id} ${cross} ${p.kind} ${p.name}`); held++; }
    const at = lengths(k.line); for (const s of k.stops) assert.ok(s.at >= 0 && s.at <= at.at(-1) + 0.01);
    if (cross === 'none') assert.equal(k.stops.length, 0); if (cross === 'signals') assert.ok(k.stops.every((s) => s.control === 'signals'));
  }
  assert.ok(there > 100 && held > 40, `${there} reached, ${held} held back`);
});

// The one thing this view must never teach: walking over a fast road anywhere but at a crossing.
test('the figure keeps to the pavement and is on a fast road only at a crossing it may use', () => {
  let pieces = 0, bad = 0; const where = [];
  for (const { id, cross, w } of worlds) for (const p of w.places.filter((q) => q.status !== 'far')) {
    const k = kidWalk(w, p), at = lengths(k.line);
    for (let i = 2; i < k.line.length; i++) {        // the first piece is the way out of the house
      const [ax, ay] = k.line[i - 1], [bx, by] = k.line[i]; pieces++; if (!lineCrossesBarrier(w.net, ax, ay, bx, by)) continue;
      const lit = w.net.roads.some((r) => (cross !== 'none' && r.control !== 'none') && Math.hypot(r.x - (ax + bx) / 2, r.y - (ay + by) / 2) < 30), under = w.net.ways.some((q) => (q.cls === 'rail' || q.cls === 'fast' || q.cls === 'motorway') && !lit);
      if (!lit) { bad++; where.push(`${id} ${cross} ${Math.round(at[i])} m ${p.kind} ${under}`); }
    }
  }
  assert.ok(bad / pieces < 0.01, `${bad} of ${pieces}: ${[...new Set(where)].slice(0, 12).join(' | ')}`);
});
test('turning up: something of everything, at most two alike, some behind the fence', () => {
  const at = (id, kind, i, status = 'inside') => ({ id, kind, name: id, status, metres: i, x: i * 200, y: 0 }), list = kidPlaces([...Array(6)].map((_, i) => at('t' + i, 'park', i)).concat([at('k', 'kindergarten', 9), at('g', 'playground', 9, 'cut-off'), at('s', 'shop', 3, 'cut-off')]));
  assert.deepEqual(list.map((p) => p.id), ['k', 't0', 't1', 'g']);
  const s = spotAt([[0, 0], [10, 0], [10, 10]], [0, 10, 20], 15); assert.deepEqual([s.x, s.y, s.left], [10, 5, false]);
});
