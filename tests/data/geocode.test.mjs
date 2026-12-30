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
  serve(spot({ type: 'house', street: 'Kaarlenkatu', district: 'Kallio', city: 'Helsinki' })); const at = { lat: 60.187123, lon: 24.949312 };
  await searchAddress('Turku', { near: at }); assert.deepEqual(await reverse(at), { label: 'Kallio, Helsinki' });
  for (const u of asked) { assert.ok(!/60\.187|24\.949/.test(u.search), u.search); assert.ok(u.searchParams.get('lat')); }
});
test('busy, then left alone; cancelled; unreadable', async () => {
  globalThis.fetch = async () => { asked.push(1); return new Response('', { status: 429 }); }; await assert.rejects(searchAddress('Oulu'), { code: 'busy' }); await assert.rejects(searchAddress('Oulu'), { code: 'busy' }); assert.equal(asked.length, 2, 'each service once, then both are left alone');
  await assert.rejects(searchAddress('Oulu', { signal: AbortSignal.abort() }), { name: 'AbortError' }); forgetManners(); globalThis.fetch = async () => new Response('<html>'); await assert.rejects(searchAddress('Oulu'), { code: 'busy' });
});

const linkoping = { lat: '58.4100', lon: '15.6210', place_rank: 30, addresstype: 'building', name: '', address: { house_number: '20', road: 'Storgatan', suburb: 'Innerstaden', city: 'Linköping', postcode: '582 23', country: 'Sverige', country_code: 'se' } };
const street = { lat: '58.41', lon: '15.62', addresstype: 'road', name: 'Storgatan', address: { road: 'Storgatan', city: 'Linköping', postcode: '582 23', country: 'Sverige', country_code: 'se' } };
const two = (answer, silent = true) => { globalThis.fetch = async (u) => { u = new URL(u); asked.push(u); if (/photon/.test(u.hostname) && silent) throw new TypeError('Failed to fetch'); return new Response(JSON.stringify(/photon/.test(u.hostname) ? { features: [] } : answer)); }; };
test('Photon is down: Nominatim answers in the same words, and Photon is left out for a while', async () => {
  two([linkoping]); const [r] = await searchAddress('Storgatan 20, Linköping', { lang: 'sv', near: { lat: 60.187123, lon: 24.949312 } });
  assert.deepEqual([r.label, r.detail, r.lat, r.lon], ['Storgatan 20', 'Innerstaden, 582 23 Linköping, Sverige', 58.41, 15.621]);
  assert.deepEqual(asked.map((u) => u.hostname), ['photon.komoot.io', 'nominatim.openstreetmap.org']); assert.equal(asked[1].searchParams.get('accept-language'), 'sv'); assert.doesNotMatch(asked[1].search, /60\.187|24\.949/);
  await searchAddress('Storgatan 20, Linköping', { lang: 'sv', near: { lat: 60.187123, lon: 24.949312 } }); assert.equal(asked.length, 2, 'the same question again asks nobody');
  await searchAddress('Uppsala'); assert.equal(asked.length, 3); assert.equal(asked[2].hostname, 'nominatim.openstreetmap.org');
});
test('Photon knows nothing: that is an answer, Nominatim is not bothered', async () => { two([linkoping], false); assert.deepEqual(await searchAddress('Qwertz'), []); assert.equal(asked.length, 1); });
test('only the street was found although a number was typed', async () => { two([street]); assert.equal((await searchAddress('Storgatan 999, Linköping'))[0].doorless, true); assert.equal((await searchAddress('Storgatan, Linköping'))[0].doorless, undefined); });
test('the part of town from Nominatim, asked with the square only', async () => { two({ ...linkoping }); assert.deepEqual(await reverse({ lat: 58.410123, lon: 15.621456, lang: 'sv' }), { label: 'Innerstaden, Linköping' }); assert.doesNotMatch(asked[1].search, /58\.41012|15\.62145/); });
