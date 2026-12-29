#!/usr/bin/env node
// npm test: runs every tests/**/*.test.mjs with Node's own test runner. The browser test is not one of them (npm run test:browser).
//
//   npm test                  everything
//   npm test -- engine map    only test files with one of these words in their path
//   npm test -- --test-name-pattern=zebra      options go on to node
//
// Why not simply `node --test 'tests/**/*.test.mjs'`: Node 20 does not understand ** there and stops with "Could not find".
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), args = process.argv.slice(2);
const options = args.filter((a) => a.startsWith('-')), words = args.filter((a) => !a.startsWith('-'));
const files = readdirSync(join(root, 'tests'), { recursive: true })
  .filter((f) => f.endsWith('.test.mjs') && !f.includes('node_modules')).map((f) => ['tests', ...f.split(sep)].join('/')).sort()
  .filter((f) => !words.length || words.some((w) => f.includes(w)));

if (!files.length) { console.error(`No test files found in tests/${words.length ? ` with ${words.join(' or ')} in their path` : ''}.`); process.exit(1); }
const run = spawnSync(process.execPath, ['--test', ...options, ...files], { cwd: root, stdio: 'inherit' });
process.exit(run.status ?? 1);
