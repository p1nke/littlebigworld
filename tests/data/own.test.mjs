// The website's own country files, read back. tests/data/country/maps was made from town.osm by tools/country.py (docs/COUNTRY-FILES.md says how).
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { answer } from './mini-overpass.mjs';
import { fits, findDoor, filesAt, ownMap, ownReverse, ownSearch, tilesFor } from '../../src/data/own.js';
import { loadArea, forgetEverything, buildQuery } from '../../src/data/overpass.js';
import { searchAddress } from '../../src/data/geocode.js';
import { forgetManners } from '../../src/data/ask.js';
import { fold } from '../../src/data/countries.js';
import { tidy } from '../../src/data/keep.js';
import { squareOf, boxOf } from '../../src/data/spot.js';

const HOME = { lat: 61.5042, lon: 25.5121 }, realFetch = globalThis.fetch; let server, broken = null, asked = [];
before(async () => {
  server = createServer((q, a) => { asked.push(q.url); if (broken?.test(q.url)) { a.statusCode = 500; a.end(); return; } try { a.end(readFileSync(new URL('./country/maps' + decodeURI(q.url), import.meta.url))); } catch { a.statusCode = 404; a.end(); } });
  await new Promise((ok) => server.listen(0, ok));
});
after(() => { server.closeAllConnections(); server.close(); });
let outside;
beforeEach(async () => {
  forgetManners(); await forgetEverything(); filesAt(`http://localhost:${server.address().port}/`); broken = null; asked = []; outside = [];
  globalThis.fetch = (url, o) => { if (new URL(url).hostname === 'localhost') return realFetch(url, o); outside.push(String(url)); return Promise.resolve(new Response(JSON.stringify(/photon/.test(url) ? { features: [{ geometry: { coordinates: [12, 51] }, properties: { type: 'street', name: 'Hauptstraße', city: 'Berlin', country: 'Germany' } }] } : { osm3s: {}, elements: [{ type: 'node', id: 1, lat: 1, lon: 1 }, { type: 'node', id: 2, lat: 1, lon: 1.001 }, { type: 'way', id: 3, nodes: [1, 2], tags: { highway: 'residential' } }] }))); };
});
const world = () => {                                   // town.osm as the map service would hold it
  const x = readFileSync(new URL('./country/town.osm', import.meta.url), 'utf8'), at = (s, k) => new RegExp(` ${k}="([^"]*)"`).exec(s)?.[1], out = [];
  for (const [, type, head, body] of x.matchAll(/<(node|way|relation)( [^>]*)>(.*)<\/\1>/g)) {
    const tags = Object.fromEntries([...body.matchAll(/<tag k="([^"]*)" v="([^"]*)"/g)].map((m) => [m[1], m[2]])), e = { type, id: +at(head, 'id'), ...(Object.keys(tags).length && { tags }) };
    if (type === 'node') { e.lat = +at(head, 'lat'); e.lon = +at(head, 'lon'); } else if (type === 'way') e.nodes = [...body.matchAll(/<nd ref="(\d+)"/g)].map((m) => +m[1]);
    else e.members = [...body.matchAll(/<member type="way" ref="(\d+)" role="(\w*)"/g)].map((m) => ({ type: 'way', ref: +m[1], role: m[2] })); out.push(e);
  } return out;
};
const plain = (list) => list.map((e) => ({ ...e, ...(e.tags && { tags: Object.fromEntries(Object.entries(e.tags).sort()) }) }));

