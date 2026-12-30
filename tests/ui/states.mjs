// Every awkward moment in a real browser, with the outside services played by this script. Not part of `npm test`.
//   npm run serve -- --port 8105 &   node tests/ui/states.mjs [address] [folder for pictures]      PLAYWRIGHT=path if it is installed elsewhere
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const [site = 'http://localhost:8105/', pictures] = process.argv.slice(2);
const osm = JSON.parse(readFileSync(new URL('../../demo/leipzig-south.json', import.meta.url))), HOME = [12.36377, 51.27937];
const photon = (n) => ({ features: Array.from({ length: n }, (_, i) => ({ geometry: { coordinates: HOME }, properties: { type: 'house', street: 'Musterweg', housenumber: String(i + 1), postcode: '04416', city: 'Testdorf', country: 'Germany', countrycode: 'DE' } })) });
const oneRoad = { elements: [...Array.from({ length: 13 }, (_, i) => ({ type: 'node', id: i + 1, lat: HOME[1], lon: HOME[0] + (i - 6) * 0.003 })), { type: 'way', id: 1, nodes: Array.from({ length: 13 }, (_, i) => i + 1), tags: { highway: 'residential', name: 'Feldweg' } }] };
const farStreet = { elements: oneRoad.elements.map((e) => (e.lat ? { ...e, lat: e.lat + 0.005 } : e)) };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-component-update', '--disable-background-networking'] });
let bad = 0; const only = process.env.ONLY;

async function scene(name, { map = osm, status = 200, places = 1, slow = 0, before, context = {}, find = true, photonDown = false }, check) {
  if (only && !name.includes(only)) return;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce', ...context }), page = await ctx.newPage(), errors = [], asked = [];
  page.on('pageerror', (e) => errors.push(e.stack.split('\n').slice(0, 4).join(' ')));
  await ctx.route((u) => u.hostname !== 'localhost', async (r) => {
    const u = r.request().url(); asked.push(u + ' ' + (r.request().postData() || ''));
    if (status === 'cut' || (photonDown && u.includes('photon'))) return r.abort('failed');
    if (u.includes('nominatim')) return r.fulfill({ json: [{ lat: String(HOME[1]), lon: String(HOME[0]), addresstype: 'building', name: '', address: { house_number: '1', road: 'Musterweg', city: 'Testdorf', country: 'Germany', country_code: 'de' } }], headers: { 'access-control-allow-origin': '*' } });
    if (u.includes('photon')) return r.fulfill({ json: u.includes('/reverse') ? { features: [{ geometry: { coordinates: HOME }, properties: { district: 'Mitte', city: 'Testdorf' } }] } : photon(places), headers: { 'access-control-allow-origin': '*' } });
    if (slow) await new Promise((ok) => setTimeout(ok, slow));
    await r.fulfill({ status, json: map, headers: { 'access-control-allow-origin': '*' } }).catch(() => {});
  });
  try {
    if (before) await before(page, ctx);
    await page.goto(site); await page.locator('.lock').waitFor({ timeout: 20000 });
    if (find) { await page.fill('#ask-text', 'Musterweg 1, Testdorf'); await page.keyboard.press('Enter'); }
    await check(page, { asked, ctx }); assert.deepEqual(errors, []); console.log('ok   ', name);
  } catch (e) { bad++; console.log('WRONG', name, '\n      ', e.message.split('\n').slice(0, 6).join('\n       '), errors); }
  if (pictures) await page.screenshot({ path: `${pictures}/state-${name.replace(/\W+/g, '-')}.png` });
  await ctx.close();
}
const tab = (page, id) => page.locator('#tab-' + id).click();
const says = (page, sel, words, timeout = 15000) => page.locator(sel).filter({ hasText: words }).first().waitFor({ timeout });

