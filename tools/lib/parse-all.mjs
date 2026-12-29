// Reads every script without running it, and joins the app's modules to see that every import finds its file and its name.
// Started by tools/check.mjs with node --experimental-vm-modules. In: a JSON list of files. Out: JSON [{ file, line, text }].
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import vm from 'node:vm';
import { readJs } from './read-js.mjs';

const root = process.argv[2], files = JSON.parse(readFileSync(0, 'utf8')), problems = [], sources = new Map();
const isPlainScript = (f) => /(?:^|\/)sw\.js$/.test(f);          // the service worker is an old-style script, everything else is a module

for (const f of files) {
  const code = readFileSync(join(root, f), 'utf8');
  try { if (isPlainScript(f)) new vm.Script(code, { filename: f }); else { new vm.SourceTextModule(code, { identifier: f }); sources.set(f, code); } }
  catch (e) { problems.push({ file: f, line: lineOf(code, isPlainScript(f)), text: `does not parse: ${e.message}` }); }
}

// Node names no line for a broken module here, but `node --check` does.
function lineOf(code, plain) {
  const dir = mkdtempSync(join(tmpdir(), 'lbw-parse-')), name = plain ? 'x.cjs' : 'x.mjs';
  try { writeFileSync(join(dir, name), code); return Number(/x\.[cm]js:(\d+)/.exec(spawnSync(process.execPath, ['--check', join(dir, name)], { encoding: 'utf8' }).stderr)?.[1] || 0); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

// Join the browser's modules. They may only import each other: there is no build step that could fetch a package.
let pool; const fresh = () => { pool = new Map([...sources].map(([f, code]) => [f, new vm.SourceTextModule(code, { identifier: f })])); };
const link = (name, from) => {
  const to = posix.join(posix.dirname(from.identifier), name), fail = (text) => { throw Object.assign(new Error(text), { file: from.identifier, name }); };
  if (!/^\.{1,2}\//.test(name)) fail(`imports "${name}". A browser cannot find that; the app may only import its own files.`);
  if (!pool.has(to)) fail(existsSync(join(root, to)) ? `imports ${name}, which does not parse.` : `imports ${name}, which does not exist.`);
  return pool.get(to);
};
const importLine = (file, name) => readJs(sources.get(file)).strings.find((s) => s.text === name)?.line || 0;
// Node says which name is missing from which file, but not who asks for it.
const whoAsks = (from, name) => [...sources].find(([f, code]) => f.startsWith('src/') && readJs(code).strings.some((s) => s.text === from && new RegExp(`\\{[^}]*\\b${name.replace('$', '\\$')}\\b[^}]*\\}\\s*from\\s*$|\\b${name.replace('$', '\\$')}\\b[^;]*from\\s*$`).test(code.slice(0, s.at))))?.[0];
fresh();
for (const f of sources.keys()) {
  if (!f.startsWith('src/') || pool.get(f).status !== 'unlinked') continue;      // already joined through another file
  try { await pool.get(f).link(link); } catch (e) {
    const [, from, name] = /^The requested module '(.+)' does not provide an export named '(.+)'$/.exec(e.message) || [];
    if (e.file) problems.push({ file: e.file, line: importLine(e.file, e.name), text: e.message });
    else { const who = (name && whoAsks(from, name)) || f; problems.push({ file: who, line: from ? importLine(who, from) : 0, text: name ? `imports "${name}" from ${from}, but that file does not export it.` : e.message }); }
    fresh();
  }
}
// Parts that are loaded on demand: `import('./x.js')`. Joining does not look at these.
for (const [f, code] of sources) {
  if (!f.startsWith('src/')) continue;
  const js = readJs(code); for (const s of js.strings) if (/\bimport\(\s*$/.test(js.code.slice(0, s.at)) && !s.values.length && !existsSync(join(root, posix.join(posix.dirname(f), s.text)))) problems.push({ file: f, line: s.line, text: `loads ${s.text}, which does not exist.` });
}
process.stdout.write(JSON.stringify(problems));
