#!/usr/bin/env node
// npm run bundle: packs the app in two other shapes. The normal website needs no build; this is only for handing it around.
//
//   dist/my-little-world.html   everything in one file, to open straight from a phone or computer.
//                               (Browsers refuse separate modules and data files when a page is opened from a file.)
//   dist/preview/               index.html plus demo/*.json for a private claude.ai preview: examples only, nothing from outside.
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { needed } from './lib/dev.mjs';

const MB = 1024 * 1024, PREVIEW_LIMIT = 16 * MB;
// Read by claude.ai to describe the preview. Anyone who can open the page can read it.
const SEARCH = 'My Little World is a map toy for parents. Pick an example neighbourhood and see in colour how far a child can walk from one house without crossing a fast road, like a play rug with roads on it. '
  + 'Change how far they may walk and where they may cross, tap a place to see the walk, and try out one new crossing. Also known as a walkability or free-range map for children.';

// Every file keeps thinking it lives where it lives in the project, so its relative addresses still work after packing.
export const ownAddress = (root) => ({
  name: 'own-address',
  setup(build) {
    // a part that is only loaded on demand and not written yet: pack the rest, say so, and let the app show its own message
    build.onResolve({ filter: /^\.{1,2}\// }, ({ path, resolveDir, kind }) => {
      if (kind !== 'dynamic-import' || existsSync(join(resolveDir, path))) return undefined;
      console.warn(`! ${relative(root, join(resolveDir, path))} does not exist, so that part will not work.`); return { path, namespace: 'missing' };
    });
    build.onLoad({ filter: /./, namespace: 'missing' }, ({ path }) => ({ contents: `throw new Error(${JSON.stringify(`${path} is missing`)});`, loader: 'js' }));
    build.onLoad({ filter: /[\\/]src[\\/].*\.js$/ }, ({ path }) => ({
      loader: 'js', contents: readFileSync(path, 'utf8').replaceAll('import.meta.url', `new URL(${JSON.stringify(relative(root, path).split('\\').join('/'))}, document.baseURI).href`),
    }));
  },
});
const LOADERS = { '.woff2': 'dataurl', '.svg': 'dataurl', '.png': 'dataurl' };

async function pack(esbuild, root, entry, contents, loader) {
  const out = await esbuild.build({ stdin: { contents, loader, resolveDir: root, sourcefile: entry }, bundle: true, write: false, format: 'esm', target: 'es2022', charset: 'utf8', legalComments: 'none', loader: LOADERS, plugins: loader === 'js' ? [ownAddress(root)] : [], logLevel: 'error' });
  return out.outputFiles[0].text;
}

const attribute = (tag, name) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag)?.[1];

