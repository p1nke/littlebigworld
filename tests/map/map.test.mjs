import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { explore } from '../../src/engine/index.js';
import { segmentsCross } from '../../src/engine/geo.js';
import { shapeOf } from '../../src/map/shape.js';
import { offsetLine, stopLines, namedLines, usedCrossings } from '../../src/map/roads.js';
import { joinRings, groundKind, pitchFrame } from '../../src/map/ground.js';
import { wayAt } from '../../src/map/hit.js';
import { createRoom, wrap } from '../../src/map/names.js';
import { ICON_KINDS } from '../../src/map/icons.js';
import { KINDS } from '../../src/engine/places.js';

const root = new URL('../../', import.meta.url), demos = ['leipzig-south', 'utrecht', 'heidelberg', 'helsinki-kallio'];
const worlds = demos.map((d) => { const osm = JSON.parse(fs.readFileSync(new URL(`demo/${d}.json`, root))); const world = explore(osm, osm.home); return { d, world, shape: shapeOf(world) }; });

// Can a street this child reaches be seen from here, with no fast road or railway in between?
const explained = (world, x, y, within = 175) => world.streets.some((t) => {
  const w = Math.hypot(t.bx - t.ax, t.by - t.ay) || 1, off = t.side * 1.5, tx = (t.ax + t.bx) / 2 - ((t.by - t.ay) / w) * off, ty = (t.ay + t.by) / 2 + ((t.bx - t.ax) / w) * off;
  return Math.hypot(tx - x, ty - y) < within && !world.net.barriers.some((c) => segmentsCross(x, y, tx, ty, c[0], c[1], c[2], c[3]));
});

// The one thing the map must never do. Once caught a street that ended exactly on a fast road and spilled over by a rounding error.
// (The colour may bend around the end of a wall, where no straight line explains it, so two stray spots in a hundred are allowed.)
test('colour never leaks over a fast road or railway', () => {
  for (const { d, world, shape } of worlds) {
    let looked = 0, odd = 0;
    for (const b of world.net.barriers) {
      const L = Math.hypot(b[2] - b[0], b[3] - b[1]) || 1;
      for (const q of [6, -6]) { const x = (b[0] + b[2]) / 2 - ((b[3] - b[1]) / L) * q, y = (b[1] + b[3]) / 2 + ((b[2] - b[0]) / L) * q; if (!shape.contains(x, y)) continue; looked++; if (!explained(world, x, y)) odd++; }
    }
    assert.ok(looked > 100, `${d}: looked at ${looked}`); assert.ok(odd / looked < 0.02, `${d}: ${odd} of ${looked} spots have colour without a reason`);
  }
});

test('a street that ends on a fast road colours only its own side, whatever the rounding', () => {
  let leaks = 0;
  for (let k = 0; k < 60; k++) {
    const x = 0.1 + k * 0.37, y = 0.3 + k * 0.11, ax = x - 23.7 - k * 0.013, net = { barriers: [[x, y - 90, x, y, 0, 1], [x, y, x, y + 90, 1, 2]] };
    const s = shapeOf({ net, streets: [{ ax, ay: y + 1 / 3, bx: x, by: y, da: 0, db: 24, side: 0, way: 0 }] }); for (const d of [-9, 0, 9]) if (s.contains(x + 5, y + d)) leaks++;
  }
  assert.equal(leaks, 0);
});

test('beyond a stop edge there is colour only where another way leads', () => {
  let all = 0;
  for (const { d, world, shape } of worlds) {
    let n = 0; const odd = [];
    for (const w of world.walls) for (const [ax, ay, bx, by, side] of w.lines) {
      const L = Math.hypot(bx - ax, by - ay); if (L < 8) continue; n++; const x = (ax + bx) / 2 + ((by - ay) / L) * side * 7, y = (ay + by) / 2 - ((bx - ax) / L) * side * 7;
      if (shape.contains(x, y) && !explained(world, x, y)) odd.push(`${w.name} at ${x | 0}, ${y | 0}`);
    }
    all += n; assert.ok(odd.length <= Math.max(1, n / 50), `${d}: ${odd.join('; ')}`);
  }
  assert.ok(all > 60, 'only looked at ' + all);
});

test('the shape covers the reached streets and grows outward from the door', () => {
  for (const { d, world, shape } of worlds) {
    const slow = world.streets.filter((s) => !s.side), hit = slow.filter((s) => shape.contains((s.ax + s.bx) / 2, (s.ay + s.by) / 2)).length;
    assert.ok(hit / slow.length > 0.97, `${d}: ${hit}/${slow.length}`);
    const { door } = world; assert.ok(shape.whenAt(door.x, door.y) < 20 || door.onFastRoad); assert.ok(shape.last > 600 && shape.last < 1100, d + ' ' + shape.last);
  }
});

test('stop lines keep the child on the left, and offsets go to the left', () => {
  assert.deepEqual(offsetLine([[0, 0], [10, 0]], 2), [[0, 2], [10, 2]]);
  const lines = stopLines([{ name: 'A', lines: [[0, 0, 10, 0, 1], [20, 0, 10, 0, -1]] }]);
  assert.deepEqual(lines, [[[0, 0], [10, 0], [20, 0]]]);
});

