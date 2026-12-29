import test, { beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answer } from './mini-overpass.mjs';
import { fakeIndexedDB } from './fake-idb.mjs';
import { forgetManners } from '../../src/data/ask.js';
import { squareOf, boxOf } from '../../src/data/spot.js';
import { tidy } from '../../src/data/keep.js';
import { loadDemo } from '../../src/data/demo.js';

const node = (id, lat, lon, tags) => ({ type: 'node', id, lat, lon, ...(tags && { tags }) }), way = (id, nodes, tags) => ({ type: 'way', id, nodes, tags });
const HOME = { lat: 60.186512, lon: 24.947823 };
const TOWN = [node(1, 60.1865, 24.9478), node(2, 60.1875, 24.9478, { highway: 'crossing', crossing: 'traffic_signals', surface: 'asphalt' }), node(3, 60.1885, 24.9478, { barrier: 'gate' }), node(4, 60.1886, 24.949), node(5, 60.187, 24.95, { amenity: 'kindergarten', name: 'Päiväkoti Ähtäri', phone: '1' }), node(6, 60.187, 24.951, { shop: 'car' }), node(7, 60.5, 24.9478), node(8, 60.51, 24.95),
  way(10, [1, 2, 3], { highway: 'residential', name: 'Kaarlenkatu', surface: 'asphalt' }), way(11, [3, 4], { highway: 'service', access: 'private' }), way(12, [3, 4], { highway: 'proposed' }), way(13, [2, 7], { highway: 'primary', maxspeed: '50' }), way(14, [1, 4], {}), way(15, [7, 8], {}), way(16, [1, 2], { building: 'yes' }),
  { type: 'relation', id: 20, tags: { type: 'multipolygon', leisure: 'park' }, members: [{ type: 'way', ref: 14, role: 'outer' }, { type: 'way', ref: 15, role: 'outer' }] }];

// Every fake server is a function (query, call) → Response | Error. `asked` keeps what really went out.
let n = 0, asked, api;
beforeEach(async () => { forgetManners(); asked = []; delete globalThis.indexedDB; api = await import(`../../src/data/overpass.js`); await api.forgetEverything(); Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true }); });
const serve = (...answers) => { globalThis.fetch = async (url, o) => { asked.push({ url: String(url), body: String(o.body), o }); const a = answers[Math.min(asked.length, answers.length) - 1]; const r = await a(new URLSearchParams(String(o.body)).get('data'), o); if (r instanceof Error) throw r; return r; }; };
const json = (x, init) => new Response(JSON.stringify(x), init), ok = (q) => json(answer(q, TOWN)), status = (s, headers) => () => new Response('<html>busy</html>', { status: s, headers }), hang = (_, o) => new Promise((_ok, no) => o.signal.addEventListener('abort', () => no(new DOMException('x', 'AbortError'))));
const load = (more = {}) => api.loadArea({ ...HOME, lat: HOME.lat + n * 0.05, ...more }), fails = (p, code) => assert.rejects(p, (e) => { assert.equal(e.code, code, e.message); return true; });
const hosts = () => asked.map((a) => new URL(a.url).host);