test('own files give the same map as the map service would', async () => {
  const box = boxOf(squareOf(HOME), 1100), own = await ownMap(box), want = tidy(answer(buildQuery(box), world()).elements);
  assert.ok(want.length > 30); assert.deepEqual(plain(tidy(own.elements)), plain(want)); assert.ok(own.elements.some((e) => e.type === 'relation' && e.members.some((m) => m.role === 'inner')));
});
test('a home in a country of ours asks nobody outside', async () => {
  const map = await loadArea(HOME); assert.equal(map.source, 'own'); assert.ok(map.elements.length > 30); assert.deepEqual(outside, []);
  assert.ok(!asked.some((u) => /61\.|25\./.test(u)), 'the home is in no request');
});
test('near the border, abroad, or with a broken file, the outside services are asked', async () => {
  await loadArea({ lat: 61.0005, lon: 25.5 }); assert.equal(outside.length, 1); await loadArea({ lat: 51.3, lon: 12.3 }); assert.equal(outside.length, 2);
  await forgetEverything(); forgetManners(); broken = /\.map$/; const map = await loadArea(HOME); assert.equal(map.source, 'Private.coffee');
});
test('a website without these files works as before', async () => { filesAt('http://localhost:1/'); assert.equal((await loadArea(HOME)).source, 'Private.coffee'); assert.equal((await searchAddress('Koulutie 1')).own, undefined); });
test('tiles: a missing or foreign piece means "not ours"', () => {
  const index = { top: 8, tiles: { '146-72': '(01x(0110))' } }, at = (z, x, y) => { const lon = (v) => (v / 2 ** z) * 360 - 180, lat = (v) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / 2 ** z))) * 180) / Math.PI; return [lat(y + 0.6), lon(x + 0.4), lat(y + 0.4), lon(x + 0.6)]; };
  assert.deepEqual(tilesFor(index, at(9, 292, 144)), []); assert.deepEqual(tilesFor(index, at(9, 293, 144)), ['9-293-144']); assert.equal(tilesFor(index, at(9, 292, 145)), null);
  assert.deepEqual(tilesFor(index, at(10, 587, 290)), ['10-587-290']); assert.equal(tilesFor(index, at(9, 294, 144)), null); assert.equal(tilesFor(index, at(8, 146, 72)), null);
});
test('addresses, as people really type them', async () => {
  const one = async (q) => { const [r] = await searchAddress(q); return r && `${r.label} | ${r.detail}`; };
  assert.equal(await one('Hämeentie 3, Testilä'), 'Hämeentie 3 | Etelä, Testilä, Finland'); assert.equal(await one('hameentie 3'), 'Hämeentie 3 | Etelä, Testilä, Finland'); assert.equal(await one('Hemeentie 3 testila'), 'Hämeentie 3 | Etelä, Testilä, Finland');
  assert.equal(await one('Tavastvägen 3 Testby'), 'Tavastvägen 3 | Etelä, Testilä, Finland'); assert.equal(await one('Hämeentie 6 B 12, 00100 Testilä, Finland'), 'Hämeentie 6 B | Etelä, Testilä, Finland');
  assert.equal(await one('Rantakatu 12'), 'Rantakatu 10-14 | Testilä, Finland'); assert.equal(await one('Mäkitie 5a'), 'Mäkitie 5 A | Testilä, Finland'); assert.equal(await one('Testilä'), 'Testilä | Finland');
  assert.deepEqual(outside, []);
});
test('one name in two places: both are offered', async () => { const r = await searchAddress('Koulutie'); assert.equal(r.length, 2); assert.ok(r.own); assert.match(r.map((x) => x.detail).join(), /Pohjoiskylä/); assert.equal((await searchAddress('Koulutie Pohjoiskylä')).length, 1); });
test('an unknown house number still finds the street, and says so', async () => { const [r] = await searchAddress('Torikatu 99 Testilä'); assert.equal(r.label, 'Torikatu'); assert.equal(r.doorless, true); });
test('addresses elsewhere go to the outside search', async () => {
  for (const q of ['Hauptstraße 5 Berlin', 'Hämeentie 3 Berlin', 'Main Street 1', '12345']) { forgetManners(); await searchAddress(q); } assert.equal(outside.length, 4);
  const n = outside.length; await searchAddress('Hämeentie 3', { everywhere: true }); assert.equal(outside.length, n + 1);
});
test('the part of town for "use my location"', async () => { assert.match((await ownReverse(HOME)).label, /^(Etelä|Testilä)/); assert.equal(await ownReverse({ lat: 51, lon: 12 }), null); });
test('words and doors', () => {
  assert.equal(fold('Đakovačka Šetalište Åbo Straße Łódź'), 'dakovacka setaliste abo strasse lodz'); assert.equal(fits('gunduliceva', 'gundulica'), 1); assert.equal(fits('ilica', 'ilica'), 4); assert.equal(fits('berlin', 'hameentie'), 0);
  const flat = [1, 1, 1, '3a', 1, 1, '3b', 1, 1, 5, 1, 1]; assert.equal(findDoor(flat, { n: '3', long: '3b' }).n, '3b'); assert.equal(findDoor(flat, { n: '3' }).n, '3a'); assert.deepEqual(findDoor(flat, { n: '5' }), { n: '5', y: 4, x: 4, exact: true }); assert.equal(findDoor(flat, { n: '9' }), null);
});
test('stopping a search stops it', async () => { const c = new AbortController(); c.abort(); await assert.rejects(searchAddress('Koulutie', { signal: c.signal }), { name: 'AbortError' }); await assert.rejects(ownMap(boxOf(squareOf(HOME), 500), c.signal), { name: 'AbortError' }); });
test('the country somebody names is the first and, when it knows the answer, the only one looked at', async () => { await searchAddress('Hämeentie 3 Suomi'); assert.ok(asked.some((u) => u.startsWith('/fi/'))); assert.ok(!asked.some((u) => u.startsWith('/hr/'))); });
