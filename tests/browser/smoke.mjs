#!/usr/bin/env node
// npm run test:browser: opens the real app in the installed Chrome at phone size and uses it the way a parent would.
// Three forms are tried: the website, the single file opened from disk, and the claude.ai preview.
//   node tests/browser/smoke.mjs [website|file|preview] …      only these
// Pictures of failures go to tests/browser/out/.
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bundle } from '../../tools/bundle.mjs';
import { needed, openChrome } from '../../tools/lib/dev.mjs';
import { copySite } from '../../tools/lib/site.mjs';
import { serve } from '../../tools/serve.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url)), shots = join(root, 'tests/browser/out'), work = mkdtempSync(join(tmpdir(), 'lbw-smoke-'));
const wanted = process.argv.slice(2), DEMO = 'utrecht', demo = JSON.parse(readFileSync(join(root, `demo/${DEMO}.json`), 'utf8'));

// Where things are on the page. If the page changes, this is the only place to follow.
const ui = {
  number: '.map-tag strong', demo: `a[href="#${DEMO}"]`, far: '#rule-far', cross: (v) => `input[name="rule-cross"][value="${v}"]`, place: '.places .row-head', walk: '.places .row-more',
  try: '#crossing [data-key="try"]', painted: '#crossing.is-painted', canvas: '.rugmap-canvas', language: '#language', wrong: '.wait:not([hidden]) h2',
};

