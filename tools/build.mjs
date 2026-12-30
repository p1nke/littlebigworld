#!/usr/bin/env node
// npm run build: the website as visitors get it, in dist/site: a few files instead of two hundred, named after their contents.
// The project itself still runs without this step (npm run serve).
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { needed } from './lib/dev.mjs';
import { ownAddress } from './bundle.mjs';

const AS_THEY_ARE = ['manifest.webmanifest', 'sw.js', 'api', 'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/icon-apple-180.png', 'assets/icon-maskable-192.png', 'assets/icon-maskable-512.png', 'demo', 'privacy', 'maps', 'THIRD-PARTY.md', 'LICENSE'];

export async function build({ root, out, esbuild }) {
  rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'a'), { recursive: true });
  const common = { bundle: true, write: true, minify: true, charset: 'utf8', legalComments: 'none', logLevel: 'error', outdir: join(out, 'a'), entryNames: '[name]-[hash]', chunkNames: '[name]-[hash]', assetNames: '[name]-[hash]', metafile: true };
  const js = await esbuild.build({ ...common, entryPoints: [join(root, 'src/app.js')], format: 'esm', splitting: true, target: 'es2022', plugins: [ownAddress(root)] });
  let html = readFileSync(join(root, 'index.html'), 'utf8'); const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
  const css = await esbuild.build({ ...common, stdin: { contents: sheets.map((s) => `@import "./${s}";`).join('\n'), loader: 'css', resolveDir: root, sourcefile: 'style.css' }, entryNames: 'style-[hash]', loader: { '.woff2': 'file' } });
  const made = (r, test) => Object.keys(r.metafile.outputs).map((f) => basename(f)).find((f) => test.test(f)), app = made(js, /^app-.*\.js$/), style = made(css, /^style-.*\.css$/), font = made(css, /^andika-latin-700-normal-.*\.woff2$/);
  const maps = existsSync(join(root, 'maps')) ? readdirSync(join(root, 'maps')).filter((c) => existsSync(join(root, 'maps', c, 'index.json'))).sort() : [];       // the countries we have files for
  if (!app || !style) throw new Error('esbuild made no app or no style file.');
  html = html.replace(/\s*<link rel="stylesheet" href="[^"]+">/g, '').replace(/assets\/fonts\/andika-latin-700-normal\.woff2/, `a/${font}`).replace('</head>', `  <link rel="stylesheet" href="a/${style}">\n  <meta name="lbw-packed" content="yes">\n${maps.length ? `  <meta name="lbw-maps" content="${maps.join(' ')}">\n` : ''}</head>`).replace('src="src/app.js"', `src="a/${app}"`);
  if (html.includes('src/')) throw new Error('index.html still points into src/.');
  writeFileSync(join(out, 'index.html'), html);
  for (const f of AS_THEY_ARE) if (existsSync(join(root, f))) cpSync(join(root, f), join(out, f), { recursive: true });
  // For Vercel: what lies in dist/site is the finished website. Nothing to install or build, whatever the project's settings say. The branch `main` is never put online.
  if (existsSync(join(root, 'vercel.json'))) { const { git, ...rules } = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')); writeFileSync(join(out, 'vercel.json'), JSON.stringify({ ...rules, framework: null, installCommand: '', buildCommand: '', outputDirectory: '.' }, null, 1)); }
  return { scripts: Object.keys(js.metafile.outputs).length, app, style };
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), made = await build({ root, out: join(root, 'dist/site'), esbuild: needed('esbuild') });
  console.log(`dist/site: ${made.app}, ${made.style}, ${made.scripts} scripts`);
}
