// The places as little felt cut-outs, drawn by hand on a 32 by 32 field with the middle at 0,0.
// A kindergarten is a pink teddy, a primary school a violet satchel: told apart by outline alone, without colour.
// The same drawings come out as canvas sprites for the map and as SVG text for lists (`placeSVG`).
import { mix } from './palette.js';

const disc = (r, x = 0, y = 0) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0z`, round = disc(11.5);
// tint = which palette colour, shape = the outline, parts = [path, 'fill' | line thickness, colour role]; roles: light, ink, dark, or a colour
const ICONS = {
  kindergarten: { tint: 'kinder', big: true, shape: disc(5, -8.4, -8) + disc(5, 8.4, -8) + 'M-12 1.5C-12 -6 -6.5 -10.5 0 -10.5S12 -6 12 1.5 6.8 12.6 0 12.6 -12 9 -12 1.5z', parts: [[disc(2.2, -8.6, -8.2) + disc(2.2, 8.6, -8.2), 'fill', 'light'], ['M-6 6C-6 3 -3.4 1.4 0 1.4S6 3 6 6 3.4 10.2 0 10.2 -6 9 -6 6z', 'fill', 'light'], [disc(1.6, -5, -2.4) + disc(1.6, 5, -2.4), 'fill', 'ink'], ['M-2 4.1h4L0 6.3z', 'fill', 'ink'], ['M0 6v1.6', 1.2, 'ink']] },
  primary: { tint: 'school', big: true, shape: 'M-4.6 -9.5C-4.6 -14.2 4.6 -14.2 4.6 -9.5C9 -8.8 10.4 -6 10.4 -2V1.5H12.4V9.5H10.4C10.4 11.6 9.2 12.6 7.4 12.6H-7.4C-9.2 12.6 -10.4 11.6 -10.4 9.5H-12.4V1.5H-10.4V-2C-10.4 -6 -9 -8.8 -4.6 -9.5z', parts: [['M-2.4 -9.7C-2.4 -12 2.4 -12 2.4 -9.7z', 'fill', 'light'], ['M-6.6 4H6.6V10H-6.6z', 'fill', 'light'], ['M-10 -1.2C-5 1.2 5 1.2 10 -1.2', 1.5, 'light'], ['M-1.9 -1.6H1.9V2.2H-1.9z', 'fill', 'sun'], ['M-3 7H3', 1.4, 'tint']] },
  playground: { tint: 'play', shape: round, parts: [['M-7.4 7L-4.6 -6H4.6L7.4 7M-2 -6V3M2 -6V3', 1.8, 'dark'], ['M-3.6 3.2H3.6', 2.4, 'dark']] },
  park: { tint: 'park', shape: 'M-2 12V7.6C-7 8.6 -11 5.4 -10 1.2C-12.4 -2.6 -9.6 -6.6 -6.4 -7C-4.6 -12.6 4.6 -12.6 6.4 -7C9.6 -6.6 12.4 -2.6 10 1.2C11 5.4 7 8.6 2 7.6V12z', parts: [['M0 11.4V1M0 4.4L3.4 1.4M0 2L-2.8 -0.6', 1.7, 'light']] },
  pitch: { tint: 'ball', shape: disc(11), parts: [['M0 -4.4L4.3 -1.3L2.7 3.7H-2.7L-4.3 -1.3z', 'fill', 'ink'], ['M0 -4.4V-10.4M4.3 -1.3L10 -3.6M2.7 3.7L6.2 8.6M-2.7 3.7L-6.2 8.6M-4.3 -1.3L-10 -3.6', 1.4, 'ink'], [disc(10.3), 1.3, 'ink']] },
  school: { tint: 'school', shape: round, parts: [['M0 -6.2L9 -2L0 2.2L-9 -2z', 'fill', 'light'], ['M-5 1.4V5C-2.4 7.2 2.4 7.2 5 5V1.4L0 3.8z', 'fill', 'light'], ['M7.6 -1.6V4', 1.3, 'light']] },
  library: { tint: 'library', shape: round, parts: [['M-0.7 -4.4C-3 -6.4 -5.6 -6.4 -8 -5.8V5C-5.6 4.4 -3 4.6 -0.7 6.4zM0.7 -4.4C3 -6.4 5.6 -6.4 8 -5.8V5C5.6 4.4 3 4.6 0.7 6.4z', 'fill', 'light']] },
  ice_cream: { tint: 'cone', shape: 'M-6.6 0.6C-9.6 -1 -8.8 -4 -7 -4.4C-7.6 -13 7.6 -13 7 -4.4C8.8 -4 9.6 -1 6.6 0.6L0 13.4z', parts: [['M-7.4 -0.4C-9.4 -1.4 -8.6 -4 -6.8 -4.2C-7.2 -12.4 7.2 -12.4 6.8 -4.2C8.6 -4 9.4 -1.4 7.4 -0.4C5 1 3.4 -1.2 1.6 0.4C-0.6 2.4 -2 -1.2 -3.8 0C-5 0.8 -6.2 0.4 -7.4 -0.4z', 'fill', 'berry']] },
  shop: { tint: 'other', shape: round, parts: [['M-6.4 -2H6.4L5.2 6.6H-5.2z', 'fill', 'light'], ['M-3 -2C-3 -8 3 -8 3 -2', 1.6, 'light']] },
  water_play: { tint: 'pool', shape: round, parts: [['M-8 -2.4C-6 -5 -4.6 -5 -2.7 -2.4S0.6 0 2.7 -2.4 6 -5 8 -2.4M-8 3.6C-6 1 -4.6 1 -2.7 3.6S0.6 6 2.7 3.6 6 1 8 3.6', 2, 'light']] },
  toilets: { tint: 'other', shape: round, parts: [['M-8 -3.6L-6.2 3.8L-4 -2L-1.8 3.8L0 -3.6M8 -2.2C6 -5 2.4 -3.6 2.4 0.1S6 5 8 2.4', 1.8, 'light']] },
};
export const ICON_KINDS = Object.keys(ICONS);
export const isBig = (kind) => !!ICONS[kind]?.big;

export const tintOf = (kind, c) => ({ kinder: c.kinder, school: c.school, play: c.play, library: c.library, other: c.other, park: c.rugTree, ball: '#ffffff', cone: '#d99a4e', pool: c.rugWater })[ICONS[kind]?.tint] || c.other;

// [path, fill or null, stroke or null, thickness] for one place. Cut off = only a pencil outline, standing behind a fence.
function layers(kind, c, cut) {
  const d = ICONS[kind] || ICONS.shop, tint = tintOf(kind, c), ink = '#1c222b';
  if (cut) {
    const paper = c.dark ? mix(c.beyond, '#ffffff', 0.08) : '#ffffff', line = mix(d.tint === 'ball' ? c.other : tint, c.dark ? '#ffffff' : ink, c.dark ? 0.1 : d.big ? 0.05 : 0.4);
    return [[d.shape, null, paper, 7], [d.shape, null, line, 4.2], [d.shape, paper, null, 0], ...d.parts.map(([p, how, role]) => (how === 'fill' ? [p, role === 'light' ? mix(paper, line, 0.22) : line, null, 0] : [p, null, line, how])),
      ['M-13 7.2V14.4M-6.5 7.2V14.4M0 7.2V14.4M6.5 7.2V14.4M13 7.2V14.4M-15 10.8H15', null, paper, 5], ['M-13 7.2V14.4M-6.5 7.2V14.4M0 7.2V14.4M6.5 7.2V14.4M13 7.2V14.4M-15 10.8H15', null, c.dark ? '#aab4bf' : '#4d5763', 2]];
  }
  const role = { light: c.dark && !d.big && !/play|cone|ball/.test(d.tint) ? c.markRing : '#ffffff', ink, dark: ink, sun: '#ffc21a', berry: '#ff9ec4', tint };
  return [[d.shape, null, c.markRing, 5.5], [d.shape, tint, null, 0], ...d.parts.map(([p, how, r]) => (how === 'fill' ? [p, role[r], null, 0] : [p, null, role[r], how]))];
}

const sprites = new Map();
export function placeSprite(kind, state, size, dpr, c) {
  const key = [kind, state, size, dpr, c.theme].join(); let el = sprites.get(key);
  if (el) return el;
  if (sprites.size > 300) sprites.clear();
  el = document.createElement('canvas'); el.size = size * 1.25; el.width = el.height = Math.ceil(el.size * dpr);
  const g = el.getContext('2d'), k = (size * dpr) / 32; g.translate(el.width / 2, el.height / 2); g.scale(k, k); g.lineJoin = g.lineCap = 'round';
  const list = layers(kind, c, state === 'cut-off');
  if (state === 'inside') { g.shadowColor = 'rgba(10,20,10,.4)'; g.shadowBlur = 2.5 * k; g.shadowOffsetY = 1.2 * k; }
  for (const [d, fill, line, wide] of list) { const p = new Path2D(d); if (fill) { g.fillStyle = fill; g.fill(p); } if (line) { g.strokeStyle = line; g.lineWidth = wide; g.stroke(p); } g.shadowColor = 'transparent'; }
  sprites.set(key, el); return el;
}

// For lists beside the map. `c` comes from readPalette().
export const placeSVG = (kind, c, cut = false) => `<svg viewBox="-18 -18 36 36" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">${layers(kind, c, cut).map(([d, fill, line, w]) => `<path d="${d}" fill="${fill || 'none'}"${line ? ` stroke="${line}" stroke-width="${w}"` : ''}/>`).join('')}</svg>`;