let page, failed = 0, name = '';
const must = (ok, text) => { if (!ok) throw new Error(text); };
async function step(text, run) {
  try { const extra = await run(); console.log(`  ✓ ${text}${extra ? `: ${extra}` : ''}`); return true; } catch (e) {
    failed++; console.log(`  ✗ ${text}\n      ${e.message.split('\n').slice(0, 3).join('\n      ')}`);
    mkdirSync(shots, { recursive: true }); await page.screenshot({ path: join(shots, `${name}-${failed}.png`) }).catch(() => {}); return false;
  }
}
// The size in football pitches, once it has stopped growing.
async function size() {
  let last = NaN, since = 0; const until = Date.now() + 40000;
  while (Date.now() < until) {
    const n = await page.evaluate((q) => { const e = document.querySelector(q); return e && !e.parentElement.hidden ? parseInt(e.textContent.replace(/\D/g, ''), 10) : NaN; }, ui.number);
    if (n !== last) { last = n; since = Date.now(); } else if (n > 0 && Date.now() - since > 1200) return n;
    await page.waitForTimeout(100);
  }
  throw new Error(`no size appeared within 40 seconds. The page says: ${(await page.innerText('body')).replace(/\s+/g, ' ').slice(0, 200)}`);
}
const picture = () => page.evaluate((q) => document.querySelector(q).toDataURL(), ui.canvas);
// Opens the tab or the fold something is kept in, then taps it.
const show = (el) => el.evaluate((n) => { const p = n.closest('[role=tabpanel]'); if (p?.hidden) document.getElementById(p.getAttribute('aria-labelledby')).click(); for (let d = n.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; });
const click = async (q) => { const el = page.locator(q).first(); await show(el); await el.scrollIntoViewIfNeeded(); await el.click(); };

// Everything that goes wrong or goes out, for as long as the page is open.
async function open(context, own) {
  const seen = { errors: [], outside: [], links: [] };
  context.on('request', (r) => { if (!/^(?:data|blob):/.test(r.url()) && !own(r.url())) seen.outside.push(r.url()); });
  await context.exposeFunction('lbwLink', (text) => { seen.links.push(text); });
  await context.addInitScript(() => {
    const tell = (x) => { try { window.lbwLink(typeof x === 'string' ? x : JSON.stringify(x)); } catch { /* not a text */ } };
    for (const k of ['pushState', 'replaceState']) { const f = history[k]; history[k] = function (...a) { tell(String(a[2])); return f.apply(this, a); }; }
    if (navigator.share) navigator.share = async (x) => tell(x);
  });
  page = await context.newPage(); page.on('pageerror', (e) => seen.errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') seen.errors.push(`${m.text()} ${m.location().url || ''}`); });
  return seen;
}

async function useIt(seen) {
  let first;
  await step('a sample place grows', async () => { await click(ui.demo); await page.waitForFunction((id) => location.hash === '#' + id, DEMO); first = await size(); return `${first} pitches`; });
  await step('a longer walk and stricter crossing change the size', async () => {
    const far = page.locator(ui.far); await show(far); await far.focus(); for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight'); const more = await size(); must(more > first, `300 m more gave ${more}, was ${first}`);
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft'); must((await size()) === first, 'going back does not give the first size again');
    await page.locator(ui.cross('none')).check({ force: true }); const less = await size(); must(less < first, `no crossing at all gave ${less}, was ${first}`);
    await page.locator(ui.cross('signals')).check({ force: true }); must((await size()) === first, 'going back to traffic lights does not give the first size again'); return `${less} < ${first} < ${more}`;
  });
  await step('a place shows its walk', async () => {
    const before = await picture(); await click(ui.place); await page.waitForSelector(ui.walk, { timeout: 5000 }); const words = (await page.innerText(ui.walk)).trim(); must(words.length > 5, 'the walk has no words');
    await page.waitForTimeout(1200); must((await picture()) !== before, 'the map did not change'); return words.split('\n')[0]; });
  await step('trying a crossing makes the world bigger', async () => {
    const before = await size(); await page.waitForSelector(ui.try, { timeout: 60000, state: 'attached' }); await click(ui.try); await page.waitForSelector(ui.painted, { timeout: 15000 }); const after = await size(); must(after > before, `${after} with the crossing, ${before} without`);
    await click(ui.try); must((await size()) === before, 'taking it away does not give the old size back'); return `${before} → ${after}`; });
  await step('a map to print and colour in', async () => {
    await click('#take-play'); await page.waitForSelector('.desk .sheet', { timeout: 20000 }); const [w, h, dark] = await page.evaluate(() => { const i = document.querySelector('.desk .sheet'), c = document.createElement('canvas'); c.width = 200; c.height = Math.round((200 * i.naturalHeight) / i.naturalWidth); const g = c.getContext('2d'); g.drawImage(i, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] < 160) n++; return [i.naturalWidth, i.naturalHeight, n / (d.length / 4)]; });
    must(Math.abs(Math.max(w, h) / Math.min(w, h) - 1.414) < 0.01, `${w} by ${h} is not an A4 shape`); must(dark > 0.02 && dark < 0.4, `${Math.round(dark * 100)}% of the sheet is dark`); await click('.desk > .round'); return `${w} by ${h}`; });
  await step('the child view: a figure walks to a place, and stops at a road it may not cross', async () => {
    await click('#kid-open'); await page.waitForSelector('.kid-place'); const says = (q) => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('.kid-says').textContent), q, { timeout: 25000 });
    must((await page.locator('main').isVisible()) === false, 'the page for grown-ups is still there'); const before = await picture(); await page.locator('.kid-place').first().click(); await says('steps'); must((await picture()) !== before, 'the figure did not move');
    const cut = page.locator('.kid-place[aria-label*="behind"]'); if (await cut.count()) { await cut.first().click(); await says('grown-up'); }
    await page.locator('#kid-leave').click(); must(await page.locator('main').isVisible(), 'no way back'); });
  await step('our deal: mark a walk, and get a sheet for the fridge', async () => {
    await click('#deal-open'); await page.waitForSelector('#deal-done'); await page.waitForTimeout(800); const before = await picture(), box = await page.locator(ui.canvas).boundingBox(), said = () => page.innerText('.deal-says'), ask = await said(); let hit = false;
    for (let i = 0; i < 40 && !hit; i++) { await page.touchscreen.tap(box.x + box.width * (0.3 + 0.1 * (i % 5)), box.y + 120 + 45 * Math.floor(i / 5)); await page.waitForTimeout(450); hit = await page.locator('#deal-undo').isEnabled(); }
    must(hit, `no street could be marked: ${ask}`); must((await picture()) !== before, 'the mark is not on the map'); await click('#deal-done'); await click('#deal-make'); await page.waitForSelector('#deal .sheet', { timeout: 20000 }); });
  await step('day and night look different', async () => {
    const colour = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor), day = await colour(), map = await picture();
    await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(700); must((await colour()) !== day, 'the page keeps its colour'); must((await picture()) !== map, 'the map keeps its colours');
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await page.waitForTimeout(300); must((await colour()) === day, 'data-theme="light" does not win from a dark phone');
    await page.evaluate(() => { delete document.documentElement.dataset.theme; }); await page.emulateMedia({ colorScheme: 'light' }); });
  const other = await page.evaluate((q) => [...document.querySelectorAll(q + ' button')].map((o) => o.value).find((v) => v !== document.documentElement.lang), ui.language);
  if (other) await step('another language', async () => { const words = await page.innerText('h1'); await click(ui.language + ' summary'); await click(`${ui.language} button[value="${other}"]`); await page.waitForFunction((l) => document.documentElement.lang === l, other); must((await page.innerText('h1')) !== words, 'the title stays the same'); await size(); return other; });
  else console.log('  - another language: not tested, there is only one');
  await step('no text is missing, nothing sticks out sideways', async () => {
    const raw = (await page.innerText('body')).match(/\b(?:app|map|places|share|data)\.[a-z]\w*(?:\.\w+)*\b/g); must(!raw, `text keys on the page: ${raw}`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); must(wide <= 1, `the page is ${wide} px too wide`); });
  await step('nothing went wrong, nothing was asked from outside, the home is in no link', async () => {
    must(!seen.outside.length, `asked outside: ${[...new Set(seen.outside)].join(' ')}`); must(!seen.errors.length, `errors: ${seen.errors.join(' | ')}`);
    const links = [page.url(), ...seen.links, ...(await page.evaluate(() => [...document.querySelectorAll('[href]')].map((a) => a.getAttribute('href'))))], home = [demo.home.lat, demo.home.lon].map((v) => v.toFixed(3)); must(!links.some((l) => home.some((v) => l.includes(v))), 'the home is in a link'); });
}

