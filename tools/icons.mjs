#!/usr/bin/env node
// npm run icons: draws the app icon in the colours of styles/tokens.css and makes all sizes of it with the installed Chrome.
// Run it again after changing those colours or the drawing below.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openChrome } from './lib/dev.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), tokens = readFileSync(join(root, 'styles/tokens.css'), 'utf8');       // the day colours come first in there
const colour = (name) => { const v = new RegExp(`--${name}:\\s*(#[\\da-f]{3,8})`, 'i').exec(tokens)?.[1]; if (!v) throw new Error(`styles/tokens.css has no plain colour --${name}`); return v; };

// A piece of town with a road all around it. Inside, everything has colour; outside is only a pale sketch.
const ROAD = 'M91.6 191.2A110 110 0 0 1 195.1 86.2L291.9 80.6A120 120 0 0 1 417.9 185.5L428.6 271.2A110 110 0 0 1 390.9 368.5L346.5 406.3A130 130 0 0 1 239.8 435.5L177.3 424.6A110 110 0 0 1 86.3 311.4Z';
const drawing = () => `
  <path d="${ROAD}" fill="${colour('rug')}"/>
  <path d="M350 88c60 0 90 40 90 100s-40 82-84 82-92-32-92-92 26-90 86-90z" fill="${colour('rug-park')}"/>
  <path d="M170 150c36-2 50 8 50 38s-14 42-52 42-46-14-46-44 14-34 48-36z" fill="${colour('rug-water')}"/>
  <path d="M252 330C252 380 262 400 262 430" fill="none" stroke="${colour('rug-street')}" stroke-width="32"/>
  <path d="${ROAD}" fill="none" stroke="${colour('tarmac')}" stroke-width="70"/>
  <path d="${ROAD}" fill="none" stroke="${colour('tarmac-line')}" stroke-width="13" stroke-dasharray="40 32"/>
  <path d="M252 201l79 71h-24v61h-110v-61h-24z" fill="${colour('home')}" stroke="${colour('home')}" stroke-width="14" stroke-linejoin="round"/>
  <path d="M232 340v-40a20 20 0 0 1 40 0v40z" fill="${colour('play')}"/>`;
const picture = ({ corner, scale }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <title>Little Big World</title>
  <clipPath id="edge"><rect width="512" height="512" rx="${corner}"/></clipPath>
  <g clip-path="url(#edge)"><rect width="512" height="512" fill="${colour('beyond-path')}"/>
  <g${scale === 1 ? '' : ` transform="translate(256 256) scale(${scale}) translate(-256 -256)"`}>
  <path d="M256 80V-90M430 210H620M410 390L510 620M170 430L110 620M90 250H-100M110 110L-80 -20" fill="none" stroke="${colour('beyond-street')}" stroke-width="24"/>${drawing()}
  </g></g>
</svg>
`;
// maskable: phones cut their own shape out of it, so it fills the square and keeps the drawing in the middle 80%
const ROUND = picture({ corner: 112, scale: 1 }), FULL = picture({ corner: 0, scale: 0.9 }), MASK = picture({ corner: 0, scale: 0.8 });
writeFileSync(join(root, 'assets/icon.svg'), ROUND); writeFileSync(join(root, 'assets/icon-maskable.svg'), MASK);

const chrome = await openChrome();
try {
  for (const [name, size, svg] of [['icon-48', 48, ROUND], ['icon-192', 192, ROUND], ['icon-512', 512, ROUND], ['icon-maskable-192', 192, MASK], ['icon-maskable-512', 512, MASK], ['icon-apple-180', 180, FULL]]) {
    const page = await chrome.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    await page.screenshot({ path: join(root, `assets/${name}.png`), omitBackground: true }); await page.close(); console.log(`assets/${name}.png`);
  }
} finally { await chrome.close(); }