// Takes index.html apart and puts styles and scripts inside. `first` is code that has to run before the app.
async function onePage(esbuild, root, first) {
  let html = readFileSync(join(root, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->\s*/g, '');
  const sheets = [], scripts = [];
  html = html.replace(/<link\b[^>]*>\s*/gi, (tag) => {
    const rel = attribute(tag, 'rel'), href = attribute(tag, 'href');
    if (rel === 'stylesheet') { sheets.push(href); return ''; }
    if (rel === 'icon' && !href.startsWith('data:')) return href.endsWith('.svg') ? `<link rel="icon" href="data:image/svg+xml;base64,${readFileSync(join(root, href)).toString('base64')}">\n  ` : '';
    return rel === 'icon' ? tag : '';                    // preload, manifest and phone icons point to files that are not there
  });
  html = html.replace(/<script\b([^>]*)\ssrc\s*=\s*["']([^"']+)["'][^>]*>\s*<\/script>\s*/gi, (_, __, src) => { scripts.push(src); return ''; });
  if (!scripts.length) throw new Error('index.html starts no script, so there is nothing to pack.');
  const css = await pack(esbuild, root, 'all.css', sheets.map((s) => `@import "./${s}";`).join('\n'), 'css');
  const js = await pack(esbuild, root, 'all.js', scripts.map((s) => `import "./${s}";`).join('\n'), 'js');
  if (/<\/script|<!--/i.test(js)) throw new Error('A script holds "</script" or "<!--", which would end it early inside a page.');
  html = html.replace(/^\s*<!doctype html>/i, '<!DOCTYPE html>').replace('</head>', () => `<style>\n${css}</style>\n</head>`);
  return html.replace(/\s*<\/body>/i, () => `\n<script>\n${first}</script>\n<script type="module">\n${js}</script>\n</body>`);
}

const demosOf = (root) => readdirSync(join(root, 'demo')).filter((f) => f.endsWith('.json')).sort();

// In the single file the sample maps are packed (gzip, base64), a fifth of the size. Whoever fetches demo/x.json gets them from here.
const SINGLE = `window.MLW_SINGLE_FILE = true;
{
  const real = window.fetch;
  window.fetch = (what, how) => {
    const id = /\\/demo\\/([\\w-]+)\\.json$/.exec(String(what.url || what)), box = id && document.getElementById('demo-' + id[1]);
    if (!box) return new URL(what.url || what, document.baseURI).protocol === 'file:' ? Promise.resolve(new Response(null, { status: 404 })) : real(what, how);      // no other files beside this one
    const bytes = Uint8Array.from(atob(box.textContent.trim()), (c) => c.charCodeAt(0));
    return Promise.resolve(new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')), { headers: { 'content-type': 'application/json' } }));
  };
}
`;
// The preview never asks for anything outside its own folder, whatever the code below it tries.
const PREVIEW = `window.MLW_PREVIEW = true;
{
  const real = window.fetch, own = new URL('./', document.baseURI).href;
  window.fetch = (what, how) => (new URL(what.url || what, document.baseURI).href.startsWith(own) ? real(what, how) : Promise.reject(new TypeError('The preview asks nothing outside')));
}
`;

export async function bundle({ root, out, esbuild }) {
  rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'preview/demo'), { recursive: true });
  const demos = demosOf(root), licence = '<!-- Map data: © OpenStreetMap contributors, ODbL. Lettering: Andika, SIL Open Font License. -->\n';

  const single = await onePage(esbuild, root, SINGLE), boxes = demos.map((f) => `<script type="text/plain" id="demo-${basename(f, '.json')}">${gzipSync(readFileSync(join(root, 'demo', f)), { level: 9 }).toString('base64')}</script>\n`).join('');
  writeFileSync(join(out, 'my-little-world.html'), single.replace('<body>', () => `<body>\n${licence}${boxes}`));

  let page = (await onePage(esbuild, root, PREVIEW)).replace(/(<title>[^<]*<\/title>)/, (m) => `${m}\n  <meta name="claude:search" content="${SEARCH}">`).replace('<body>', () => `<body>\n${licence}`);
  page = page.replace(/,\s*viewport-fit=cover/, '');       // the Claude app would draw the page under its own top bar
  if (!page.includes('claude:search')) throw new Error('index.html has no <title>.');
  writeFileSync(join(out, 'preview/index.html'), page);
  for (const f of demos) writeFileSync(join(out, 'preview/demo', f), readFileSync(join(root, 'demo', f)));

  const size = (f) => statSync(join(out, f)).size, preview = ['preview/index.html', ...demos.map((f) => `preview/demo/${f}`)].reduce((n, f) => n + size(f), 0);
  if (preview > PREVIEW_LIMIT) throw new Error(`The preview is ${(preview / MB).toFixed(1)} MB. It has to stay under 16 MB.`);
  return { single: size('my-little-world.html'), preview };
}

async function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'dist');
  const made = await bundle({ root, out, esbuild: needed('esbuild') });
  console.log(`dist/my-little-world.html   ${(made.single / MB).toFixed(1)} MB, one file\ndist/preview/               ${(made.preview / MB).toFixed(1)} MB, open index.html through a web server`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) await main();
