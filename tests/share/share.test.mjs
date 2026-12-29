// What leaves the phone: is it right, is it kind, and does it keep the home out?
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { explore, bestCrossings } from '../../src/engine/index.js';
import { cornerOf } from '../../src/share/corner.js';
import { makeLetter } from '../../src/share/letter.js';
import { en } from '../../src/i18n/index.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../../demo/${n}.json`, import.meta.url)));
const maps = Object.fromEntries(['leipzig-south', 'utrecht', 'heidelberg'].map((n) => [n, load(n)]));
const worlds = Object.fromEntries(Object.entries(maps).map(([n, m]) => [n, explore(m, m.home, {})]));
const PROMISE = /\bsafe(ly|ty|r)?\b|secure|guarantee|danger|no risk/i, leipzig = worlds['leipzig-south'];
const words = (s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
// any pair of numbers in a text that lies within 15 m of the home
const nearHome = (text, home, r = 15) => { const n = [...text.matchAll(/-?\d+\.\d{3,}/g)].map((m) => +m[0]); return n.some((a, i) => n.some((b, j) => i !== j && Math.hypot((a - home.lat) * 110574, (b - home.lon) * 111320 * Math.cos((home.lat * Math.PI) / 180)) < r)); };

test('letters for real places are short, honest and leave the home out', () => {
  let n = 0;
  for (const [name, world] of Object.entries(worlds)) for (const c of world.crossings) {
    n++; const l = makeLetter(world, c, { senderName: 'Anna Virtanen', city: 'Leipzig' }), s = cornerOf(world, c), all = l.subject + '\n' + l.body;
    assert.ok(words(l.body) < 200, `${name}: ${words(l.body)} words`); assert.ok(l.body.includes(s.name) && l.body.includes(s.lat.toFixed(5)));
    
    // the only place on earth in it is the corner (in Utrecht the example home happens to stand 4 m from one, which the letter does not say)
    for (const d of all.match(/-?\d+\.\d{3,}/g)) assert.ok(d === s.lat.toFixed(5) || d === s.lon.toFixed(5), `${name}: a stray coordinate`);
    if (Math.hypot(s.x, s.y) > 30) assert.ok(!nearHome(all, world.home), `${name}: home in the letter`);
    assert.doesNotMatch(all, PROMISE); assert.doesNotMatch(all, /undefined|NaN|\{|letter\.|places\./);
    assert.match(l.body, /what would it take\?/i); assert.match(l.body, /old or wrong/);
    for (const p of s.opens) assert.ok(p.metres <= world.options.limitM);
  }
  assert.ok(n >= 4);
});

test('homes near the same corner send the same letter', () => {
  const c = leipzig.crossings[0], letters = new Set(); let tried = 0;
  for (const [dx, dy] of [[0, 0], [60, 90], [-40, 160], [120, 200]]) { const w = explore(maps['leipzig-south'], leipzig.net.proj.toLatLon(dx, dy), {}); w.crossings = bestCrossings(w, w.places, { top: 9 }); const same = w.crossings.find((q) => cornerOf(w, q)?.road === cornerOf(leipzig, c).road); if (same) { tried++; letters.add(makeLetter(w, same).body); } }
  assert.ok(tried >= 2, `only ${tried}`); assert.equal(letters.size, 1);
});

test('no names, long names, no places, one place, and lights that are already there', () => {
  const c = leipzig.crossings[0], fake = (change) => { const w = explore(maps['leipzig-south'], maps['leipzig-south'].home, {}); change(w); return w; };
  const bare = fake((w) => { w.net.roads.forEach((r) => (r.names = new Set())); w.net.ways.forEach((q) => (q.name = '')); w.places = []; }), l = makeLetter(bare, { ...c, names: [] });
  assert.equal(l.subject, en['letter.subjectNoRoad']); assert.doesNotMatch(l.body, /Road:|Corner:/); assert.ok(l.body.includes(en['letter.opensNone'])); assert.doesNotMatch(l.body, /^- /m);
  const long = 'Doktor-Friedrich-Wilhelm-'.repeat(9), wide = fake((w) => { w.net.roads.forEach((r) => (r.names = new Set([long]))); w.places.forEach((p) => (p.name = long + p.id)); });
  const big = makeLetter(wide, { ...c, names: [long] }); assert.ok(Math.max(...big.body.split('\n').filter((q) => /^(- |Road|Corner)/.test(q)).map((q) => q.length)) <= 110);
  const opens = cornerOf(leipzig, c).opens, one = fake((w) => { w.places = w.places.filter((p) => p.id === opens[0].id); }), two = makeLetter(leipzig, c).body; assert.match(makeLetter(one, c).body, /this place would/); assert.match(two, /these places would/);
  const lit = explore(maps['leipzig-south'], maps['leipzig-south'].home, { cross: 'none' }), at = lit.crossings.find((q) => cornerOf(lit, q)?.control === 'signals'); if (at) assert.match(makeLetter(lit, at).body, /There are traffic lights at this spot/);
});

test('no word promises that anything is safe, and every sentence the code asks for exists', () => {
  for (const [k, v] of Object.entries(en)) if (/^(share|letter)\./.test(k)) for (const s of typeof v === 'object' ? Object.values(v) : [v]) assert.doesNotMatch(s, PROMISE, k);
  for (const c of ['none', 'marked', 'signals']) for (const k of ['subject', 'there', 'ask']) assert.ok(en[`letter.${k}.${c}`]);
});
