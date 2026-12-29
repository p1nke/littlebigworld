import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { searchAddress, reverse, forgetSearches } from '../../src/data/geocode.js';
import { forgetManners } from '../../src/data/ask.js';

const spot = (p, lon = 24.95, lat = 60.18) => ({ type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: [lon, lat] } });
let asked; beforeEach(() => { forgetManners(); forgetSearches(); asked = []; });
const serve = (...features) => { globalThis.fetch = async (u, o) => { asked.push(new URL(u)); assert.equal(o.referrerPolicy, 'strict-origin'); return new Response(JSON.stringify({ type: 'FeatureCollection', features })); }; };

test('labels and details', async () => {
  serve(spot({ type: 'house', street: 'Hämeentie', housenumber: '12', postcode: '00530', city: 'Helsinki', district: 'Kallio', country: 'Suomi', countrycode: 'FI' }), spot({ type: 'street', name: 'Straße des 18. Oktober', city: 'Leipzig', postcode: '04103', country: 'Deutschland', countrycode: 'DE' }), spot({ type: 'street', name: 'Straße des 18. Oktober', city: 'Leipzig', postcode: '04103', country: 'Deutschland', countrycode: 'DE' }),
    spot({ type: 'house', street: 'High Street', housenumber: '5', city: 'York', country: 'United Kingdom', countrycode: 'GB' }), spot({ type: 'city', name: 'Åbo', country: 'Finland', countrycode: 'FI' }), { properties: { name: 'nowhere' } });
  assert.deepEqual((await searchAddress('x')).map((r) => [r.label, r.detail]), [['Hämeentie 12', 'Kallio, 00530 Helsinki, Suomi'], ['Straße des 18. Oktober', '04103 Leipzig, Deutschland'], ['5 High Street', 'York, United Kingdom'], ['Åbo', 'Finland']]);
});
test('letters of every kind arrive as typed, whatever way they were typed', async () => {
  serve(); for (const q of ['Hämeentie 12, Helsinki', 'Götgatan Malmö', 'Königstraße 3', 'Łódź', 'Ελλάδα & Co']) { asked = []; await searchAddress(`  ${q.normalize('NFD')}\n`); assert.equal(asked[0].searchParams.get('q'), q); }
});
test('language only where the service knows it', async () => { serve(); await searchAddress('a', { lang: 'de-AT' }); await searchAddress('a', { lang: 'fi' }); assert.deepEqual(asked.map((u) => u.searchParams.get('lang')), ['de', null]); });
test('the same search asks once, nothing typed asks nobody', async () => { serve(); assert.deepEqual(await searchAddress('Turku'), []); await searchAddress('Turku '); assert.deepEqual(await searchAddress('  '), []); assert.equal(asked.length, 1); });
test('neither the search nor the reverse look-up gives the exact spot away', async () => {
  serve(spot({ type: 'house', street: 'Kaarlenkatu', district: 'Kallio', city: 'Helsinki' })); const at = { lat: 60.186512, lon: 24.947823 };
  await searchAddress('Turku', { near: at }); assert.deepEqual(await reverse(at), { label: 'Kallio, Helsinki' });
  for (const u of asked) { assert.ok(!/60\.1865|24\.947/.test(u.search), u.search); assert.ok(u.searchParams.get('lat')); }
});
test('busy, then left alone; cancelled; unreadable', async () => {
  globalThis.fetch = async () => { asked.push(1); return new Response('', { status: 429 }); }; await assert.rejects(searchAddress('Oulu'), { code: 'busy' }); await assert.rejects(searchAddress('Oulu'), { code: 'busy' }); assert.equal(asked.length, 1);
  await assert.rejects(searchAddress('Oulu', { signal: AbortSignal.abort() }), { name: 'AbortError' }); forgetManners(); globalThis.fetch = async () => new Response('<html>'); await assert.rejects(searchAddress('Oulu'), { code: 'busy' });
});
