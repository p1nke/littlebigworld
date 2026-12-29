// One polite request to somebody else's free service. Used for the map and for addresses.
//
// Manners, for each service: one request at a time, at least a second apart, never repeated by itself, and a service that
// says "too many requests" is left alone for a while. It only ever learns our web address, not the page or anything after it.
import { DataError, cancelled, stopIfCancelled, isOffline } from './errors.js';

const GAP = 1000, REST = { 429: 60, 403: 600, 406: 600, other: 20 }, LONGEST_REST = 3600;
const resting = new Map(), lines = new Map(), last = new Map();     // per service, so a slow address search never holds up the map

export const restsFor = (id) => Math.max(0, Math.ceil(((resting.get(id) || 0) - Date.now()) / 1000));
export const forgetManners = () => { resting.clear(); last.clear(); };      // for tests

const wait = (ms, signal) => new Promise((ok, no) => {
  if (ms <= 0) { ok(); return; }
  const stop = () => { clearTimeout(timer); no(cancelled()); }, timer = setTimeout(() => { signal?.removeEventListener('abort', stop); ok(); }, ms);
  signal?.addEventListener('abort', stop, { once: true });
});

// Everybody waits for the one before them. A cancelled request leaves the line at once.
async function inLine(id, signal, work) {
  const before = lines.get(id); let done; lines.set(id, new Promise((ok) => { done = ok; }));
  try { await before; stopIfCancelled(signal); await wait((last.get(id) || 0) + GAP - Date.now(), signal); last.set(id, Date.now()); return await work(); } finally { done(); }
}

// → the answer as text. service: { id, name }. Throws a DataError with `retryAfterS` when the service wants to be left alone.
export function askService(service, url, { method = 'GET', body, signal, timeoutMs, maxBytes = Infinity, onBytes } = {}) {
  return inLine(service.id, signal, async () => {
    if (isOffline()) throw new DataError('offline', 'no internet');
    if (restsFor(service.id)) throw new DataError('busy', `${service.name} asked for a pause`, { retryAfterS: restsFor(service.id) });
    const stop = new AbortController(), leave = () => stop.abort(); let late = false;
    const timer = setTimeout(() => { late = true; stop.abort(); }, timeoutMs); signal?.addEventListener('abort', leave, { once: true });
    try {
      const res = await fetch(url, { method, body, signal: stop.signal, credentials: 'omit', referrerPolicy: 'strict-origin', cache: 'no-store' });
      if (!res.ok) { res.body?.cancel().catch(() => {}); throw refused(service, res); }
      return await readText(res, maxBytes, onBytes);
    } catch (e) {
      stop.abort();
      if (signal?.aborted) throw cancelled();
      if (late) throw new DataError('timeout', `${service.name} took longer than ${timeoutMs / 1000} s`);
      if (e instanceof DataError) throw e;
      throw isOffline() ? new DataError('offline', 'no internet') : new DataError('blocked', `${service.name} could not be reached: ${e.message}`);
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', leave); }
  });
}

function refused(service, res) {
  const asked = Number(res.headers.get('retry-after')), pause = Math.min(LONGEST_REST, Math.max(asked > 0 ? asked : 0, REST[res.status] || REST.other));
  if (res.status === 400) return new DataError('blocked', `${service.name} did not understand the question (400)`);
  resting.set(service.id, Date.now() + pause * 1000);
  const no = res.status === 401 || res.status === 403 || res.status === 406 || res.status === 404;
  return new DataError(no ? 'blocked' : 'busy', `${service.name} answered ${res.status}`, { retryAfterS: pause });
}

async function readText(res, maxBytes, onBytes) {
  const tooBig = () => new DataError('too-big', `more than ${Math.round(maxBytes / 1e6)} MB`);
  if (!res.body?.getReader) { const s = await res.text(); if (s.length > maxBytes) throw tooBig(); return s; }
  const reader = res.body.getReader(), decode = new TextDecoder(), parts = []; let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    bytes += value.length; if (bytes > maxBytes) { reader.cancel().catch(() => {}); throw tooBig(); }
    parts.push(decode.decode(value, { stream: true })); onBytes?.(bytes);
  }
  return parts.join('') + decode.decode();
}