await scene('home found, kept, forgotten', {}, async (page, { asked, ctx }) => {
  await says(page, '.home', 'Musterweg 1'); await says(page, '.answer', "Your child's world"); await says(page, '#crossing', 'Rathausstraße');
  assert.ok(asked.length === 2, 'one search, one map: ' + asked.length); assert.doesNotMatch(asked[1], /51\.27937|12\.36377/);
  assert.doesNotMatch(page.url(), /51|Muster/);
  await page.reload(); await says(page, '.home', 'Musterweg 1'); await says(page, '.answer', "Your child's world"); assert.equal(asked.length, 2, 'the second visit asks nobody');
  await page.click('[data-key=change]'); await page.click('[data-key=forget]'); await says(page, '.home', 'Example'); await says(page, '[role=status]', 'Forgotten');
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /Muster/); await page.reload(); await says(page, '.home', 'Example');
});
await scene('several places', { places: 4 }, async (page) => { await says(page, '.ask-found', 'Which one'); await page.locator('.ask-found button').nth(1).click(); await says(page, '.home', 'Musterweg 2'); });
await scene('Photon is down, Nominatim answers', { photonDown: true }, async (page, { asked }) => { await says(page, '.home', 'Musterweg 1'); assert.equal(asked.filter((u) => u.includes('nominatim')).length, 1); });
await scene('nothing found', { places: 0 }, async (page) => says(page, '.ask-note', 'Nothing found'));
await scene('slow map, then stop', { slow: 30000 }, async (page) => { await says(page, '.wait', 'your streets'); await says(page, '.wait', 'up to 20 seconds'); await page.click('.wait button'); await says(page, '.home', 'Example'); await page.locator('.lock').waitFor(); });
await scene('service busy, then again', { status: 429 }, async (page) => { await says(page, '.wait', 'busy', 25000); await page.locator('.wait button', { hasText: 'example' }).click(); await says(page, '.answer', 'who lives here'); });
await scene('blocked', { status: 'cut' }, async (page) => says(page, '.ask-note', 'does not answer', 25000));
await scene('offline', { find: false }, async (page, { ctx }) => { await ctx.setOffline(true); await page.fill('#ask-text', 'Musterweg 1'); await page.keyboard.press('Enter'); await says(page, '.ask-note', 'offline'); });
await scene('no street near', { map: farStreet }, async (page) => { await says(page, '.wait', 'No street near'); await page.locator('.wait button', { hasText: 'example' }).click(); await page.locator('.lock').waitFor(); });
await scene('nothing on the map', { map: { elements: [] } }, async (page) => says(page, '.wait', /empty|No street/));
await scene('countryside, one road', { map: oneRoad }, async (page) => { await says(page, '.answer', 'football pitch'); await says(page, '.places', 'no kindergarten'); await says(page, '#crossing', 'Not here'); });
await scene('location refused', { find: false }, async (page) => { await page.click('.ask-more > .quiet'); await says(page, '.ask-note', 'did not share'); });
await scene('location given', { find: false, context: { permissions: ['geolocation'], geolocation: { longitude: HOME[0], latitude: HOME[1] } } }, async (page) => { await page.click('.ask-more > .quiet'); await says(page, '.home', 'Mitte, Testdorf'); await says(page, '.answer', "Your child's"); });
await scene('storage blocked', { before: (p) => p.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); }) }, async (page) => { await says(page, '.home', 'does not let the page remember'); await page.locator('.wait').waitFor({ state: 'hidden' }); });
await scene('preview', { find: false, before: (p) => p.addInitScript(() => { window.LBW_PREVIEW = true; }) }, async (page, { asked }) => {
  await says(page, '.ask', 'only these example places'); assert.equal(await page.locator('#ask-text').count(), 0); assert.equal(await page.locator('main a:not([href^="#"])').count(), 0, 'dead links');
  await page.locator('.examples a', { hasText: 'Utrecht' }).click(); await says(page, '.home', 'Utrecht'); await page.locator('.lock').waitFor(); assert.equal(asked.length, 0);
});
await scene('rules by keyboard', { find: false }, async (page) => {
  const size = async () => +(await page.locator('.num .unseen').innerText()); const was = await size();
  await tab(page, 'rules'); await page.focus('#rule-far'); for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft'); await says(page, '.rule-says', '400 m'); assert.ok((await size()) < was);
  await page.focus('input[name=rule-cross][value=signals]'); await page.keyboard.press('ArrowRight'); assert.ok(await page.isChecked('input[value=marked]'));
  await page.locator('.rules summary').click(); await page.locator('.choices-fast .choice').last().click(); await page.waitForTimeout(1500); assert.ok(await page.isChecked('input[name=rule-fast][value="60"]'));
});
await scene('a longer walk fetches more map', {}, async (page, { asked }) => { await says(page, '.home', 'Musterweg 1'); await page.locator('.lock').waitFor(); await tab(page, 'rules'); await page.focus('#rule-far'); await page.keyboard.press('End'); await says(page, '.rule-says', '1,500 m'); await page.locator('.lock').waitFor(); assert.equal(asked.length, 3); });
await scene('drawing', { find: false }, async (page) => {
  const button = page.locator('.take button', { hasText: 'colour in' }); await tab(page, 'share'); await button.waitFor();
  await button.click(); await page.locator('.desk img').waitFor(); assert.ok(await page.locator('.desk img').evaluate((i) => i.naturalWidth > 1600)); assert.ok(await page.locator('.desk .sign').evaluate((b) => { const r = b.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), 'Print is out of sight');
  // another home: a drawing of the old one must not stay
  await page.click('.examples summary'); await page.locator('.examples a', { hasText: 'Heidelberg' }).click(); await says(page, '.home', 'Heidelberg'); await page.locator('.lock').waitFor(); assert.equal(await page.locator('.desk img').count(), 0, 'the old drawing is still there');
});
await scene('lights that are there but not allowed', { find: false }, async (page) => { await page.click('.examples summary'); await page.locator('.examples a', { hasText: 'Heidelberg' }).click(); await says(page, '.home', 'Heidelberg'); await page.locator('.lock').waitFor(); await tab(page, 'rules'); await page.locator('.choices-cross .choice').first().click(); await tab(page, 'places'); await says(page, '#crossing', 'There are traffic lights on'); assert.equal(await page.locator('[data-key=exists]').count(), 0); });
await scene('tapping the map', { find: false }, async (page) => {
  const box = await page.locator('.rugmap-canvas').boundingBox(); let seen = '';
  for (let y = 60; y < box.height - 30 && !/km\/h|minute|no speed/.test(seen); y += 22) { await page.touchscreen.tap(195, box.y + y); await page.waitForTimeout(450); seen = await page.locator('.panel').innerText().catch(() => ''); }
  assert.match(seen, /km\/h|minute|no speed/); await page.keyboard.press('Escape'); assert.ok(await page.locator('.panel').isHidden());
});
await browser.close(); process.exitCode = bad ? 1 : 0; console.log(bad ? `${bad} wrong` : 'all fine');
