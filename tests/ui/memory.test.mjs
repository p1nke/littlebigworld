import test from 'node:test'; import assert from 'node:assert/strict';
import { createMemory, openStorage, cleanOptions, cleanHome, cleanCorrections } from '../../src/ui/memory.js';
import { addCorrection } from '../../src/ui/corrections.js';
import { rich } from '../../src/ui/dom.js';
import { lookAround } from '../../src/ui/env.js';
import { en } from '../../src/i18n/index.js';

const box = () => { const m = new Map(); return { setItem: (k, v) => m.set(k, String(v)), getItem: (k) => m.get(k) ?? null, removeItem: (k) => m.delete(k), all: () => [...m.values()].join() }; };

test('remembers on the device, and forgetting leaves no trace of the place', () => {
  const s = box(), a = createMemory(s); a.set('home', { lat: 51.27, lon: 12.36, label: 'Musterweg 1' }); a.set('corrections', [{ name: 'Musterweg' }]); a.set('options', { limitM: 500 });
  const b = createMemory(s); assert.equal(b.get('home').label, 'Musterweg 1'); b.forgetHome();
  assert.doesNotMatch(s.all(), /Musterweg|51\.27/); assert.equal(createMemory(s).get('options').limitM, 500);
});
test('blocked, full or broken storage never stops the page', () => {
  assert.equal(openStorage({ get localStorage() { throw new Error('no'); } }), null);
  const m = createMemory(null); m.set('home', 1); assert.equal(m.get('home'), 1); assert.equal(m.lasts, false);
  assert.equal(createMemory({ getItem: () => '{oops', setItem() { throw new Error('full'); } }).get('home'), undefined);
});
test('odd notes are dropped', () => {
  const d = { limitM: 800, cross: 'signals', fastFrom: 40 };
  assert.deepEqual(cleanOptions({ limitM: 99999, cross: 'anywhere', fastFrom: 7 }, d), d); assert.equal(cleanOptions({ limitM: 640 }, d).limitM, 600);
  assert.equal(cleanHome({ lat: 'x', lon: 1 }), null); assert.equal(cleanCorrections([{ kind: 'way', ids: [1], says: 'zebra' }, { kind: 'way', ids: [1], says: 'slow' }]).length, 1);
});
test('a correction replaces the earlier word on the same street, and agreeing with the map removes it', () => {
  const c = (says, ids = [1, 2]) => ({ kind: 'way', name: 'A', ids, says, was: 'fast' }), one = addCorrection([], c('slow')); assert.equal(one.length, 1);
  assert.equal(addCorrection(one, { ...c('fast', [2]), was: 'slow' }).length, 0); assert.equal(addCorrection([], c('fast')).length, 0);
  assert.equal(addCorrection([], c('fast'), { guessed: true }).length, 1);
});
test('a street name can never become part of the page itself', () => {
  assert.deepEqual(rich('go to <img src=x onerror=1> and <x/>', { x: () => 'HERE' }), ['go to <img src=x onerror=1> and ', 'HERE']);
});
test('in the preview nothing is offered that cannot work there', () => {
  const w = { LBW_PREVIEW: true, isSecureContext: true, navigator: { geolocation: {}, canShare: () => true } }, e = lookAround(w);
  assert.deepEqual([e.locate, e.save, e.mail, e.links, e.sendsFiles()], [false, false, false, false, false]); assert.equal(lookAround({ ...w, LBW_PREVIEW: false }).locate, true);
  assert.equal(lookAround({ isSecureContext: true, navigator: { geolocation: {} }, document: { featurePolicy: { allowsFeature: () => false } } }).locate, false);
});
test('one football pitch is one football pitch', () => { for (const k of ['app.answer.yours', 'app.answer.example', 'app.answer.said', 'app.answer.tag', 'app.cross.adds']) assert.doesNotMatch(en[k].one, /pitches/, k); });
test('construction sites are kept, nonsense is not', () => {
  const site = { kind: 'site', name: 'Koekatu', ids: ['60.18000,24.94000'], says: 'closed', was: 'open', since: '2026-12-30' };
  assert.deepEqual(cleanCorrections([site, { ...site, ids: ['here'] }, { ...site, says: 'slow' }]), [site]);
});