const forms = {
  async website(chrome) {
    const folder = join(work, 'site'); copySite(root, folder); let site = await serve({ root: folder, port: 0 }); const { port, url } = site;
    const context = await chrome.newContext({ ...PHONE }), seen = await open(context, (u) => u.startsWith(url));
    await step('opens', async () => { await page.goto(url); await size(); });
    await useIt(seen); const before = seen.errors.length;
    await step('works without internet after the first visit', async () => {
      await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 }); await page.waitForTimeout(1500);
      await site.close(); await page.goto('about:blank'); await page.goto(`${url}#${DEMO}`); const n = await size(); must(n > 0, 'no world'); return `${n} pitches with the server switched off`; });
    await step('a new version arrives, at once with reload', async () => {
      site = await serve({ root: folder, port }); appendFileSync(join(folder, 'src/ui/dom.js'), "\ndocument.documentElement.dataset.version = 'new';\n");
      await page.reload(); await size(); must((await page.evaluate(() => document.documentElement.dataset.version)) === 'new', 'reload still shows the old version');
      appendFileSync(join(folder, 'src/ui/dom.js'), "\ndocument.documentElement.dataset.version = 'newer';\n"); const version = () => page.evaluate(() => document.documentElement.dataset.version);
      const visit = async () => { await page.goto('about:blank'); await page.goto(url); await size(); await page.waitForTimeout(1500); return version(); };
      const a = await visit(), b = await visit(); must(a === 'new' && b === 'newer', `expected the kept version and then the newer one, got "${a}" and "${b}"`); return 'quietly at the next visit without it'; });
    await step('no script errors on the way', async () => { const real = seen.errors.slice(before).filter((e) => !/Failed to load resource|ERR_CONNECTION_REFUSED/.test(e)); must(!real.length, real.join(' | ')); });
    await context.close(); await site.close();
  },
  async file(chrome) {
    const context = await chrome.newContext({ ...PHONE }), at = pathToFileURL(join(work, 'dist/littlebigworld.html')).href, seen = await open(context, (u) => u.startsWith(at));
    await step('opens from disk', async () => { await page.goto(at); await size(); }); await useIt(seen);
    await step('inside another app that blocks forms and the internet, an address gets an answer', async () => {
      writeFileSync(join(work, 'dist/box.html'), '<!doctype html><iframe sandbox="allow-scripts" src="littlebigworld.html" style="width:380px;height:800px;border:0"></iframe>'); const other = await chrome.newContext({ viewport: { width: 400, height: 820 } }), boxed = await other.newPage(); await boxed.goto(pathToFileURL(join(work, 'dist/box.html')).href); await boxed.waitForTimeout(6000);
      const f = boxed.frameLocator('iframe'), note = f.locator('.ask-note').filter({ hasText: 'Open the page in your browser' }); await f.locator('#ask-text').fill('Testweg 1, Testdorf'); await f.locator('.sign-square').click(); await note.waitFor({ timeout: 30000 });
      await f.locator('#ask-text').fill('Testweg 2, Testdorf'); await f.locator('#ask-text').press('Enter'); await note.waitFor({ timeout: 30000 }); await other.close(); });
    await context.close();
  },
  async preview(chrome) {
    const site = await serve({ root: join(work, 'dist/preview'), port: 0 }), context = await chrome.newContext({ ...PHONE }), seen = await open(context, (u) => u.startsWith(site.url));
    await step('opens', async () => { const html = readFileSync(join(work, 'dist/preview/index.html'), 'utf8'); must(html.startsWith('<!DOCTYPE html>') && /<title>[^<]+<\/title>\s*<meta name="claude:search" content="[^"]{50,600}">/.test(html) && /<meta name="viewport"/.test(html), 'the page lacks what claude.ai asks for');
      await page.goto(site.url); await size(); must(await page.evaluate(() => window.LBW_PREVIEW === true), 'LBW_PREVIEW is not set'); });
    await useIt(seen); await context.close(); await site.close();
  },
};
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-GB' };

const run = Object.keys(forms).filter((f) => !wanted.length || wanted.includes(f));
if (run.some((f) => f !== 'website')) await bundle({ root, out: join(work, 'dist'), esbuild: needed('esbuild') });
// Outside hosts cannot even be looked up. (Not done with Playwright's own routing: that turns the browser cache off, and every visit then counts as a reload.)
const chrome = await openChrome({ args: ['--no-sandbox', '--disable-component-update', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] });
try { for (name of run) { console.log(`\n${name}`); await forms[name](chrome).catch((e) => { failed++; console.log(`  ✗ stopped: ${e.message.split('\n')[0]}`); }); } } finally { await chrome.close(); rmSync(work, { recursive: true, force: true }); }
console.log(failed ? `\n${failed} failed. Pictures are in tests/browser/out/.` : '\nAll fine.'); process.exit(failed ? 1 : 0);
