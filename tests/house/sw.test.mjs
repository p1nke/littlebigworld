// Runs the real sw.js against a made-up server and a made-up browser cache: first visit, no internet, new versions,
// broken connections. The browser test repeats the main points in a real Chrome.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const CODE = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8'), BASE = 'https://someone.example/my-little-world/';
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', webmanifest: 'application/manifest+json', json: 'application/json', woff2: 'font/woff2', svg: 'image/svg+xml' };
const SITE = {
  '': '<link rel="manifest" href="manifest.webmanifest"><link rel=stylesheet href="styles/app.css"><script type="module" src="src/app.js"></script><a href="docs/more.html">more</a><!-- <img src="gone.png"> -->',
  'manifest.webmanifest': '{ "icons": [{ "src": "assets/icon.svg" }] }', 'assets/icon.svg': '<svg/>',
  'styles/app.css': '@import "tokens.css"; @font-face { src: url("../assets/a.woff2") }', 'styles/tokens.css': ':root{}', 'assets/a.woff2': 'font',
  'src/app.js': "import { a } from './a.js';\nimport './side.js'; // import './nowhere.js'\nconst later = () => import('./later.js'); export { a } from './b.js';", 'src/a.js': 'a1', 'src/b.js': 'b1', 'src/side.js': 's1', 'src/later.js': 'l1', 'src/extra.js': 'x1',
  'demo/utrecht.json': '{"v":1}', 'docs/more.html': 'more', 'tools/lab.html': 'lab',
};

// A server whose files can change and whose line can break.
function makeServer(files = { ...SITE }) {
  const server = { files, online: true, asked: [], breakAt: null, delay: 0 };
  server.fetch = async (what) => {
    const url = typeof what === 'string' ? what : what.url, path = url.slice(BASE.length); server.asked.push(path);
    if (server.delay) await new Promise((ok) => setTimeout(ok, server.delay));
    if (!server.online || path === server.breakAt) throw new TypeError('Failed to fetch');
    const text = server.files[path === 'index.html' ? '' : path];
    if (text === undefined) return answer('not found', { status: 404 });
    return answer(text, { headers: { 'content-type': TYPES[path.split('.').pop()] || TYPES.html, etag: `"${createHash('sha1').update(text).digest('hex')}"` } });
  };
  return server;
}
// what fetch gives for files of our own host
const answer = (body, init) => { const make = () => { const r = new Response(body, init); Object.defineProperty(r, 'type', { value: 'basic' }); r.clone = make; return r; }; return make(); };

// A browser with its cache. `restart()` forgets everything the worker had in mind, as browsers do.
function makeBrowser(server, { patience = 4000 } = {}) {
  const stores = new Map(), browser = { messages: [], unregistered: false, pageUrl: BASE, stores };
  const cacheOf = (name) => {
    if (!stores.has(name)) stores.set(name, new Map()); const m = stores.get(name), key = (r) => (typeof r === 'string' ? r : r.url);
    return {
      match: async (r) => { const v = m.get(key(r)); return v && new Response(v.body, { headers: v.headers }); }, keys: async () => [...m.keys()].map((url) => ({ url })),
      put: async (r, res) => { m.set(key(r), { headers: [...res.headers], body: await res.arrayBuffer() }); }, add: async (url) => { const res = await server.fetch(url); if (!res.ok) throw new TypeError('bad'); m.set(url, { headers: [...res.headers], body: await res.arrayBuffer() }); },
    };
  };
  const caches = { open: async (n) => cacheOf(n), keys: async () => [...stores.keys()], delete: async (n) => stores.delete(n) };
  let on; let clock = 1e12;
  browser.restart = () => {
    on = {};
    const self = {
      location: { href: BASE + 'sw.js' }, addEventListener: (name, f) => { on[name] = f; }, skipWaiting: async () => {}, registration: { unregister: async () => { browser.unregistered = true; } },
      clients: { claim: async () => {}, matchAll: async () => [{ postMessage: (m) => browser.messages.push(m) }], get: async (id) => (id ? { url: browser.pageUrl } : undefined) },
    };
    class Clock extends Date { static now() { return (clock += 1000); } }
    vm.runInNewContext(CODE, { self, caches, fetch: server.fetch, Response, URL, TextDecoder, Uint8Array, ArrayBuffer, Map, Set, Error, Promise, Date: Clock, setTimeout: (f, ms) => setTimeout(f, ms === 4000 ? patience : ms).unref(), console });
  };
  // sends an event to the worker; → what it answered (undefined = left to the browser), after all background work is done
  const send = async (name, event = {}, { background = true } = {}) => {
    const waits = []; let answered;
    on[name]({ waitUntil: (p) => waits.push(p), respondWith: (p) => { answered = p; }, ...event });
    const res = answered && (await answered); if (background) await Promise.all(waits); else browser.background = Promise.all(waits);
    return res;
  };
  browser.install = async () => { await send('install'); await send('activate'); };
  browser.get = async (path, { mode = 'cors', cache = 'default', method = 'GET', ...how } = {}) => { const res = await send('fetch', { request: { url: path.includes('://') ? path : BASE + path, mode, cache, method }, clientId: mode === 'navigate' ? '' : 'page' }, how); return res && res.text(); };
  browser.open = (how) => browser.get('', { mode: 'navigate', ...how });
  browser.reload = (how) => browser.get('', { mode: 'navigate', cache: 'no-cache', ...how });
  browser.tell = (data) => send('message', { data });
  browser.copies = () => [...stores.keys()].filter((n) => n.startsWith('my-little-world app'));
  browser.restart(); return browser;
}
async function visited(server = makeServer(), options) { const browser = makeBrowser(server, options); await browser.install(); return { server, browser }; }

