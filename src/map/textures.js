// Small repeating patterns: pencil on paper for what lies beyond, soft wool for the rug.
// They are made once per colour set and always start at the front door, so they stay put while the map moves.
import { chance } from './ground.js';
import { fade } from './palette.js';

function tile(size, dpr, draw) {
  const el = document.createElement('canvas'); el.width = el.height = Math.round(size * dpr);
  const g = el.getContext('2d'); g.scale(el.width / size, el.width / size); g.lineCap = 'round'; draw(g, size);
  return { el, size };
}
// Draws the same thing on the other side of the tile too, so no seam shows.
const wrapped = (g, size, reach, x, y, draw) => { for (const dx of [0, -size, size]) for (const dy of [0, -size, size]) if (x + dx > -reach && x + dx < size + reach && y + dy > -reach && y + dy < size + reach) { g.save(); g.translate(x + dx, y + dy); draw(); g.restore(); } };

export function texturesOf(c, dpr) {
  const tufts = (light, dark, n, len) => tile(72, dpr, (g, size) => {
    g.lineWidth = 1.1;
    for (let i = 0; i < n; i++) { const x = chance(i, 1) * size, y = chance(i, 2) * size, a = -1.2 + chance(i, 3) * 1.1; g.strokeStyle = i % 2 ? light : dark; wrapped(g, size, len, x, y, () => { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * len, Math.sin(a) * len); g.stroke(); }); }
  });
  return {
    wool: tufts(fade(c.dark ? c.rugStreet : '#ffffff', c.dark ? 0.035 : 0.17), fade(c.rugEdge, c.dark ? 0.03 : 0.1), 150, 3.6),
    // a pencil does not press evenly
    pencil: tile(96, dpr, (g, size) => { g.fillStyle = c.line; g.fillRect(0, 0, size, size); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${0.2 + 0.6 * chance(i, 5)})`; g.fillRect(chance(i, 6) * size, chance(i, 7) * size, 1.1, 1.1); } }),
    hatch: tile(9, dpr, (g, size) => { g.strokeStyle = fade(c.line, c.dark ? 0.55 : 0.6); g.lineWidth = 0.8; g.beginPath(); for (const k of [-1, 0, 1]) { g.moveTo(k * size - 2, size + 2); g.lineTo((k + 1) * size + 2, -2); } g.stroke(); }),
    ripple: tile(26, dpr, (g) => { g.strokeStyle = fade(c.line, 0.75); g.lineWidth = 0.9; g.beginPath(); for (const [x, y] of [[2, 7], [15, 20]]) { g.moveTo(x, y); g.quadraticCurveTo(x + 2.5, y - 3, x + 5, y); g.quadraticCurveTo(x + 7.5, y + 3, x + 10, y); } g.stroke(); }),
    waves: tile(34, dpr, (g) => { g.strokeStyle = fade('#ffffff', c.dark ? 0.16 : 0.6); g.lineWidth = 1.4; g.beginPath(); for (const [x, y] of [[3, 9], [20, 26]]) { g.moveTo(x, y); g.quadraticCurveTo(x + 3, y - 3.5, x + 6, y); g.quadraticCurveTo(x + 9, y + 3.5, x + 12, y); } g.stroke(); }),
  };
}

// A pattern for a canvas whose unit is one metre, at `s` pixels per metre.
export function patternFor(ctx, texture, s) {
  const p = ctx.createPattern(texture.el, 'repeat'), k = texture.size / texture.el.width / s;
  p.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]));
  return p;
}