export function drawHome(g, x, y, c, size = 1) {
  g.save(); g.translate(x, y); g.scale(size, size); g.lineJoin = 'round';
  const house = new Path2D('M0 -13L13 -1.5H9.5V11H-9.5V-1.5H-13z');
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.strokeStyle = c.homeRing; g.lineWidth = 7; g.stroke(house); g.shadowColor = 'transparent';
  g.fillStyle = c.home; g.strokeStyle = c.home; g.lineWidth = 2; g.fill(house); g.stroke(house); g.fillStyle = c.play; g.fill(new Path2D('M-3 11V4.6C-3 1 3 1 3 4.6V11z')); g.restore();
}

// A construction worker's hard hat on a round plate. Orange when the parent has marked it: no way through. Grey when it is only a notice.
export function drawHat(g, x, y, mine, c) {
  g.save(); g.translate(x, y); const z = mine ? 1.15 : 0.85; g.scale(z, z); g.lineJoin = g.lineCap = 'round';
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 4; g.shadowOffsetY = 1.5; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 15, 0, 7); g.fill(); g.shadowColor = 'transparent';
  g.strokeStyle = mine ? '#d4500c' : '#5c6673'; g.lineWidth = mine ? 3.4 : 2; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.stroke();
  g.fillStyle = '#ffc21a'; g.strokeStyle = '#1c222b'; g.lineWidth = 1.3; const dome = new Path2D('M-7.6 3.4C-7.6 -8 7.6 -8 7.6 3.4z'), brim = new Path2D('M-9.4 3.4H9.4V5.8H-9.4z'), ridge = new Path2D('M-2 -5.6C-2 -7.4 2 -7.4 2 -5.6V0.4H-2z');
  g.fill(dome); g.stroke(dome); g.fill(brim); g.stroke(brim); g.fill(ridge); g.stroke(ridge); g.restore();
}

