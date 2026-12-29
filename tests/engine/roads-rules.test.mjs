import test from 'node:test';
import assert from 'node:assert/strict';
import { town, walk } from '../fixtures/tiny.mjs';
import { parseSpeed, classifyWay, DEFAULTS } from '../../src/engine/rules.js';

const SPEEDS = [
  [{ maxspeed: '50' }, 50], [{ maxspeed: '30 mph' }, 48], [{ maxspeed: '20mph' }, 32], [{ maxspeed: '25 mph' }, 40], [{ maxspeed: '30 km/h' }, 30], [{ maxspeed: 'walk' }, 7], [{ maxspeed: 'none' }, 130],
  [{ maxspeed: 'FI:urban' }, 50], [{ maxspeed: 'SE:urban' }, 50], [{ maxspeed: 'RU:urban' }, 60], [{ maxspeed: 'DE:rural' }, 100], [{ maxspeed: 'NL:rural' }, 80], [{ maxspeed: 'BE-VLG:urban' }, 50], [{ maxspeed: 'DE:zone:30' }, 30], [{ maxspeed: 'FR:zone30' }, 30],
  [{ 'maxspeed:type': 'GB:nsl_single' }, 97], [{ 'maxspeed:type': 'GB:nsl_restricted' }, 48], [{ 'maxspeed:type': 'GB:zone20' }, 32], [{ maxspeed: '30', 'maxspeed:type': 'GB:sign' }, 48], [{ 'zone:maxspeed': 'DE:30' }, 30], [{ 'source:maxspeed': 'zone30' }, 30], [{ 'zone:traffic': 'DE:urban' }, 50],
  [{ maxspeed: '30;50' }, 50], [{ maxspeed: '100|80|60' }, 100], [{ 'maxspeed:forward': '30', 'maxspeed:backward': '50' }, 50], [{ maxspeed: '30', 'maxspeed:forward': '50' }, 50],
  [{ maxspeed: '50', 'maxspeed:conditional': '30 @ (Mo-Fr 07:00-17:00; Sa 08:00-12:00)' }, 50], [{ maxspeed: '30', 'maxspeed:conditional': '50 @ (20:00-06:00)' }, 50], [{ 'maxspeed:conditional': '30 @ (Mo-Fr 07:00-17:00)' }, null], [{ maxspeed: '30 @ (Mo-Fr 07:00-17:00)' }, null],
  [{ maxspeed: 'signals' }, null], [{ maxspeed: 'variable' }, null], [{ maxspeed: '0' }, null], [{ maxspeed: 'fixme' }, null], [{ 'source:maxspeed': '2011 survey' }, null], [{ 'source:maxspeed': 'sign' }, null], [{}, null],
];
for (const [tags, want] of SPEEDS) test(`speed ${JSON.stringify(tags)} → ${want}`, () => assert.equal(parseSpeed(tags), want));

const cls = (tags, opts = {}, ctx = {}) => classifyWay(tags, { ...DEFAULTS, ...opts }, ctx)?.cls ?? null;
const KINDS = [
  ['British street of houses at 30 mph', { highway: 'residential', maxspeed: '30 mph' }, 'slow'], ['British main road at 30 mph', { highway: 'secondary', maxspeed: '30 mph' }, 'fast'], ['American street of houses at 25 mph', { highway: 'residential', maxspeed: '25 mph' }, 'slow'], ['British main road at 20 mph', { highway: 'secondary', maxspeed: '20 mph' }, 'slow'],
  ['street of houses at 50', { highway: 'residential', maxspeed: '50' }, 'fast'], ['main road at 40', { highway: 'tertiary', maxspeed: '40' }, 'fast'], ['main road without a speed', { highway: 'tertiary' }, 'fast'], ['street without a speed', { highway: 'residential' }, 'slow'],
  ['main road, 30 in school hours only', { highway: 'secondary', 'maxspeed:conditional': '30 @ (Mo-Fr 07:00-17:00)' }, 'fast'], ['changing signs', { highway: 'residential', maxspeed: 'signals' }, 'fast'],
  ['busway', { highway: 'busway' }, 'fast'], ['guided busway', { highway: 'bus_guideway' }, 'fast'], ['cycleway closed to walkers', { highway: 'cycleway', foot: 'no' }, null], ['cycleway', { highway: 'cycleway' }, 'slow'], ['private driveway', { highway: 'service', service: 'driveway', access: 'private' }, null], ['open driveway', { highway: 'service', service: 'driveway' }, 'slow'],
  ['car park lane', { highway: 'service', service: 'parking_aisle' }, 'slow'], ['building site', { highway: 'construction', construction: 'primary' }, null], ['planned road', { highway: 'proposed' }, null], ['private fast road', { highway: 'primary', access: 'private' }, 'fast'], ['motorway', { highway: 'motorway' }, 'motorway'], ['tram', { railway: 'tram' }, null], ['platform', { highway: 'platform' }, 'slow'],
];
for (const [name, tags, want] of KINDS) test(`${name} is ${want}`, () => assert.equal(cls(tags), want));

test('unclassified without a speed follows the surroundings, and always says so', () => {
  const t = { highway: 'unclassified' };
  assert.equal(cls(t, {}, { builtUp: true }), 'slow'); assert.equal(cls(t, {}, { builtUp: false }), 'fast'); assert.equal(cls(t, { unsureIs: 'fast' }, { builtUp: true }), 'fast'); assert.equal(cls(t, { unsureIs: 'slow' }, {}), 'slow');
  assert.equal(classifyWay(t).unsure, true);
});

test('a road without a speed is slow between houses and fast between fields', () => {
  const pts = { w: [-1500, 0], m: [0, 0], e: [1500, 0], s: [0, -200], n: [0, 200], a: [-140, 60], b: [140, 60], c: [-140, -60], d: [140, -60] }, road = [['w m e', { highway: 'unclassified', name: 'Lane' }], ['s m', { highway: 'track' }], ['m n', { highway: 'track' }]], houses = [['a b', { highway: 'residential' }], ['c d', { highway: 'residential' }]];
  assert.equal(walk(town(pts, road), [0, -60], { cross: 'none' }).got(0, 200), false); assert.equal(walk(town(pts, [...road, ...houses]), [0, -60], { cross: 'none' }).got(0, 200), true);
});
