// Finds the two tools only developers need (esbuild, playwright-core). The app itself never uses them.
// Looks in this project first, then in the folder LBW_DEV_MODULES names, for a machine that has them already.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export function devTool(name) {
  const places = [import.meta.url, process.env.LBW_DEV_MODULES && join(process.env.LBW_DEV_MODULES, 'x.js')].filter(Boolean);
  for (const from of places) { try { return createRequire(from)(from === import.meta.url ? name : join(process.env.LBW_DEV_MODULES, name)); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; } }
  return null;
}
export function needed(name) {
  const tool = devTool(name); if (tool) return tool;
  console.error(`This step needs ${name}. Run "npm install" once, then try again. (The app itself needs nothing installed.)`); process.exit(1);
}

// The Chrome that is already on this computer. Set CHROME to use another one.
export function chromePath() {
  return [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find((p) => p && existsSync(p));
}
export async function openChrome(options = {}) {
  const path = chromePath(); if (!path) { console.error('No Chrome found. Install Google Chrome, or set CHROME to where it is.'); process.exit(1); }
  return needed('playwright-core').chromium.launch({ executablePath: path, args: ['--no-sandbox', '--disable-component-update', '--disable-background-networking'], ...options });
}
