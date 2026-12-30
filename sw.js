// Lets the app open at once, and without internet after the first visit. Registered by src/offline.js.
//
// Nobody gets stuck on an old version, and nobody has to remember a version number or a list of files:
//   - The app opens from the last complete copy on the phone.
//   - Each time it opens, the worker quietly asks the server for every app file again. If anything is different it puts a
//     whole new copy together, which is used from the next opening on. Old and new files never mix.
//   - Pressing reload asks the server first, so a reload always shows the newest version when there is internet.
//   - If the page no longer exists on the server, the worker removes itself and everything it kept.
// Sample places (demo/*.json) are kept once somebody opened them.
// Answers from the map services never pass through here: src/data looks after those.

const SCOPE = new URL('./', self.location.href).href;
const APP = 'littlebigworld app ', PLACES = 'littlebigworld places', STATE = 'littlebigworld state';     // other projects can live on the same host, so the names say whose they are
const COMPLETE = SCOPE + '__complete', IN_USE = SCOPE + '__in-use';
const PACKED = 'name="lbw-packed"', NAMED = /\/a\/[\w-]+-[A-Z0-9]{8}\.\w+$/;       // marks of the packed site (tools/build.mjs)
const PATIENCE = 4000;                                     // ms a reload waits for the server before it shows the copy

