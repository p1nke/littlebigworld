// The things around the app: manifest, icons, what gets published, and the packed forms.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { bundle } from '../../tools/bundle.mjs';
import { devTool } from '../../tools/lib/dev.mjs';
import { copySite } from '../../tools/lib/site.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url)), read = (...p) => readFileSync(join(...p), 'utf8');

test('the icons in the manifest exist in the size they claim', () => {
  const { icons } = JSON.parse(read(root, 'manifest.webmanifest')); assert.ok(icons.some((i) => i.purpose === 'maskable')); assert.ok(icons.some((i) => i.sizes === '512x512' && !i.purpose));
  for (const i of icons.filter((x) => x.type === 'image/png')) { const b = readFileSync(join(root, i.src)); assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes, i.src); }
});
test('the icon uses the colours of the app', () => { const tokens = read(root, 'styles/tokens.css'); for (const [c] of read(root, 'assets/icon.svg').matchAll(/#[\da-f]{6}/g)) assert.ok(tokens.includes(c), `${c} is not in tokens.css: run npm run icons`); });
test('only what visitors need is published', (t) => {
  const out = join(mkdtempSync(join(tmpdir(), 'mlw-site-')), 'site'); t.after(() => rmSync(join(out, '..'), { recursive: true })); copySite(root, out);
  for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'src/app.js', 'demo/utrecht.json']) assert.ok(existsSync(join(out, f)), f);
  for (const f of ['tools', 'tests', '.git', 'docs']) assert.ok(!existsSync(join(out, f)), f);
});
test('the packed forms hold everything and point nowhere', { skip: !devTool('esbuild') && 'needs npm install' }, async (t) => {
  const out = mkdtempSync(join(tmpdir(), 'mlw-pack-')); t.after(() => rmSync(out, { recursive: true })); await bundle({ root, out, esbuild: devTool('esbuild') });
  const single = read(out, 'my-little-world.html'), preview = read(out, 'preview/index.html'), demos = readdirSync(join(root, 'demo')).filter((f) => f.endsWith('.json'));
  for (const f of demos) { const box = new RegExp(`id="demo-${f.slice(0, -5)}">([^<]+)<`).exec(single)?.[1]; assert.equal(gunzipSync(Buffer.from(box, 'base64')).toString(), read(root, 'demo', f)); }
  assert.deepEqual(readdirSync(join(out, 'preview/demo')).sort(), demos.sort());
  assert.match(preview, /^<!DOCTYPE html>/); assert.match(preview, /<title>[^<]+<\/title>\s*<meta name="claude:search"/); assert.ok(preview.indexOf('MLW_PREVIEW = true') < preview.indexOf('type="module"'));
  for (const html of [single, preview]) assert.doesNotMatch(html.replace(/<script[\s\S]*?<\/script>/g, ''), /(?:src|href)="(?!data:)|url\((?!["']?data:)/);
});
