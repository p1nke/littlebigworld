// Copies what visitors need, and nothing else, to a folder. Used by the GitHub Pages workflow and the browser test.
//   node tools/lib/site.mjs _site
import { cpSync, existsSync, realpathSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SITE = ['index.html', 'guard.html', 'manifest.webmanifest', 'sw.js', 'src', 'styles', 'assets', 'demo', 'THIRD-PARTY.md'];
export function copySite(root, out) {
  rmSync(out, { recursive: true, force: true });
  for (const f of SITE) if (existsSync(join(root, f))) cpSync(join(root, f), join(out, f), { recursive: true });
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) copySite(fileURLToPath(new URL('../..', import.meta.url)), resolve(process.argv[2] || '_site'));
