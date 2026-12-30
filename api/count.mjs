// Counts how many people visit each day and from which country. It keeps nothing else (the owner's choice, 30 December 2026).
//   POST /api/count   one visit, sent by src/ui/count.js
//   GET  /visits      the numbers, as a small page
//
// Nobody is counted twice on one day. For that, the internet address and the name of the browser are turned into a code with a random key
// that is new every day. Codes and key are deleted at midnight (UTC). After that only lines like "30 December, FI: 12" are left.
// The numbers lie in a free Upstash Redis store that belongs to the owner's Vercel project. Without that store nothing is counted.
import { createHmac, randomBytes } from 'node:crypto';

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|curl|wget|python|monitor/i, MONTHS_KEPT = 13;
const store = () => { const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env; return url && token ? { url, token } : null; };
const day = (ms) => new Date(ms).toISOString().slice(0, 10);

async function ask({ url, token }, commands) {
  const r = await fetch(`${url}/pipeline`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(commands), signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`The store answered ${r.status}.`);
  return (await r.json()).map((x) => { if (x.error) throw new Error(x.error); return x.result; });
}

export async function POST(request) {
  const done = new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } }), s = store(), from = (name) => request.headers.get(name) || '';
  if (!s || from('sec-fetch-site') !== 'same-origin' || BOT.test(from('user-agent'))) return done;
  try {
    const today = day(Date.now()), midnight = Date.parse(today) / 1000 + 86400, month = `visits:${today.slice(0, 7)}`;
    const country = /^[A-Z]{2}$/.test(from('x-vercel-ip-country')) ? from('x-vercel-ip-country') : '??';
    const [, key] = await ask(s, [['SET', `key:${today}`, randomBytes(32).toString('hex'), 'NX', 'EXAT', midnight], ['GET', `key:${today}`]]);
    if (!key) return done;                                                                         // just at midnight
    const code = createHmac('sha256', key).update(`${from('x-real-ip')} ${from('user-agent')}`).digest('base64url').slice(0, 16);
    const [fresh] = await ask(s, [['SADD', `seen:${today}`, code], ['EXPIREAT', `seen:${today}`, midnight]]);
    if (fresh) await ask(s, [['HINCRBY', month, `${today} ${country}`, 1], ['EXPIRE', month, MONTHS_KEPT * 31 * 86400]]);
  } catch (e) { console.error('Not counted:', e.message); }                                        // a visit must never fail because of this
  return done;
}

// [[ '2026-12-30 FI', 12 ], ...] -> what the page shows about the last `days` days
export function summary(rows, now, days = 30) {
  const list = Array.from({ length: days }, (_, i) => day(now - i * 86400e3)), perDay = new Map(list.map((d) => [d, 0])), perCountry = new Map();
  for (const [name, n] of rows) { const [d, c] = name.split(' '); if (!perDay.has(d)) continue; perDay.set(d, perDay.get(d) + n); perCountry.set(c, (perCountry.get(c) || 0) + n); }
  return { total: [...perDay.values()].reduce((a, b) => a + b, 0), perDay: [...perDay], perCountry: [...perCountry].sort((a, b) => b[1] - a[1]) };
}

export async function GET() {
  const page = (body, status = 200) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Visits</title>
<style>body{font:17px/1.5 system-ui,sans-serif;max-width:34rem;margin:0 auto;padding:1rem;color:#1b2430}table{width:100%;border-collapse:collapse}td{padding:.2rem 0;border-bottom:1px solid #dde3e8}td:last-child{text-align:right;font-variant-numeric:tabular-nums}</style>${body}`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': status === 200 ? 'public, max-age=0, s-maxage=300' : 'no-store' } });
  const s = store(); if (!s) return page('<h1>Visits</h1><p>Nothing is counted yet: no store is connected to this project in Vercel.</p>', 503);
  try {
    const now = Date.now(), months = [...new Set([0, 29].map((d) => day(now - d * 86400e3).slice(0, 7)).concat(day(now - 15 * 86400e3).slice(0, 7)))];
    const rows = (await ask(s, months.map((m) => ['HGETALL', `visits:${m}`]))).flatMap((flat) => Array.from({ length: (flat || []).length / 2 }, (_, i) => [flat[2 * i], Number(flat[2 * i + 1])]));
    const { total, perDay, perCountry } = summary(rows, now), names = new Intl.DisplayNames('en', { type: 'region' });
    const table = (list) => `<table>${list.map(([a, n]) => `<tr><td>${a}<td>${n}`).join('')}</table>`;
    return page(`<h1>${total} visitors in 30 days</h1><p>Somebody who comes on three days counts three times.</p><h2>Countries</h2>${table(perCountry.map(([c, n]) => [c === '??' ? 'Unknown' : names.of(c), n]))}<h2>Days</h2>${table(perDay)}`);
  } catch (e) { console.error('No numbers:', e.message); return page('<h1>Visits</h1><p>The store with the numbers does not answer.</p>', 502); }
}
