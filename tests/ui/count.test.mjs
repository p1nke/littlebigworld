// Visits: only the published website counts, once per person and day, and nothing but day, country and number is kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { countVisit } from '../../src/ui/count.js';
import { POST, GET, summary } from '../../api/count.mjs';

const page = (packed, protocol = 'https:', more = {}) => { const sent = []; return { sent, location: { protocol }, document: { querySelector: () => (packed ? {} : null) }, fetch: async (...a) => { sent.push(a); }, ...more }; };
test('only the published website counts, with an empty message', () => {
  for (const w of [page(false), page(true, 'http:'), page(true, 'https:', { LBW_PREVIEW: true })]) { assert.equal(countVisit(w), false); assert.equal(w.sent.length, 0); }
  const w = page(true); assert.equal(countVisit(w), true); assert.deepEqual(w.sent, [['/api/count', { method: 'POST', keepalive: true }]]);
});

const visit = (ip, country, more = {}) => POST(new Request('https://x.app/api/count', { method: 'POST', headers: { 'sec-fetch-site': 'same-origin', 'user-agent': 'Phone 1', 'x-real-ip': ip, 'x-vercel-ip-country': country, 'x-vercel-ip-city': 'Sipoo', referer: 'https://forum.example/', ...more } }));
test('one person counts once a day, and only day, country and number stay', async (t) => {
  const kept = new Map(), said = [], until = new Map(), old = globalThis.fetch;
  process.env.KV_REST_API_URL = 'https://store.test'; process.env.KV_REST_API_TOKEN = 'x';
  t.after(() => { globalThis.fetch = old; delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN; });
  const does = {
    SET: ([k, v, , , at]) => { if (!kept.has(k)) { kept.set(k, v); until.set(k, at); } return 'OK'; }, GET: ([k]) => kept.get(k) ?? null,
    SADD: ([k, v]) => { const s = kept.get(k) || new Set(); kept.set(k, s); const n = s.has(v) ? 0 : 1; s.add(v); return n; }, EXPIREAT: ([k, at]) => { until.set(k, at); return 1; }, EXPIRE: () => 1,
    HINCRBY: ([k, f, n]) => { const m = kept.get(k) || new Map(); kept.set(k, m); m.set(f, (m.get(f) || 0) + n); return m.get(f); }, HGETALL: ([k]) => [...(kept.get(k) || [])].flat().map(String),
  };
  globalThis.fetch = async (_, { body }) => { said.push(body); return Response.json(JSON.parse(body).map(([c, ...a]) => ({ result: does[c](a) }))); };
  for (const v of [visit('1.2.3.4', 'FI'), visit('1.2.3.4', 'FI'), visit('5.6.7.8', 'HR'), visit('9.9.9.9', ''), visit('7.7.7.7', 'US', { 'user-agent': 'Googlebot' }), visit('8.8.8.8', 'US', { 'sec-fetch-site': 'cross-site' })]) assert.equal((await v).status, 204);
  const today = new Date().toISOString().slice(0, 10), counts = kept.get(`visits:${today.slice(0, 7)}`);
  assert.deepEqual([...counts].sort(), [[`${today} ??`, 1], [`${today} FI`, 1], [`${today} HR`, 1]]);
  assert.doesNotMatch(said.join(), /1\.2\.3\.4|Phone|Sipoo|forum/);
  for (const k of ['key', 'seen']) assert.equal(until.get(`${k}:${today}`), Date.parse(today) / 1000 + 86400, `${k} goes at midnight`);
  const html = await (await GET()).text(); assert.match(html, /3 visitors/); assert.match(html, /Croatia<td>1/); assert.match(html, /Unknown<td>1/);
});
test('without a store, or when it fails, the visitor notices nothing', async (t) => {
  assert.equal((await visit('1.1.1.1', 'FI')).status, 204); assert.equal((await GET()).status, 503);
  const old = globalThis.fetch, loud = console.error; process.env.KV_REST_API_URL = 'https://store.test'; process.env.KV_REST_API_TOKEN = 'x'; globalThis.fetch = async () => { throw new Error('away'); }; console.error = () => {};
  t.after(() => { globalThis.fetch = old; console.error = loud; delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN; });
  assert.equal((await visit('1.1.1.1', 'FI')).status, 204); assert.equal((await GET()).status, 502);
});
test('the page adds up the last 30 days and leaves out older ones', () => {
  const s = summary([['2027-01-02 FI', 2], ['2026-12-30 FI', 3], ['2026-12-30 HR', 9], ['2026-11-01 FI', 50]], Date.parse('2027-01-02T12:00Z'));
  assert.equal(s.total, 14); assert.deepEqual(s.perCountry, [['HR', 9], ['FI', 5]]); assert.equal(s.perDay.length, 30); assert.deepEqual(s.perDay[0], ['2027-01-02', 2]);
});
