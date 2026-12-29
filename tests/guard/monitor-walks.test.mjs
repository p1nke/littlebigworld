// The made-up children and phones have to be right, or the guard lab proves nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { explore, areaOf } from '../../src/engine/index.js';
import { barriersOf } from '../../src/engine/network.js';
import { segmentsCross } from '../../src/engine/geo.js';
import { groundOf, quietOuting, leavingOuting, DOING } from '../../src/guard/walks.js';
import { random, skyOver, positions } from '../../src/guard/noise.js';
import { createMonitor } from '../../src/guard/monitor.js';

const osm = JSON.parse(fs.readFileSync(new URL('../../demo/leipzig-south.json', import.meta.url))), world = explore(osm, osm.home, { cross: 'none' }), ground = groundOf(world), area = areaOf(world, { pad: 60 });
// fast roads only: paths may pass under a railway bridge
const overRoad = (w, from, to) => { let n = 0; for (let t = from + 1; t < to; t++) { const step = [w.x[t - 1], w.y[t - 1], w.x[t], w.y[t]]; if (barriersOf(world.net).along(...step).some((b) => b[4] >= 0 && segmentsCross(...step, b[0], b[1], b[2], b[3]))) n++; } return n; };

test('a child that never leaves never steps over a fast road', () => {
  for (let k = 0; k < 6; k++) { const w = quietOuting(ground, random(k)); assert.ok(w.x.length > 3000); assert.equal(overRoad(w, 1, w.x.length), 0, `outing ${k}`); }
});

test('a child that leaves is on its own side before, on the road for seconds, and then beyond', () => {
  for (let k = 0; k < 6; k++) {
    const w = leavingOuting(ground, random(k), 'on'), { from, over, width } = w.left; assert.equal(overRoad(w, 1, from), 0); assert.ok(overRoad(w, from - 1, over + 1) >= 1);
    assert.ok(width > 8 && width < 60, `road ${width} m`); assert.ok(over - from >= width / 4 && over - from < 60); assert.ok(!area.contains(w.x[over + 1], w.y[over + 1])); assert.equal(DOING[w.doing[over + 1]], 'beyond');
  }
});

test('nobody walks faster than a running child', () => {
  const w = quietOuting(ground, random(9)); for (let t = 1; t < w.x.length; t++) assert.ok(Math.hypot(w.x[t] - w.x[t - 1], w.y[t] - w.y[t - 1]) < 7, `second ${t}`);
});

test('two out of three positions are within the stated error, and the error drifts', () => {
  const n = 40000, walk = { x: new Float32Array(n), y: new Float32Array(n), indoors: new Uint8Array(n) }, calm = { ...skyOver(walk, random(1)), map: [0, 0] }; calm.jx.fill(0); calm.jy.fill(0);
  const p = positions(walk, calm, { error: 10, every: 5 }), near = p.filter((q) => Math.hypot(q.x, q.y) <= 10).length / p.length; assert.ok(near > 0.6 && near < 0.76, String(near));
  let step = 0, size = 0; for (let i = 1; i < p.length; i++) { step += (p[i].x - p[i - 1].x) ** 2; size += 2 * p[i].x ** 2; } assert.ok(step / size < 0.5, 'neighbours should share most of their error');
});

test('the same seed gives the same walk and the same positions', () => {
  const once = () => { const r = random(5), w = leavingOuting(ground, r, 'back'); return JSON.stringify([w.left, positions(w, skyOver(w, r), { error: 10, every: 30 })]); }; assert.equal(once(), once());
});

test('with good positions the monitor stays quiet for quiet children and notices most who walk on', () => {
  const listen = (w, k) => { const m = createMonitor(area); return positions(w, skyOver(w, random(k)), { error: 5, every: 15 }).filter((p) => m.feed(p).event === 'left').map((p) => p.time); };
  let wrong = 0, noticed = 0; for (let k = 0; k < 10; k++) { wrong += listen(quietOuting(ground, random(k)), k).length; const w = leavingOuting(ground, random(100 + k), 'on'); noticed += listen(w, k).some((t) => t > w.left.from) ? 1 : 0; }
  assert.ok(wrong <= 1, `${wrong} false alarms`); assert.ok(noticed >= 8, `${noticed} of 10 noticed`);
});
