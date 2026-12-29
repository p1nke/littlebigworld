// Decides what gets a mark and what gets a name, so that nothing sits on top of anything else. The important ones choose first.
// Works in screen pixels counted from the front door, y down, for one zoom level. No canvas here: `measure(text, style)` is handed in.
import { widthOf } from './roads.js';
import { isBig } from './icons.js';

const RANK = ['kindergarten', 'primary', 'playground', 'school', 'library', 'water_play', 'ice_cream', 'park', 'pitch', 'shop', 'toilets'];
export const TEXT = { fast: { size: 12, bold: true }, street: { size: 11.5 }, beyond: { size: 11 }, big: { size: 12.5, bold: true }, place: { size: 11.5 } };

export function createRoom(cell = 40) {
  const cells = new Map(), over = (b, f) => { for (let i = Math.floor(b[0] / cell); i <= Math.floor(b[2] / cell); i++) for (let j = Math.floor(b[1] / cell); j <= Math.floor(b[3] / cell); j++) if (f(i + ':' + j)) return true; return false; };
  return {
    free: (b) => !over(b, (k) => (cells.get(k) || []).some((o) => o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1])),
    take: (b) => { over(b, (k) => { const l = cells.get(k); if (l) l.push(b); else cells.set(k, [b]); }); },
  };
}

// box = the part of the map to write street names on, in pixels
export function layoutOf({ s, world, scene, dress, measure, box, words, home = true, labels = true, signs: wantSigns = true }) {
  const room = createRoom(), around = (x, y, r) => [x - r, y - r, x + r, y + r];
  const marks = [], texts = [], signs = [];
  if (home) room.take(around(world.home.x * s, -world.home.y * s, 19));
  if (wantSigns) for (const c of world.crossings || []) {
    const x = c.x * s, y = -c.y * s, h = dress.headingAt(c.road), reach = widthOf('fast', s) / 2 + 22; room.take(around(x, y, 9));
    const spots = [1, -1].flatMap((q) => [[x + Math.sin(h) * reach * q, y + Math.cos(h) * reach * q], [x + Math.cos(h) * reach * q, y - Math.sin(h) * reach * q]]);
    const at = spots.find(([a, b]) => room.free(around(a, b, 15))) || spots[0];
    room.take(around(at[0], at[1], 15)); signs.push({ crossing: c, x, y, sx: at[0], sy: at[1], heading: h });
  }
  const near = { inside: 0, 'cut-off': 1, far: 2 }, places = [...(world.places || [])].sort((a, b) => near[a.status] + (isBig(a.kind) ? 0 : 3) - near[b.status] - (isBig(b.kind) ? 0 : 3) || RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || (a.metres ?? 1e9) - (b.metres ?? 1e9));
  for (const p of places) {
    const x = p.x * s, y = -p.y * s, far = p.status === 'far', big = isBig(p.kind);
    if (far && s < (big ? 0.45 : 1.1)) continue;
    const sizes = far ? (big ? [s > 0.9 ? 24 : 18] : [18]) : big ? [36, 28, 22] : p.status === 'inside' ? [27, 21] : [24, 19];
    const size = sizes.find((z) => room.free(around(x, y, z * 0.52))) || (big && !far ? sizes.at(-1) : 0);
    if (!size && (far || !room.free(around(x, y, 4)))) continue;
    const r = size ? size * 0.52 : 4; room.take(around(x, y, r)); marks.push({ place: p, x, y, size, r });
  }
  if (!labels) return { marks, texts, signs, streets: [] };
  const write = (list) => { for (const m of list) { const t = labelFor(m, room, measure, words); if (t) texts.push(t); } };
  write(marks.filter((m) => isBig(m.place.kind) && m.place.status !== 'far'));
  const held = new Set((world.walls || []).map((w) => w.name)), streets = [];
  const order = scene.names.map((n) => ({ n, rank: n.cls !== 'slow' ? (held.has(n.name) ? 0 : 2) : n.look === 'path' ? 6 : 4 })).sort((a, b) => a.rank - b.rank || b.n.metres - a.n.metres);
  const place = (from, to) => { for (const { n, rank } of order) if (rank >= from && rank <= to) streetNames(n, { s, box, room, measure, dress, streets }); };
  place(0, 0);
  write(marks.filter((m) => !isBig(m.place.kind) && m.place.status === 'inside' && m.size && m.place.name && s > 0.55));
  place(1, 3);
  write(marks.filter((m) => m.place.status !== 'inside' && !texts.some((t) => t.place === m.place) && m.size && m.place.name && s > 0.8));
  place(4, 6);
  return { marks, texts, signs, streets };
}

