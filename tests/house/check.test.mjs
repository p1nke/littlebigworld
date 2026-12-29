// Plants one mistake at a time in a tiny app and looks whether `npm run check` finds it, and leaves good code alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, promiseIn } from '../../tools/check.mjs';
import { readJs } from '../../tools/lib/read-js.mjs';

const GOOD = {
  'index.html': '<!DOCTYPE html><html lang="en"><head><title>T</title>\n<link rel="stylesheet" href="styles/a.css">\n</head><body><h1 data-t="app.title"></h1><script type="module" src="src/app.js"></script></body></html>',
  'styles/a.css': '/* https://example.com/in-a-comment */ :root { --a: "}"; }',
  'src/app.js': "import { t } from './i18n/index.js';\n// see https://example.com/docs\nexport const start = () => t('app.size', { ha: 3 });\nexport const osm = 'https://www.openstreetmap.org/copyright';\n",
  'src/i18n/index.js': "import app from './en/app.js';\nimport places from './en/places.js';\nexport const en = {}; for (const [k, v] of Object.entries(app)) en['app.' + k] = v; for (const [k, v] of Object.entries(places)) en['places.' + k] = v;\nexport const t = (k) => en[k];\n",
  'src/i18n/en/app.js': "export default {\n  title: 'Little Big World',\n  size: 'Their world is {ha} hectares',\n  count: { one: '{n} place', other: '{n} places' },\n};\n",
  'src/i18n/en/places.js': "export default {\n  playground: 'Playground',\n  park: 'Park',\n};\n",
  'src/data/demo.js': "export const list = [];\n",
  'demo/a.json': JSON.stringify({ name: 'A', mapDate: 'about 2016', centre: { lat: 1, lon: 2 }, home: { lat: 1, lon: 2 }, attribution: '© OpenStreetMap contributors, ODbL', elements: [{ type: 'node', id: 1, lat: 1, lon: 2 }] }),
};
// Runs the check on the good app with some files changed. → ['file:line text', …]
async function problemsWith(t, changes) {
  const root = mkdtempSync(join(tmpdir(), 'lbw-check-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [f, text] of Object.entries({ ...GOOD, ...changes })) { if (text === null) continue; mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
  return (await check(root)).problems.map((p) => `${p.file}:${p.line} ${p.text}`);
}
const only = (found, pattern) => { assert.equal(found.length, 1, `expected one problem, got:\n${found.join('\n') || '(none)'}`); assert.match(found[0], pattern); };

test('a healthy app has no problems', async (t) => assert.deepEqual(await problemsWith(t, {}), []));

test('scripts that do not parse, with the line', async (t) => {
  only(await problemsWith(t, { 'src/ui.js': 'export const a = 1;\nexport const b = ;\n' }), /^src\/ui\.js:2 does not parse/);
  only(await problemsWith(t, { 'tools/x.mjs': 'const a = 1;\nconst a = 2;\n' }), /^tools\/x\.mjs:2 does not parse/);
  only(await problemsWith(t, { 'sw.js': 'self.x = (;\n' }), /^sw\.js:1 does not parse/);
});
test('imports that lead nowhere', async (t) => {
  only(await problemsWith(t, { 'src/ui.js': "\nimport { x } from './gone.js';\n" }), /^src\/ui\.js:\d+ imports \.\/gone\.js, which does not exist/);
  only(await problemsWith(t, { 'src/ui.js': "\nimport { nope } from './data/demo.js';\n" }), /^src\/ui\.js:2 imports "nope" from \.\/data\/demo\.js, but that file does not export it/);
  only(await problemsWith(t, { 'src/ui.js': "import x from 'leaflet';\n" }), /^src\/ui\.js:\d+ imports "leaflet"\. A browser cannot find that/);
});
test('a part loaded on demand that is not there', async (t) => only(await problemsWith(t, { 'src/ui.js': "\nexport const later = () => import('./gone.js');\n" }), /^src\/ui\.js:2 loads \.\/gone\.js, which does not exist/));
test('broken data, styles and pointers', async (t) => {
  only(await problemsWith(t, { 'manifest.webmanifest': '{"name": }' }), /^manifest\.webmanifest:0 is not valid JSON/);
  only(await problemsWith(t, { 'styles/a.css': 'a { color: red;\nb { color: blue; }\n' }), /^styles\/a\.css:1 has a \{ that is never closed/);
  only(await problemsWith(t, { 'styles/a.css': "@font-face { src: url('../assets/x.woff2') }" }), /^styles\/a\.css:1 points to \.\.\/assets\/x\.woff2, which does not exist/);
  only(await problemsWith(t, { 'styles/a.css': null }), /^index\.html:2 points to styles\/a\.css, which does not exist/);
});

test('outside hosts nobody agreed to', async (t) => {
  only(await problemsWith(t, { 'src/ui.js': "// fine: https://cdn.example.com/a.js\nfetch('https://cdn.example.com/a.js');\n" }), /^src\/ui\.js:2 names the outside host cdn\.example\.com/);
  only(await problemsWith(t, { 'src/ui.js': 'export const u = (h) => fetch(`https://${h}/api`);\n' }), /^src\/ui\.js:1 puts a web address together while running/);
  only(await problemsWith(t, { 'src/ui.js': "fetch('https://overpass.private.coffee/api/interpreter');\n" }), /^src\/ui\.js:1 names overpass\.private\.coffee, which only src\/data\/ may use/);
  only(await problemsWith(t, { 'src/data/overpass.js': "export const S = ['https://overpass.private.coffee/api/interpreter',\n  'https://maps.example.net/api'];\n" }), /^src\/data\/overpass\.js:2 names the outside host maps\.example\.net/);
  only(await problemsWith(t, { 'styles/a.css': "@import url('https://fonts.googleapis.com/css2?family=Andika');" }), /^styles\/a\.css:1 names the outside host fonts\.googleapis\.com/);
  only(await problemsWith(t, { 'index.html': GOOD['index.html'].replace('</head>', '<script src="//tracker.example/x.js"></script></head>') }), /^index\.html:3 names the outside host tracker\.example/);
  only(await problemsWith(t, { 'src/ui.js': "new WebSocket('wss://live.example.org');\n" }), /names the outside host live\.example\.org/);
});

test('texts that are asked for but not written', async (t) => {
  const ui = (line) => ({ 'src/ui.js': `import { t } from './i18n/index.js';\n${line}\n` });
  only(await problemsWith(t, ui("t('app.titel');")), /^src\/ui\.js:2 asks for the text "app\.titel", which is not in src\/i18n\/en\/app\.js/);
  only(await problemsWith(t, ui("t('app.Title');")), /Did you mean "app\.title"\?/);
  only(await problemsWith(t, ui("t('ap.title');")), /asks for the text "ap\.title", which is not in src\/i18n\/en\./);
  only(await problemsWith(t, ui("export const f = (a) => t(a ? 'app.title' : 'app.other');")), /asks for the text "app\.other"/);
  only(await problemsWith(t, ui("export const list = [['none', 'app.crossNone'], ['x', 'app.title']];")), /asks for the text "app\.crossNone"/);
  only(await problemsWith(t, ui('export const f = (k) => t(`places.many.${k}`);')), /asks for a text like "places\.many\.…"/);
  only(await problemsWith(t, ui("t('app.size');")), /uses the text "app\.size" without filling in \{ha\}/);
  only(await problemsWith(t, ui("t('app.count', { m: 2, note: 'a, b) {n: 1}' });")), /uses the text "app\.count" without filling in \{n\}/);
  only(await problemsWith(t, { 'index.html': GOOD['index.html'].replace('app.title', 'app.heading') }), /^index\.html:3 asks for the text "app\.heading"/);
  assert.deepEqual(await problemsWith(t, ui("export const f = (kind, v) => [t(`places.${kind}`), t('places.' + kind), t(kind), t('app.size', v), t('app.size', { ...v }), t('app.count', { n: v.n }), './app.js', 'app.js', 'app.css'];")), []);
});
test('other languages have the same texts with the same holes', async (t) => {
  only(await problemsWith(t, { 'src/i18n/de/app.js': "export default {\n  title: 'Meine kleine Welt',\n  size: 'Ihre Welt hat {hektar} Hektar',\n};\n" }), /^src\/i18n\/de\/app\.js:3 "app\.size" fills in \{hektar\}, but English fills in \{ha\}/);
  only(await problemsWith(t, { 'src/i18n/de/app.js': "export default {\n  titel: 'Meine kleine Welt',\n};\n" }), /^src\/i18n\/de\/app\.js:2 has the text "app\.titel", which English does not have/);
});

test('words that promise safety', () => {
  for (const s of [
    'This is a safe route to school.', 'Every street here is safe.', 'The app keeps your child safe.', 'They can walk there safely.', 'We guarantee it.', 'It is a risk-free walk.', 'No fast road here, so it is safe to play.',
    'Don’t worry, this area is safe.', 'Find safe streets near you', 'With no fast road this is a safe area.', 'There is no danger on this path.', 'Safe places to play', 'Your child stays safe.', 'Safest way: turn left',
    'Der sichere Schulweg', 'Hier ist es sicher.', 'Garantiert ohne Autos', 'Een veilige route naar school', 'Un trajet sûr', 'Une zone sûre', 'Una zona segura', 'Turvallinen reitti kouluun',
  ]) assert.ok(promiseIn(s), `should be caught: ${s}`);
  for (const s of [
    'No fast road in the way.', 'One new safe crossing here would open the playground.', 'This does not mean the way is safe.', 'It cannot tell you that a street is safe.', 'The map can be wrong: walk it together first.', 'Is this route safe?', 'We can’t guarantee that the map is right.',
    'It never says that a route is safe.', 'There is no safe area on any map.', 'Save this place', 'unsafe', 'Traffic lights', 'Bist du sicher?', 'Das heißt nicht, dass der Weg sicher ist.', 'Dit betekent niet dat de route veilig is.', 'Cela ne veut pas dire que ce trajet est sûr.',
    'Please build a safe crossing at this spot.', 'home is far', 'Go to the park',
  ]) assert.equal(promiseIn(s), null, `should pass: ${s}`);
});
test('promises are found where people read them', async (t) => {
  only(await problemsWith(t, { 'src/i18n/en/app.js': GOOD['src/i18n/en/app.js'].replace("title: 'Little Big World'", "title: 'Safe routes for kids'") }), /^src\/i18n\/en\/app\.js:2 promises safety: "Safe routes"/);
  only(await problemsWith(t, { 'index.html': GOOD['index.html'].replace('<title>T', '<title>Safe streets') }), /^index\.html:1 promises safety/);
  only(await problemsWith(t, { 'README.md': '# Little Big World\n\nIt shows safe areas around you.\n' }), /^README\.md:3 promises safety/);
  assert.deepEqual(await problemsWith(t, { 'README.md': 'It never says that a route is safe.\n', 'src/ui.js': "// a safe area for padding\nexport const pad = 'env(safe-area-inset-top)';\n" }), []);
});

test('sample maps without date or source', async (t) => {
  const demo = JSON.parse(GOOD['demo/a.json']);
  only(await problemsWith(t, { 'demo/a.json': JSON.stringify({ ...demo, mapDate: '' }) }), /^demo\/a\.json:0 does not say how old its map is/);
  only(await problemsWith(t, { 'demo/a.json': JSON.stringify({ ...demo, attribution: undefined }) }), /^demo\/a\.json:0 does not say whose data it is/);
  only(await problemsWith(t, { 'demo/a.json': JSON.stringify({ ...demo, elements: [] }) }), /has no map data/);
});

test('code that could put the home into a link', async (t) => {
  for (const line of [
    'location.hash = `#lat=${home.lat}&lon=${home.lon}`;', 'export const u = (s) => `https://www.openstreetmap.org/?mlat=${s.home.lat}`;', "history.replaceState(null, '', '?at=' + [lat, lon].join());",
    'navigator.share({ title: 1, url: base + JSON.stringify(state.home) });', "const p = new URLSearchParams({ lat: home.lat, limit: 800 });", "a.href = 'geo:' + home.lat + ',' + home.lon;", "u.searchParams.set('at', world.home.lat.toFixed(4));",
    'export const link = ({ lat, lon }) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}`;',
  ]) only(await problemsWith(t, { 'src/ui.js': `\n${line}\n` }), /^src\/ui\.js:2 may put the home into a link/);
  assert.deepEqual(await problemsWith(t, { 'src/ui.js': [
    'location.hash = `#demo=${demo.id}&limit=${options.limitM}`;', 'export const u = (crossing) => `https://www.openstreetmap.org/?mlat=${crossing.lat}&mlon=${crossing.lon}`;',
    "makeCard(world, { showHome: false, home: false }); a.href = URL.createObjectURL(blob);", 'const where = new URL(endpoint).origin, home = state.home; draw(home.lat);', "history.replaceState(null, '', '#home');", "a.href = '#'; const lat = 3;",
  ].join('\n') }), []);
});

test('a line can be excused, with a reason', async (t) => {
  const line = "fetch('https://cdn.example.com/a.js');";
  assert.deepEqual(await problemsWith(t, { 'src/ui.js': `${line} // check-ok: only for this test\n` }), []);
  assert.deepEqual(await problemsWith(t, { 'src/ui.js': `// check-ok: only for this test\n${line}\n` }), []);
  assert.equal((await problemsWith(t, { 'src/ui.js': `${line} // check-ok:\n` })).length, 1, 'without a reason it still counts');
  assert.equal((await problemsWith(t, { 'src/ui.js': `const a = 1; // check-ok: only this line\n${line}\n` })).length, 1, 'an excuse behind other code covers only its own line');
});

test('from the command line it ends with 1 when something is wrong', () => {
  const root = mkdtempSync(join(tmpdir(), 'lbw-check-')), tool = fileURLToPath(new URL('../../tools/check.mjs', import.meta.url));
  try {
    mkdirSync(join(root, 'src')); writeFileSync(join(root, 'src/a.js'), 'export default 1;\n');
    const good = spawnSync(process.execPath, [tool, root], { encoding: 'utf8' }); assert.equal(good.status, 0, good.stdout + good.stderr); assert.match(good.stdout, /no problems/);
    writeFileSync(join(root, 'src/a.js'), 'export default ;\n');
    const bad = spawnSync(process.execPath, [tool, root], { encoding: 'utf8' }); assert.equal(bad.status, 1); assert.match(bad.stdout, /✗ src\/a\.js:1 {2}does not parse/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('comments, strings and regular expressions are told apart', () => {
  const read = (s) => readJs(s).strings.map((x) => x.text), code = (s) => readJs(s).code;
  assert.deepEqual(read("a('it\\'s') // 'no'\n/* \"no\" */ b(\"yes\\u0021\")"), ["it's", 'yes!']);
  assert.deepEqual(read('x = `a ${b ? `c ${"d"}` : \'e\'} f`'), ['a ${} f', 'c ${}', 'd', 'e']);
  assert.deepEqual(read("s.replace(/['\"]/g, 'q') / 2 / 'r'"), ['q', 'r']);
  assert.deepEqual(read("i++ / 2; // 'no'\nj / 3 // 'no'"), []);
  assert.equal(code('a // b\nc /* d\n */ e'), 'a     \nc     \n    e');
  assert.equal(code('u = "http://x" // y'), 'u = "http://x"     ');
});