test('a street cut into short ways becomes one line to write on, a namesake elsewhere does not join', () => {
  const way = (line) => ({ name: 'Elm', cls: 'slow', highway: 'residential', line }), out = namedLines([way([[0, 0], [50, 0]]), way([[100, 0], [50, 0]]), way([[0, 900], [50, 900]])]);
  assert.deepEqual(out.map((l) => Math.round(l.metres)).sort((a, b) => a - b), [50, 100]);
});

test('zebra stripes appear only where this child may cross', () => {
  const { world } = worlds[0]; for (const c of usedCrossings(world)) assert.equal(c.control, 'signals');
  assert.ok(worlds.some(({ world: w }) => usedCrossings(w).length > 0)); assert.equal(usedCrossings({ ...world, options: { ...world.options, cross: 'none' } }).length, 0);
});

test('a finger near a street and its pavement means the street; far away means nothing', () => {
  const street = { cls: 'slow', highway: 'residential', line: [[0, 0], [100, 0]] }, pavement = { cls: 'slow', highway: 'footway', path: true, line: [[0, 6], [100, 6]] };
  assert.equal(wayAt([pavement, street], 50, -5, 1), street); assert.equal(wayAt([pavement], 50, -6, 1), pavement); assert.equal(wayAt([street], 50, 60, 1), null); assert.equal(wayAt([street], 50, 22, 1), street);
});

test('shore lines join into rings, whichever way they run', () => {
  const ways = new Map([[1, { nodes: [1, 2, 3] }], [2, { nodes: [1, 4, 3] }]]); assert.deepEqual(joinRings([{ ref: 1 }, { ref: 2 }], ways), [[1, 2, 3, 4, 1]]);
});

test('ground, pitches, labels and icons', () => {
  assert.equal(groundKind({ landuse: 'basin' }), 'water'); assert.equal(groundKind({ leisure: 'park' }), 'park'); assert.equal(groundKind({ highway: 'residential' }), null);
  const f = pitchFrame([[0, 0], [0, 100], [60, 100], [60, 0]]); assert.deepEqual([f.x, f.y, f.long, f.wide].map(Math.round), [30, 50, 100, 60]);
  const room = createRoom(); room.take([0, 0, 50, 50]); assert.equal(room.free([49, 49, 60, 60]), false); assert.equal(room.free([51, 0, 60, 60]), true);
  assert.deepEqual(wrap('Grundschule am Wasserturm'), ['Grundschule am', 'Wasserturm']); assert.deepEqual([...KINDS].sort(), [...ICON_KINDS].sort());
});

// ---- colours, read from the real file

const css = fs.readFileSync(new URL('styles/tokens.css', root), 'utf8'), sets = { light: css.slice(css.indexOf(":root, "), css.indexOf(":root[data-theme='dark']")), dark: css.slice(css.indexOf(":root[data-theme='dark']"), css.indexOf('@media')) };
const colour = (set, name) => sets[set].match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`))[1], lin = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const light = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b, ratio = (a, b) => { const [p, q] = [light(a), light(b)].sort((x, y) => y - x); return (p + 0.05) / (q + 0.05); };
// how a person without green or red cones sees it (Machado 2009, full strength)
const SEES = { deutan: [[0.367, 0.861, -0.228], [0.28, 0.673, 0.047], [-0.012, 0.043, 0.969]], protan: [[0.152, 1.053, -0.205], [0.115, 0.786, 0.099], [-0.004, -0.048, 1.052]], usual: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
const seen = (m, h) => { const c = lin(h); return m.map((r) => Math.min(1, Math.max(0, r[0] * c[0] + r[1] * c[1] + r[2] * c[2]))); };

test('names on the map have at least 4.5 to 1 against their halo and the ground', () => {
  for (const s of ['light', 'dark']) for (const [a, b] of [['beyond-ink', 'beyond'], ['rug-ink', 'rug-halo'], ['rug-ink', 'rug'], ['beyond-ink', 'beyond-street']]) { const r = ratio(lin(colour(s, a)), lin(colour(s, b))); assert.ok(r >= 4.5, `${s}: ${a} on ${b} is ${r.toFixed(2)}`); }
  for (const s of ['light', 'dark']) assert.ok(ratio(lin('#ffffff'), lin(colour(s, 'tarmac'))) >= 4.5);
});
test('edge of the world, fast road and stop edge stay apart for colour-blind eyes, by lightness alone', () => {
  for (const s of ['light', 'dark']) for (const [who, m] of Object.entries(SEES)) for (const [a, b, least] of [['rug-edge', 'beyond', 3], ['tarmac', 'rug', s === 'light' ? 3 : 1.6], ['stop', 'stop-gap', 2.2], ['stop-gap', 'tarmac', 4.5]]) { const r = ratio(seen(m, colour(s, a)), seen(m, colour(s, b))); assert.ok(r >= least, `${s}, ${who}: ${a} against ${b} is ${r.toFixed(2)}`); }
});