export function wrap(text, most = 17) {
  const lines = ['']; for (const w of text.split(/\s+/)) { const l = lines.at(-1); if (l && (l + ' ' + w).length > most) lines.push(w); else lines[lines.length - 1] = l ? l + ' ' + w : w; }
  if (lines.length > 3) { lines.length = 3; lines[2] += '…'; }
  return lines;
}

export function labelFor(m, room, measure, words, forced = false) {
  const p = m.place, style = isBig(p.kind) && p.status !== 'far' ? 'big' : 'place', name = p.name || (isBig(p.kind) || forced ? words(p.kind) : ''); if (!name) return null;
  const lines = wrap(name), w = Math.max(...lines.map((l) => measure(l, style))) + 6, line = TEXT[style].size * 1.18, h = lines.length * line + 2, r = m.r + 2;
  const spots = [[m.x, m.y + r + h / 2, 'center'], [m.x + r + w / 2, m.y, 'left'], [m.x - r - w / 2, m.y, 'right'], [m.x, m.y - r - h / 2, 'center']];
  const box = ([x, y]) => [x - w / 2, y - h / 2, x + w / 2, y + h / 2], at = spots.find((q) => room.free(box(q))) || (forced ? spots[0] : null); if (!at) return null;
  room.take(box(at)); return { place: p, lines, style, x: at[0], y: at[1], w, h, align: at[2], line };
}

// Writes a street's name along the street, again every so often on a long one, where it is straight enough and nothing is in the way.
function streetNames(n, { s, box, room, measure, dress, streets }) {
  const fast = n.cls !== 'slow', style = fast ? 'fast' : 'street', size = TEXT[style].size;
  if (!fast && s < 0.5) return;
  const w = measure(n.name, style) + 4, total = n.metres * s; if (total < w + 10) return;
  const at = []; let sum = 0; for (let i = 0; i < n.line.length; i++) { if (i) sum += Math.hypot(n.line[i][0] - n.line[i - 1][0], n.line[i][1] - n.line[i - 1][1]) * s; at.push(sum); }
  const spot = (d) => { let lo = 1, hi = at.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (at[m] < d) lo = m + 1; else hi = m; } const a = n.line[lo - 1], b = n.line[lo], t = (d - at[lo - 1]) / (at[lo] - at[lo - 1] || 1); return [(a[0] + (b[0] - a[0]) * t) * s, -(a[1] + (b[1] - a[1]) * t) * s]; };
  const times = Math.max(1, Math.floor(total / (fast ? 420 : 560)));
  for (let k = 0; k < times; k++) for (const shift of [0, 0.2, -0.2, 0.36, -0.36]) {
    const mid = ((k + 0.5 + shift) * total) / times, from = mid - w / 2; if (from < 3 || from + w > total - 3) continue;
    const m = spot(mid); if (m[0] < box[0] || m[0] > box[2] || m[1] < box[1] || m[1] > box[3]) break;
    const steps = Math.max(2, Math.ceil(w / 9)), pts = Array.from({ length: steps + 1 }, (_, i) => spot(from + (w * i) / steps));
    if (pts[0][0] > pts.at(-1)[0]) pts.reverse();
    const boxes = pts.map(([x, y]) => [x - size * 0.62, y - size * 0.62, x + size * 0.62, y + size * 0.62]);
    if (bend(pts) > 0.32 || !boxes.every(room.free) || streets.some((o) => o.name === n.name && Math.hypot(o.mid[0] - m[0], o.mid[1] - m[1]) < 260)) continue;
    boxes.forEach(room.take); streets.push({ name: n.name, style, pts, mid: m, look: n.look, heavy: fast && dress.farFrom(m[0] / s, -m[1] / s) < 70, inside: !!dress.shape?.contains(m[0] / s, -m[1] / s) });
    break;
  }
}
// The sharpest turn between neighbouring bits of the line, in radians.
export function bend(pts) { let most = 0; for (let i = 2; i < pts.length; i++) { const a = Math.atan2(pts[i - 1][1] - pts[i - 2][1], pts[i - 1][0] - pts[i - 2][0]), b = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]), t = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); if (t > most) most = t; } return most; }
