// The other languages: nothing missing, nothing broken, nothing promised. Whether they sound right only people can tell.
import test from 'node:test';
import assert from 'node:assert/strict';
import { en, flat, langs, loadLang, setLang, t } from '../src/i18n/index.js';
import { promiseIn } from '../tools/check.mjs';

const forms = (v) => (typeof v === 'object' ? Object.values(v) : [v]), marks = (s) => (s.match(/\{\w+\}|<\/?\w+\/?>/g) || []).sort().join(' ');
const table = async (l) => Object.assign({}, ...Object.entries((await import(`../src/i18n/${l}.js`)).default).map(([p, w]) => flat(p, w)));
for (const l of langs.filter((x) => x !== 'en')) test(`${l}: complete, with the same spots to fill in, and every form of a number`, async () => {
  const words = await table(l), need = new Intl.PluralRules(l).resolvedOptions().pluralCategories.filter((c) => c !== 'many');      // "many" is only for millions in French and Spanish
  assert.deepEqual(Object.keys(words).sort(), Object.keys(en).sort());
  for (const [k, v] of Object.entries(words)) {
    assert.equal(typeof v, typeof en[k], k); if (typeof v === 'object') for (const c of need) assert.ok(v[c], `${k}: ${c}`);
    const want = marks(forms(en[k]).at(-1)); for (const s of forms(v)) { assert.ok(s.trim(), k); if (!['app.ask.which', 'app.ask.found', 'app.check.speeds'].includes(k)) assert.equal(marks(s), want, k); assert.equal(promiseIn(s), null, `${k}: ${s}`); assert.doesNotMatch(s, /—/, k); }
  }
  // the privacy text and the notes quote buttons: the words have to be the same
  assert.ok(words['app.privacy.device'].includes(words['app.home.forget'])); assert.ok(words['app.privacy.here'].includes(words['app.ask.here']));
  const alike = Object.keys(en).filter((k) => typeof en[k] === 'string' && en[k].length > 18 && en[k] === words[k]); assert.deepEqual(alike, []);
});
test('English quotes its own buttons right too', () => { assert.ok(en['app.privacy.device'].includes(en['app.home.forget'])); assert.ok(en['app.privacy.here'].includes(en['app.ask.here'])); });
test('Croatian counts 1, 2, 5, 21 and 22 as people do', async () => {
  assert.equal(await loadLang('hr'), 'hr'); setLang('hr'); const say = (n) => t('app.answer.said', { n }); assert.deepEqual([1, 2, 5, 11, 21, 22].map(say), ['1 nogometno igralište', '2 nogometna igrališta', '5 nogometnih igrališta', '11 nogometnih igrališta', '21 nogometno igralište', '22 nogometna igrališta']); setLang('en');
});
test('an unknown language is English', async () => { assert.equal(await loadLang('xx'), 'en'); });