test('a neighbourhood arrives, slimmed to what the app reads', async () => {
  serve(ok); const steps = [], map = await load({ onStatus: (s) => steps.push(s.step) }), ids = map.elements.map((e) => e.type[0] + e.id);
  assert.deepEqual(ids, ['n1', 'n2', 'n3', 'n4', 'n5', 'n7', 'w10', 'w13', 'w14', 'r20']);
  assert.deepEqual(map.elements.find((e) => e.id === 2).tags, { highway: 'crossing', crossing: 'traffic_signals' }); assert.deepEqual(map.elements.find((e) => e.id === 3).tags, { barrier: 'gate' });
  assert.equal(map.elements.find((e) => e.id === 5).tags.name, 'Päiväkoti Ähtäri'); assert.equal(map.mapDate, '2026-12-20'); assert.equal(map.source, 'Private.coffee'); assert.ok(Date.parse(map.fetchedAt) > 0);
  assert.deepEqual([...new Set(steps)], ['asking', 'receiving', 'sorting']); assert.equal(asked[0].o.method, 'POST'); assert.equal(asked[0].o.credentials, 'omit');
});
test('the question finds everything a sample place holds', async () => {
  const demo = JSON.parse(readFileSync(new URL('../../demo/leipzig-suedvorstadt.json', import.meta.url))), got = tidy(answer(api.buildQuery(boxOf(demo.centre, demo.radius)), demo.elements).elements);
  const lost = demo.elements.filter((e) => e.type !== 'node' && !got.some((g) => g.type === e.type && g.id === e.id)); assert.deepEqual(lost, []); assert.deepEqual(got.length, demo.elements.length);
});
test('the exact home is never in a request, and neighbours send the same words', async () => {
  serve(ok); const s = squareOf(HOME); await load({ fresh: true });
  const words = (asked[0].url + decodeURIComponent(asked[0].body)); assert.ok(!words.includes('60.1865') && !words.includes('24.947'), words);
  const box = words.match(/\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/).slice(1).map(Number), dist = [(box[0] + box[2]) / 2 - HOME.lat, (box[1] + box[3]) / 2 - HOME.lon]; assert.ok(Math.abs(dist[0]) + Math.abs(dist[1]) > 1e-5, 'the box is not centred on the home');
  const [a, b, c, d] = [[0.0013, 0.0026], [-0.0013, 0.0026], [0.0013, -0.0026], [-0.0013, -0.0026]].map(([y, x]) => ({ lat: s.lat + y, lon: s.lon + x }));
  for (const q of [a, b, c, d]) await api.loadArea({ ...q, fresh: true }); assert.equal(new Set(asked.map((x) => x.body)).size, 1); mock.timers.reset();
});
test('the box always covers the whole walk, also far north, south and west', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5000; i++) {
    const p = { lat: rnd() * 160 - 80, lon: rnd() * 358 - 179 }, s = squareOf(p), [S, W, N, E] = boxOf(s, 1100), kx = 111320 * Math.cos((p.lat * Math.PI) / 180);
    for (const m of [(p.lat - S) * 110574, (N - p.lat) * 110574, (p.lon - W) * kx, (E - p.lon) * kx]) assert.ok(m >= 1099 && m < 1420, `${m} at ${p.lat}`);
  }
});
test('busy, then the second service', async () => { serve(status(429), ok); const map = await load(); assert.equal(map.source, 'dresel.systems'); assert.deepEqual(hosts(), ['overpass.private.coffee', 'ovp.dresel.systems']); });
test('both busy: two requests, then none at all until the pause is over', async () => {
  serve(status(429, { 'retry-after': '90' }), status(504)); await fails(load(), 'busy'); assert.equal(asked.length, 2);
  await assert.rejects(load(), (e) => e.code === 'busy' && e.retryAfterS > 0 && e.retryAfterS <= 20); assert.equal(asked.length, 2);
});
test('outside Europe only the world-wide service is asked', async () => { serve(status(503)); await fails(api.loadArea({ lat: 40.7, lon: -74 }), 'busy'); assert.equal(asked.length, 1); });
test('trouble reported inside a normal answer', async () => {
  serve(() => json({ elements: [], remark: 'runtime error: Query timed out in "query" at line 1 after 21 seconds.' })); await fails(load(), 'timeout'); assert.equal(asked.length, 2);
  asked = []; serve(() => json({ elements: TOWN, remark: 'runtime error: Query run out of memory in "recurse" using about 128 MB of RAM.' })); await fails(load(), 'too-big'); assert.equal(asked.length, 1);
});
test('no answer in time', async () => {
  serve(hang); const real = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => real(f, ms > 5000 ? 20 : ms, ...a);
  try { await fails(load(), 'timeout'); assert.equal(asked.length, 2); } finally { globalThis.setTimeout = real; }
});
test('offline: nothing is even tried', async () => { serve(ok); globalThis.navigator.onLine = false; await fails(load(), 'offline'); assert.equal(asked.length, 0); });
test('services out of reach', async () => { serve(() => new TypeError('Failed to fetch')); await fails(load(), 'blocked'); assert.equal(asked.length, 2); });
test('refused by the service', async () => { serve(status(403)); await fails(load(), 'blocked'); });
test('empty countryside is believed from the world-wide service only', async () => {
  serve(() => json({ elements: [] })); await fails(load(), 'empty'); assert.equal(asked.length, 1);
  asked = []; serve(status(500), () => json({ elements: [] })); await fails(load(), 'busy'); assert.equal(asked.length, 2);
});
test('too big: a huge circle is not asked for, a huge answer is cut off', async () => {
  serve(ok); await fails(load({ radiusM: 9000 }), 'too-big'); assert.equal(asked.length, 0);
  let sent = 0; serve(() => new Response(new ReadableStream({ pull(c) { sent++; c.enqueue(new Uint8Array(4e6)); } }))); await fails(load(), 'too-big'); assert.ok(sent < 12); assert.equal(asked.length, 1);
});
test('broken JSON, then the second service; broken twice is "busy"', async () => {
  serve(() => new Response('{"elements":[{"type":"no'), ok); assert.equal((await load()).source, 'dresel.systems');
  serve(() => new Response('<html>login</html>')); await fails(load({ fresh: true }), 'busy');
});
test('cancelled before, while waiting and while asking', async () => {
  serve(hang); await assert.rejects(load({ signal: AbortSignal.abort() }), { name: 'AbortError' }); assert.equal(asked.length, 0);
  const stop = new AbortController(), p = load({ signal: stop.signal }); setTimeout(() => stop.abort(), 30); await assert.rejects(p, { name: 'AbortError', code: 'cancelled' }); assert.equal(asked.length, 1);
  const stop2 = new AbortController(), q = load({ signal: stop2.signal }); setTimeout(() => stop2.abort(), 30); await assert.rejects(q, { name: 'AbortError' }); assert.equal(asked.length, 1, 'left the line before it was its turn');
});
test('one at a time, a second apart', async () => {
  let open = 0, most = 0; const times = []; serve(async (q) => { times.push(Date.now()); most = Math.max(most, ++open); await new Promise((r) => setTimeout(r, 50)); open--; return ok(q); });
  await Promise.all([load({ fresh: true }), load({ fresh: true }), load({ fresh: true })]); assert.equal(most, 1); assert.ok(times[1] - times[0] >= 990 && times[2] - times[1] >= 990, times.join());
});

