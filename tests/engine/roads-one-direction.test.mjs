import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyWay } from '../../src/engine/rules.js';
const is = (tags) => classifyWay(tags).cls, half = { highway: 'secondary', 'maxspeed:forward': '30' };
// Zöllnerweg in Leipzig: found by a separate check of 3,093 walks on 29 December 2026
test('a main road signed 30 in one direction only is not slow', () => {
  assert.equal(is(half), 'fast'); assert.equal(is({ highway: 'secondary', 'maxspeed:backward': '30' }), 'fast');
  assert.equal(is({ ...half, 'maxspeed:backward': '30' }), 'slow'); assert.equal(is({ ...half, oneway: 'yes' }), 'slow'); assert.equal(is({ highway: 'secondary', maxspeed: '30' }), 'slow');
  assert.equal(is({ highway: 'residential', 'maxspeed:forward': '20' }), 'slow'); assert.equal(is({ highway: 'tertiary', 'maxspeed:forward': '70' }), 'fast');
});
