import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUpload } from '../../src/data/upload.js';
const OSM = `\uFEFF<?xml version='1.0' encoding='UTF-8'?>\n<osm version="0.6"><!-- <node id="99" lat="1" lon="1"/> --><bounds minlat="60.18" minlon="24.94" maxlat="60.20" maxlon="24.98"/>
<node id="1" lat="60.18" lon="24.94"/><node id="2" lat="60.19" lon="24.95"><tag k="highway" v="crossing"/><tag k="note" v="a > b"/></node><node id='3' lat='60.2' lon='24.96' action='delete'/>
<way id="7"><nd ref="1"/><nd ref="2"/><tag k="highway" v="residential"/><tag k="name" v="Pär &amp; &#xC5;ke&apos;s &quot;gata&quot;"/></way><way id="8"><nd ref="1"/><nd ref="2"/><tag k="building" v="yes"/></way>
<relation id="9"><member type="way" ref="8" role="outer"/><tag k="type" v="multipolygon"/><tag k="leisure" v="park"/></relation></osm>`;
const file = (s) => new Blob([s]);
test('.osm file', async () => {
  const m = await parseUpload(file(OSM)); assert.deepEqual(m.elements.map((e) => e.type[0] + e.id), ['n1', 'n2', 'w7', 'w8', 'r9']); assert.equal(m.elements[2].tags.name, 'Pär & Åke\'s "gata"'); assert.deepEqual(m.elements[1].tags, { highway: 'crossing' });
  assert.ok(Math.abs(m.centre.lat - 60.19) < 1e-9 && Math.abs(m.centre.lon - 24.96) < 1e-9); assert.ok(m.radius > 1000 && m.radius < 1120, m.radius);
});
test('Overpass JSON', async () => { const m = await parseUpload(file(JSON.stringify({ osm3s: { timestamp_osm_base: '2026-01-02T03:04:05Z' }, elements: [{ type: 'node', id: 1, lat: 1, lon: 2 }, { type: 'node', id: 2, lat: 1.01, lon: 2.01 }, { type: 'way', id: 3, nodes: [1, 2], tags: { highway: 'footway' } }] }))); assert.equal(m.elements.length, 3); assert.equal(m.mapDate, '2026-01-02'); });
test('other files', async () => {
  for (const s of ['', 'hello', '{"a":1}', '<html></html>', 'null', '<gpx/>']) await assert.rejects(parseUpload(file(s)), { code: 'bad-file' }, s);
  await assert.rejects(parseUpload(file('{"elements":[]}')), { code: 'empty' }); await assert.rejects(parseUpload({ size: 1e9 }), { code: 'too-big' });
});