const plain = (url) => url.replace(/[?#].*$/, '');
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// ------------------------------------------------------------------------------------------------------------ the copies

// The newest complete copy, or undefined. Names end in the time they were made.
async function newest() {
  for (const name of (await caches.keys()).filter((n) => n.startsWith(APP)).sort().reverse()) if (await (await caches.open(name)).match(COMPLETE)) return name;
  return undefined;
}

// The copy the open page was built from. Written down, because the browser may stop and restart this worker at any time.
let using;
const inUse = async () => (using ||= await (await (await caches.open(STATE)).match(IN_USE))?.text() || (await newest()));
async function use(name) {
  if (name === using) return;
  using = name; await (await caches.open(STATE)).put(IN_USE, new Response(name));
  for (const old of await caches.keys()) if (old.startsWith(APP) && old < name) await caches.delete(old);
}

// ------------------------------------------------------------------------------------------------- finding the app's files

// What a file points to. Comments may match too; a file that does not exist is simply left out.
const POINTERS = [
  [/\/$|\.html$/, [/<(?:script|link|img|source)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi]],
  [/\.css$/, [/url\(\s*["']?([^"')]+)["']?\s*\)/g, /@import\s+["']([^"']+)["']/g]],
  [/\.m?js$/, [/\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g, /\bnew URL\(\s*["']([^"']+)["']\s*,\s*import\.meta\.url/g]],
  [/\.webmanifest$/, [/"src"\s*:\s*"([^"]+)"/g]],
];
function pointersIn(url, text) {
  const patterns = POINTERS.find(([ending]) => ending.test(url))?.[1] || [], found = [];
  for (const p of patterns) for (const m of text.matchAll(p)) { try { found.push(plain(new URL(m[1], url).href)); } catch { /* not an address */ } }
  return found.filter((u) => u.startsWith(SCOPE) && !u.endsWith('.json') && u !== SCOPE + 'sw.js' && u !== SCOPE + 'index.html');
}

// Asks the server for the page and for everything it points to. → Map: address → { type, body }
// Fails as a whole when the internet does: half a copy is no copy.
async function collect(known) {
  const files = new Map(), seen = new Set();
  const get = async (url) => {
    if (seen.has(url)) return; seen.add(url);
    const res = await fetch(url, { cache: NAMED.test(url) ? 'default' : 'no-cache', credentials: 'same-origin' });       // the server answers "unchanged" to most of these
    if (res.status === 404 || res.status === 410) { if (url === SCOPE) throw new Gone(); return; }
    if (!res.ok || res.redirected) throw new Error(`${url} answered ${res.status}`);
    const type = res.headers.get('content-type') || '', body = await res.arrayBuffer();
    files.set(url, { type, body });
    await Promise.all(pointersIn(url, new TextDecoder().decode(body)).map(get));
  };
  await Promise.all([SCOPE, ...known].map(get));
  return files;
}
class Gone extends Error {}

const equal = (a, b) => { if (a.byteLength !== b.byteLength) return false; const x = new Uint8Array(a), y = new Uint8Array(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false; return true; };

// Looks for a newer version and puts it aside, complete. → true when there is one
let looking = null;
const refresh = () => (looking ||= look().finally(() => { looking = null; }));
async function look() {
  const name = await newest(), old = name && (await caches.open(name)), known = old ? (await old.keys()).map((r) => r.url).filter((u) => u !== COMPLETE && !NAMED.test(u)) : [];
  // The packed site names every file after its contents, so a page that has not changed means nothing has: one request, not one per file.
  if (old) { const res = await fetch(SCOPE, { cache: 'no-cache' }), had = await old.match(SCOPE); if (res.ok && !res.redirected && had) { const now = await res.arrayBuffer(); if (new TextDecoder().decode(now).includes(PACKED) && equal(now, await had.arrayBuffer())) return false; } }
  let files; try { files = await collect(known); } catch (e) { if (e instanceof Gone) await leave(); throw e; }
  let changed = !old || files.size !== (await old.keys()).length - 1;
  if (!changed) for (const [url, f] of files) { const had = await old.match(url); if (!had || !equal(await had.arrayBuffer(), f.body)) { changed = true; break; } }
  if (!changed) return false;
  const next = await caches.open(APP + String(Date.now()).padStart(15, '0'));
  for (const [url, f] of files) await next.put(url, new Response(f.body, { headers: { 'content-type': f.type } }));
  await next.put(COMPLETE, new Response('yes'));
  if (old) for (const page of await self.clients.matchAll()) page.postMessage({ lbw: 'update' });
  return true;
}

// The site is gone: tidy up and step aside.
async function leave() {
  for (const name of await caches.keys()) if ([APP, PLACES, STATE].some((n) => name.startsWith(n))) await caches.delete(name);
  await self.registration.unregister();
}

// ------------------------------------------------------------------------------------------------------- answering the page

// → { page, look }: what to show now, and the quiet look for a newer version
async function openPage(request) {
  const look = /^(?:no-cache|reload)$/.test(request.cache) ? refresh() : null;                     // the reload button
  if (look) await Promise.race([look, wait(PATIENCE)]).catch(() => {});
  const name = await newest(), page = name && (await (await caches.open(name)).match(SCOPE));
  if (page) await use(name);
  return { page: page || (await fetch(request)), look: look || refresh() };
}

async function appFile(event) {
  // Other pages in the same folder, such as the tools for developers, always get the real files.
  const asker = event.clientId && (await self.clients.get(event.clientId)), from = plain(asker?.url || '');
  if (from !== SCOPE && from !== SCOPE + 'index.html' && !from.startsWith(SCOPE + 'src/')) return fetch(event.request);
  const name = await inUse(), copy = name && (await caches.open(name)), url = plain(event.request.url), hit = copy && (await copy.match(url));
  if (hit) return hit;
  const res = await fetch(event.request);
  if (copy && res.status === 200 && res.type === 'basic') await copy.put(url, res.clone());        // something the page asked for that no file points to
  return res;
}

function samplePlace(event) {
  const url = plain(event.request.url), kept = caches.open(PLACES).then(async (places) => ({ places, hit: await places.match(url) }));
  const asked = kept.then(async ({ places, hit }) => {
    const res = await fetch(url, { cache: 'no-cache' }), tag = res.headers.get('etag');
    if (res.status === 200 && (!hit || !tag || tag !== hit.headers.get('etag'))) await places.put(url, res.clone());
    return res;
  });
  event.respondWith(kept.then(({ hit }) => hit || asked));
  event.waitUntil(asked.catch(() => {}));                                                          // a corrected map arrives for next time
}
const isPlace = (path) => /^demo\/[^/]+\.json$/.test(path);

self.addEventListener('install', (event) => { event.waitUntil(refresh().then(() => self.skipWaiting())); });
self.addEventListener('activate', (event) => { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', (event) => {
  const { request } = event, url = plain(request.url), path = url.slice(SCOPE.length);
  if (request.method !== 'GET' || !url.startsWith(SCOPE)) return;                                  // map services and everything else outside: not ours
  if (request.mode === 'navigate') {
    if (path !== '' && path !== 'index.html') return;                                              // another page in the same folder
    const opened = openPage(request);
    event.respondWith(opened.then((o) => o.page)); event.waitUntil(opened.then((o) => o.look).catch(() => {}));
    return;
  }
  if (/^(maps|works|_vercel)\//.test(path)) return;                                                        // src/data keeps the maps it needs itself
  if (isPlace(path)) samplePlace(event); else event.respondWith(appFile(event));
});
self.addEventListener('message', (event) => {
  const { lbw, loaded = [] } = event.data || {};
  if (lbw === 'look') event.waitUntil(refresh().catch(() => {}));
  // sample places that were opened before this worker was ready
  if (lbw === 'loaded') event.waitUntil((async () => { const places = await caches.open(PLACES); for (const url of loaded.map(plain)) if (url.startsWith(SCOPE) && isPlace(url.slice(SCOPE.length)) && !(await places.match(url))) await places.add(url); })().catch(() => {}));
});