test('the first visit keeps every file the app needs, found by following its own links', async () => {
  const { browser } = await visited(), kept = [...browser.stores.get(browser.copies()[0]).keys()].map((u) => u.slice(BASE.length)).sort();
  assert.deepEqual(kept, ['', '__complete', 'assets/a.woff2', 'assets/icon.svg', 'manifest.webmanifest', 'src/a.js', 'src/app.js', 'src/b.js', 'src/later.js', 'src/side.js', 'styles/app.css', 'styles/tokens.css']);
});

test('without internet the app opens, also as index.html', async () => {
  const { server, browser } = await visited(); server.online = false;
  assert.equal(await browser.open(), SITE['']); assert.equal(await browser.get('index.html', { mode: 'navigate' }), SITE['']);
  assert.equal(await browser.get('src/a.js'), 'a1'); assert.equal(await browser.get('src/later.js?x=1'), 'l1');
  await assert.rejects(browser.get('src/never-asked-for.js'), /Failed to fetch/);
});

test('a new version is fetched quietly and used from the next opening, all of it at once', async () => {
  const { server, browser } = await visited();
  Object.assign(server.files, { 'src/a.js': 'a2', 'src/b.js': 'b2' });
  assert.equal(await browser.open(), SITE['']);
  assert.deepEqual([await browser.get('src/a.js'), await browser.get('src/b.js')], ['a1', 'b1'], 'this opening stays on the old version, not on a mix');
  assert.deepEqual(browser.messages.map((m) => m.mlw), ['update'], 'the page is told once');
  await browser.open();
  assert.deepEqual([await browser.get('src/a.js'), await browser.get('src/b.js')], ['a2', 'b2']);
  assert.equal(browser.copies().length, 1, 'the old copy is thrown away');
  await browser.open(); assert.equal(browser.messages.length, 1, 'nothing new, nothing said');
});

test('files that are new or gone in the new version', async () => {
  const { server, browser } = await visited();
  server.files['src/app.js'] = "import './fresh.js'"; server.files['src/fresh.js'] = 'f1'; delete server.files['src/b.js'];
  await browser.open(); await browser.open(); server.online = false;
  assert.equal(await browser.get('src/fresh.js'), 'f1'); await assert.rejects(browser.get('src/b.js'));
});

test('reload shows the newest version at once', async () => {
  const { server, browser } = await visited(); server.files['src/a.js'] = 'a2';
  await browser.reload(); assert.equal(await browser.get('src/a.js'), 'a2');
});
test('reload on a very slow line shows the copy instead of waiting', async () => {
  const { server, browser } = await visited(makeServer(), { patience: 30 }); server.files['src/a.js'] = 'a2'; server.delay = 80;
  const began = Date.now(); await browser.reload({ background: false }); assert.ok(Date.now() - began < 75, 'did not wait for the server');
  assert.equal(await browser.get('src/a.js'), 'a1'); await browser.background; server.delay = 0;
  await browser.open(); assert.equal(await browser.get('src/a.js'), 'a2', 'and the new version is there next time');
});
test('reload without internet still works', async () => { const { server, browser } = await visited(); server.online = false; assert.equal(await browser.reload(), SITE['']); });

