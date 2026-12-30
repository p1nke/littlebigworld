// Visits are counted on the published website only, and nothing after # leaves the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { countVisit } from '../../src/ui/count.js';

const page = (packed, protocol = 'https:', more = {}) => { const added = []; return { added, location: { protocol }, document: { querySelector: () => (packed ? {} : null), createElement: () => ({}), head: { append: (s) => added.push(s) } }, ...more }; };
test('only the published website counts', () => {
  for (const w of [page(false), page(true, 'http:'), page(true, 'https:', { LBW_PREVIEW: true })]) { assert.equal(countVisit(w), false); assert.equal(w.added.length, 0); }
  const w = page(true); assert.equal(countVisit(w), true); assert.equal(w.added[0].src, '/_vercel/insights/script.js');
  const [name, clean] = w.vaq[0]; assert.equal(name, 'beforeSend'); assert.equal(clean({ type: 'pageview', url: 'https://x.app/?ref=forum#leipzig' }).url, 'https://x.app/?ref=forum');
});