test('cache: asks once, a smaller walk fits, a longer one or "fresh" asks again, forgetting forgets', async () => {
  const idb = (globalThis.indexedDB = fakeIndexedDB()), { default: _, ...c } = await import(`../../src/data/cache.js?a`); void c;
  serve(ok); const first = await load(), again = await load({ radiusM: 900 }); assert.equal(asked.length, 1); assert.equal(first.cached, false); assert.equal(again.cached, true); assert.deepEqual(again.elements, first.elements);
  await load({ radiusM: 1300 }); await load({ fresh: true }); assert.equal(asked.length, 3); await api.forgetEverything(); await load(); assert.equal(asked.length, 4); void idb;
});
test('cache on the device: kept between visits, 30 days, at most 8, never the exact home', async () => {
  const idb = (globalThis.indexedDB = fakeIndexedDB()), one = await import('../../src/data/cache.js?one'), two = await import('../../src/data/cache.js?two');
  assert.equal(await one.putMap('1:2', 1100, 'map'), true); assert.equal((await two.getMap('1:2', 1100)).text, 'map', 'another visit finds it');
  idb.rows.get('1:2').savedAt -= 31 * 864e5; const three = await import('../../src/data/cache.js?three'); assert.equal(await three.getMap('1:2', 1100), null);
  for (let i = 0; i < 12; i++) await three.putMap('k' + i, 1100, 'x'); assert.equal(idb.rows.size, 8); assert.ok(!idb.rows.has('1:2'));
  assert.equal(await three.forgetMaps(), true); assert.equal(idb.rows.size, 0); assert.equal(await three.getMap('k11', 1100), null);
});
test('cache missing, blocked or full: works until the page is closed, and says nothing', async () => {
  const kinds = { missing: undefined, blocked: { open() { throw new Error('denied'); } }, full: fakeIndexedDB({ full: true }) };
  for (const [name, idb] of Object.entries(kinds)) { if (idb) globalThis.indexedDB = idb; else delete globalThis.indexedDB; const c = await import('../../src/data/cache.js?' + name); assert.equal(await c.putMap('a', 1100, 'map'), false, name); assert.equal((await c.getMap('a', 1100)).text, 'map', name); }
});
test('sample places', async () => {
  const { listDemos } = await import('../../src/data/demo.js'), { explore } = await import('../../src/engine/index.js'); let total = 0;
  globalThis.fetch = async (u) => { const b = readFileSync(u); total += b.length; assert.ok(b.length < 2.5e6, u); return new Response(b); };
  const share = {};
  for (const d of listDemos()) { const map = await loadDemo(d.id), w = explore(map, map.home, {}); assert.ok(d.note.length > 20 && d.name === map.name && d.mapDate === map.mapDate, d.id); assert.ok(w.ok && !w.door.onFastRoad && w.door.metres < 15, d.id); share[d.id] = w.share;
    if (d.id === 'helsinki-kallio') assert.match(d.note, /streets only/); else assert.ok(w.places.some((p) => p.status === 'cut-off'), d.id); assert.ok(!(w.crossings[0] && w.crossings[0].gain > 10 && w.crossings[0].metres < 25), d.id + ' starts at the crossing'); }
  assert.ok(total < 9e6); assert.ok(share.utrecht > 0.8 && share['leipzig-loessnig'] < 0.3, JSON.stringify(share));
  globalThis.fetch = async () => { throw new TypeError('no'); }; await fails(loadDemo('utrecht'), 'blocked'); await assert.rejects(loadDemo('../x'), RangeError);
});