test('a line that breaks halfway never leaves half a version', async () => {
  const { server, browser } = await visited(); Object.assign(server.files, { 'src/a.js': 'a2', 'src/b.js': 'b2' }); server.breakAt = 'src/b.js';
  await browser.open(); await browser.open(); assert.deepEqual([await browser.get('src/a.js'), await browser.get('src/b.js')], ['a1', 'b1']); assert.equal(browser.copies().length, 1);
  server.breakAt = null; await browser.open(); await browser.open(); assert.deepEqual([await browser.get('src/a.js'), await browser.get('src/b.js')], ['a2', 'b2'], 'and it recovers by itself');
});
test('a first visit that breaks halfway does not count as installed', async () => { const server = makeServer(); server.breakAt = 'src/later.js'; await assert.rejects(makeBrowser(server).install()); });

test('a broken new version is replaced as soon as a good one is there', async () => {
  const { server, browser } = await visited(); server.files[''] = 'broken page'; await browser.open(); assert.equal(await browser.open(), 'broken page');
  server.files[''] = SITE['']; await browser.open(); assert.equal(await browser.open(), SITE['']);
});

test('the browser may restart the worker while a page is open: the page keeps its own version', async () => {
  const { server, browser } = await visited(); await browser.open(); server.files['src/later.js'] = 'l2';
  await browser.open(); browser.restart();                              // a newer copy lies ready, but this page was built from the old one
  assert.equal(browser.copies().length, 2); assert.equal(await browser.get('src/later.js'), 'l1');
  await browser.open(); assert.equal(await browser.get('src/later.js'), 'l2');
});

test('when the site is taken down, the worker leaves and tidies up', async () => {
  const { server, browser } = await visited(); browser.stores.set('another project', new Map()); await browser.get('demo/utrecht.json'); server.files = {};
  assert.equal(await browser.open(), SITE[''], 'one last time from the copy'); assert.ok(browser.unregistered);
  assert.deepEqual([...browser.stores.keys()], ['another project'], 'nothing of ours stays, other projects on the same host are left alone');
});

test('sample places: kept once opened, corrected later', async () => {
  const { server, browser } = await visited(); server.online = false; await assert.rejects(browser.get('demo/utrecht.json')); server.online = true;
  assert.equal(await browser.get('demo/utrecht.json'), '{"v":1}'); server.online = false; assert.equal(await browser.get('demo/utrecht.json'), '{"v":1}');
  server.online = true; server.files['demo/utrecht.json'] = '{"v":2}'; assert.equal(await browser.get('demo/utrecht.json'), '{"v":1}'); assert.equal(await browser.get('demo/utrecht.json'), '{"v":2}');
});
test('a sample place opened before the worker was ready is kept too', async () => {
  const { server, browser } = await visited(); await browser.tell({ mlw: 'loaded', loaded: [BASE + 'demo/utrecht.json', BASE + 'src/a.js', 'https://overpass-api.de/api/interpreter'] });
  assert.ok(!server.asked.some((p) => p.includes('interpreter') || p.startsWith('pass-api')), 'nothing outside is asked for'); server.online = false; assert.equal(await browser.get('demo/utrecht.json'), '{"v":1}');
});

test('what the worker leaves alone', async () => {
  const { server, browser } = await visited(); server.files['src/a.js'] = 'a2';
  for (const [url, how] of [['https://overpass-api.de/api/interpreter?data=x'], ['https://someone.example/other-project/a.js'], ['src/a.js', { method: 'POST' }], ['docs/more.html', { mode: 'navigate' }], ['tools/lab.html', { mode: 'navigate' }]]) assert.equal(await browser.get(url, how), undefined, url);
  browser.pageUrl = BASE + 'tools/lab.html'; assert.equal(await browser.get('src/a.js'), 'a2', 'pages for developers get the real files, not the copy');
});

test('a file no other file points to is kept once the page has asked for it, and stays fresh', async () => {
  const { server, browser } = await visited(); await browser.open(); assert.equal(await browser.get('src/extra.js'), 'x1');
  server.files['src/extra.js'] = 'x2'; await browser.open(); await browser.open(); server.online = false; assert.equal(await browser.get('src/extra.js'), 'x2');
});
