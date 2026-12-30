// Published roadworks: read the way each office writes them, and only ever used as signs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readHelsinki, readFintraffic, readZagreb, signsFor, fileOf } from '../../tools/works.mjs';
import { worksNear, forgetWorks } from '../../src/data/works.js';
import { filesAt } from '../../src/data/own.js';

const zagreb = [{ type: 'ROAD_CLOSED', subtype: 'ROAD_CLOSED_CONSTRUCTION', street: 'Bijenik', polyline: '45.8330 15.9380 45.8325 15.9385', expectedStartTime: '2026-12-05T03:00:00+00:00', expectedEndTime: '2026-12-30T23:30:00+00:00' }, { type: 'ROAD_CLOSED', subtype: 'ROAD_CLOSED_EVENT', street: 'Trg', polyline: '45.8 15.9 45.8 15.91', expectedEndTime: '2027-01-01T00:00:00+00:00' }];
const box = (lon, lat, w, h) => [[lon, lat], [lon + w, lat], [lon + w, lat + h], [lon, lat + h], [lon, lat]];
const dig = (status, until, ring) => ({ geometry: { type: 'MultiPolygon', coordinates: [[ring]] }, properties: { status, tyo_alkaa: '2026-01-01', tyo_paattyy: '2028-05-14', toiminnallinen_kunto: until, osoite: 'Koekatu 1 ' } });
const road = (type) => ({ geometry: { type: 'MultiLineString', coordinates: [[[25.40, 64.8067], [25.41, 64.8067]]] }, properties: { announcements: [{ roadWorkPhases: [{ restrictions: [{ type }], timeAndDuration: { startTime: '2026-12-27T22:00:00.000Z', endTime: '2026-12-30T21:59:59.999Z' }, locationDetails: { roadAddressLocation: { primaryPoint: { roadName: 'Liminka' } } } }] }] } });

test('Zagreb: closed for construction only, with the local day it ends', () => { const r = readZagreb(zagreb); assert.equal(r.length, 1); assert.deepEqual([r[0].name, r[0].until, r[0].line[0]], ['Bijenik', '2026-12-31', [15.938, 45.833]]); });
test('Helsinki: only what is under way, until the street is fit for use again', () => { const r = readHelsinki({ features: [dig('Käynnissä', '2027-02-01', box(24.94, 60.18, 0.001, 0.001)), dig('Päättynyt', '2027-02-01', box(24.94, 60.18, 0.001, 0.001))] }); assert.equal(r.length, 1); assert.deepEqual([r[0].until, r[0].name], ['2027-02-01', 'Koekatu 1']); });
test('Finnish roads: works that say something about people on foot, not lowered speed limits', () => { assert.equal(readFintraffic({ features: [road('speed limit'), road('single lane closed')] }).length, 0); const [w] = readFintraffic({ features: [road('narrow or closed pedestrian and bicyle path')] }); assert.deepEqual([w.name, w.from, w.until], ['Liminka', '2026-12-28', '2026-12-30']); });
test('signs: small holes none, long works several, always on the ground they belong to', () => {
  assert.deepEqual(signsFor({ area: box(24.94, 60.18, 0.0002, 0.0001) }), []);
  const l = [[24.94, 60.18], [24.95, 60.18], [24.95, 60.1801], [24.9401, 60.1801], [24.9401, 60.19], [24.94, 60.19], [24.94, 60.18]], signs = signsFor({ area: l }); assert.ok(signs.length > 3); for (const [lat, lon] of signs) assert.ok(lon <= 24.9401 || lat <= 60.1801, 'inside the L');
  assert.equal(signsFor({ line: [[25.4, 64.8], [25.41, 64.8]] }).length, 3); assert.equal(signsFor({ line: [[25.4, 64.8], [25.4001, 64.8]] }).length, 1);
});
test('the file drops what is over or far ahead; the app asks its own address once and forgets old files', async () => {
  const works = readZagreb(zagreb), source = { name: 'Grad Zagreb', licence: 'x', url: 'y' };
  assert.equal(fileOf([{ source, works }], '2027-01-02').works.length, 0); assert.equal(fileOf([{ source, works: [{ ...works[0], from: '2027-02-01', until: '2027-03-01' }] }], '2026-12-30').works.length, 0);
  const file = fileOf([{ source, works }], '2026-12-30'), asked = []; filesAt('http://x/maps/'); forgetWorks(); globalThis.fetch = async (u) => { asked.push(String(u)); return new Response(JSON.stringify(file)); };
  const home = { lat: 45.833, lon: 15.938 }, near = await worksNear(home, 1000, '2026-12-30'); await worksNear(home, 1000, '2026-12-30'); assert.deepEqual(asked, ['http://x/works/hr.json']); assert.deepEqual([near[0].name, near[0].source], ['Bijenik', 'Grad Zagreb']);
  assert.deepEqual(await worksNear(home, 1000, '2027-03-01'), []); assert.deepEqual(await worksNear({ lat: 45.9, lon: 15.9 }, 1000, '2026-12-30'), []);
  forgetWorks(); globalThis.fetch = async () => { throw new TypeError('offline'); }; assert.deepEqual(await worksNear(home, 1000, '2026-12-30'), []);
});