// Zebra stripes across the road, `wide` pixels from kerb to kerb.
export function drawZebra(g, x, y, heading, wide, ground, stripe, along = 11) {
  g.save(); g.translate(x, y); g.rotate(-heading);
  if (ground) { g.fillStyle = stripe; g.fillRect(-along / 2 - 3.5, -wide / 2 - 3.5, along + 7, wide + 7); g.fillStyle = ground; g.fillRect(-along / 2 - 1.5, -wide / 2 - 1.5, along + 3, wide + 3); }
  const n = Math.max(3, Math.round(wide / 5)), step = wide / n; g.fillStyle = stripe;
  for (let i = 0; i < n; i++) g.fillRect(-along / 2, -wide / 2 + i * step + step * 0.2, along, step * 0.6);
  g.restore();
}

// The blue crossing sign everybody knows: a white triangle with somebody walking.
export function drawSign(g, x, y, c, size = 1) {
  g.save(); g.translate(x, y); g.scale(size, size); g.lineJoin = g.lineCap = 'round';
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 4; g.shadowOffsetY = 1.5; g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(-14, -14, 28, 28, 6); g.fill(); g.shadowColor = 'transparent';
  g.fillStyle = '#1c5fd8'; g.beginPath(); g.roundRect(-12, -12, 24, 24, 4); g.fill();
  g.fillStyle = g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; const tri = new Path2D('M0 -9L9.4 8H-9.4z'); g.fill(tri); g.stroke(tri);
  g.fillStyle = g.strokeStyle = '#1c222b'; g.lineWidth = 1.7; g.fill(new Path2D(disc(1.6, 0.4, -3.6))); g.stroke(new Path2D('M0.2 -1.2L-0.2 2.4L-2.6 6.4M-0.2 2.4L2.6 6.4M-3 1L0.2 -0.9L3 1')); g.restore();
}

// The same drawings as bare outlines, to print and colour in. Only eyes and other small dark spots are filled.
export function drawOutline(g, kind, x, y, size) {
  const d = ICONS[kind] || ICONS.shop; g.save(); g.translate(x, y); g.scale(size / 32, size / 32); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#000000';
  const shape = new Path2D(d.shape); g.lineWidth = 6; g.save(); g.strokeStyle = '#ffffff'; g.stroke(shape); g.restore(); g.lineWidth = 2.4; g.stroke(shape); g.fillStyle = '#ffffff'; g.fill(shape);
  for (const [path, how, role] of d.parts) { const p = new Path2D(path); if (how !== 'fill') { g.lineWidth = Math.min(1.6, how); g.stroke(p); } else if (role === 'ink') { g.fillStyle = '#000000'; g.fill(p); } else { g.fillStyle = '#ffffff'; g.fill(p); g.lineWidth = 1; g.stroke(p); } }
  g.restore();
}
