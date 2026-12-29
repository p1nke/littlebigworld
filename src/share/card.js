// The pictures. The child's world lies on pale paper like a cut-out piece of play rug, tarmac where a fast road stops it.
import { t, lang as current } from '../i18n/index.js';
import { shapeOf } from '../map/shape.js';
import { stopLines, headingOf } from '../map/roads.js';
import { readPalette, mix, fade } from '../map/palette.js';
import { placeSprite, drawHome, drawZebra } from '../map/icons.js';
import { opensList, PITCH_HA } from '../ui/model.js';
import { cardFacts } from './facts.js';
import { cornerOf, gainOf } from './corner.js';

const W = 1080, FONT = "Andika, ui-rounded, system-ui, 'Segoe UI', Roboto, sans-serif";
const ORDER = ['kindergarten', 'primary', 'playground', 'library', 'school', 'ice_cream', 'park', 'water_play', 'pitch'];

export async function makeCard(world, { map = null, lang = current(), theme = 'light', square = false, showStreets = false, showHome = false } = {}) {
  const f = cardFacts(world, { showStreets, showHome }); if (!f) return null;
  const { el, g, c } = await sheet(square ? 1080 : 1350, theme), say = (k, v) => t(k, v, lang), num = (n) => new Intl.NumberFormat(lang).format(n);
  const box = square ? { x: 50, y: 44, w: 980, h: 570 } : { x: 50, y: 60, w: 980, h: 760 }, top = square ? 662 : 880;
  let s = 0;
  if (f.kind === 'home' && map?.toCanvas) { const h = top - 30; g.drawImage(map.toCanvas({ width: W, height: h, labels: true, home: true, theme, credit: false }), 0, 0, W, h); }
  else if (f.kind === 'drawing') drawing(g, c, box);
  else s = drawWorld(g, c, f.world, box, { streets: f.streets, turn: !f.streets, home: f.kind === 'home', floor: top - 24 });

  const about = say('share.card.about', { n: num(f.pitches) }), body = [`app.share.${f.share}`, ''].filter(Boolean).map((k) => say(k));
  let y = top + (square ? 62 : 76);
  y = headline(g, c, about, num(f.pitches), 60, y, square ? 104 : 128, square ? 50 : 60);
  if (s) pitchToScale(g, c, s, y - (square ? 104 : 128), say('share.card.pitch'));
  const held = f.held === null ? '' : f.roads?.length ? say('share.card.heldBy', { roads: listOf(f.roads, lang) }) : f.held ? say('share.card.held', { n: f.held }) : say('share.card.free');
  y = text(g, body[0], 60, y + (square ? 52 : 62), 960, { size: square ? 32 : 36, bold: true, colour: c.pageInk, most: 2 });
  if (held) y = text(g, held, 60, y + 4, 960, { size: square ? 28 : 31, colour: c.stop, bold: true, most: 2 });
  text(g, say(`share.card.rule.${f.rule}`, { metres: num(f.limitM) }), 60, y + 4, 960, { size: square ? 24 : 27, colour: c.ink, most: 2 });
  foot(g, c, el.height, say('share.name'), say(f.note), say('map.credit'));
  el.words = { alt: [about, body[0], held, say(f.note)].filter(Boolean).join(' '), note: say(f.note), private: say(f.warn), kind: f.kind };
  el.png = new Promise((ok) => el.toBlob(ok, 'image/png'));      // ready before the tap: phones allow sending only right after one
  return el;
}

// Today, and with one crossing. Both walks start at the street corner itself, so the picture says nothing about who asked for it.
export async function makeChangeCard(world, crossing, { lang = current(), theme = 'light', square = false, wide = null } = {}) {
  const s = cornerOf(world, crossing); if (!s || (s.gain <= 0 && !s.opens.length)) return null;      // nothing to show
  const { el, g, c } = await sheet(square ? 1080 : 1350, theme), say = (k, v) => t(k, v, lang), num = (n) => new Intl.NumberFormat(lang).format(n), H = el.height;
  let y = text(g, say('share.change.title'), 60, square ? 84 : 98, 960, { size: square ? 46 : 54, bold: true, colour: c.pageInk, most: 2 });
  y = text(g, [s.name, s.corner].filter(Boolean).join(' / '), 60, y + 2, 960, { size: 34, bold: true, colour: c.stop, most: 1 });
  const rows = opensList(s.opens.filter((p) => ORDER.includes(p.kind))), top = y - 10, h = square ? 520 : 680, wide2 = 470;
  const view = fit(shapeOf(s.after).rings, { x: 0, y: 0, w: wide2 - 40, h: h - 40 }, 0);
  [['now', s.before, 60], ['then', s.after, 550]].forEach(([k, w, x]) => {
    g.save(); g.beginPath(); g.roundRect(x, top, wide2, h, 28); g.fillStyle = mix(c.beyond, c.page, c.dark ? 0 : 0.35); g.fill(); g.clip();
    drawWorld(g, c, w, { x: x + 20, y: top + 20, w: wide2 - 40, h: h - 40 }, { streets: true, small: true, ghost: false, view: { ...view, ox: view.ox + x + 20, oy: view.oy + top + 20 }, crossing: s, built: k === 'then', fresh: k === 'then' ? s.opens : [] });
    g.restore();
    text(g, say(`share.change.${k}`), x, top + h + 44, wide2, { size: 32, bold: true, colour: k === 'then' ? c.fresh : c.ink, most: 1 });
    text(g, say('share.change.pitches', { n: Math.round(w.hectares / PITCH_HA) }).replace(/^\d+/, (d) => num(+d)), x, top + h + 88, wide2, { size: 38, bold: true, colour: c.pageInk, most: 1 });
  });
  y = top + h + (square ? 138 : 150);
  const gain = gainOf(world, s, wide), room = square ? 2 : 4;
  if (gain?.km >= 0.1) y = text(g, say('share.change.gain', { km: num(gain.km) }), 60, y, 960, { size: 29, bold: true, colour: c.pageInk, most: 2 });
  if (rows.length) {
    const names = rows.map((r) => (r.name ? r.name : t(`places.count.${r.kind}`, { n: r.n }, lang))), shown = names.slice(0, room), rest = names.length - shown.length;
    y = text(g, say('share.change.opens'), 60, y + 2, 960, { size: 27, colour: c.ink, most: 1 });
    y = text(g, [...shown, rest > 0 && say('share.change.more', { n: rest })].filter(Boolean).join(' · '), 60, y, 960, { size: 29, bold: true, colour: c.pageInk, most: square ? 1 : 3 });
  }
  if (!square) text(g, say('share.change.rule', { metres: num(world.options.limitM) }), 60, y + 2, 960, { size: 25, colour: c.ink, most: 1 });
  foot(g, c, H, say('share.name'), '', say('map.credit'));
  el.words = { alt: `${say('share.change.title')}. ${s.name}. ${say('share.change.now')}: ${say('share.change.pitches', { n: Math.round(s.before.hectares / PITCH_HA) })}. ${say('share.change.then')}: ${say('share.change.pitches', { n: Math.round(s.after.hectares / PITCH_HA) })}.` };
  el.png = new Promise((ok) => el.toBlob(ok, 'image/png'));      // ready before the tap: phones allow sending only right after one
  return el;
}

async function sheet(height, theme) {
  await Promise.race([Promise.all([400, 700].map((w) => document.fonts?.load(`${w} 40px Andika`))).catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]);
  const el = document.createElement('canvas'); el.width = W; el.height = height;
  const g = el.getContext('2d'), c = readPalette(document.documentElement, theme); c.page = c.dark ? '#0d1015' : '#ffffff'; c.pageInk = c.dark ? '#eef2f5' : '#1c222b';
  g.fillStyle = mix(c.beyond, c.page, c.dark ? 0 : 0.35); g.fillRect(0, 0, W, height); g.lineJoin = g.lineCap = 'round';
  return { el, g, c };
}

// How the shape fills its box: turned to fit best, or north up. The turn comes from the shape alone.
export function fit(rings, box, turn) {
  let best = null; const pts = rings.flat();
  for (let a = 0; a < (turn ? 180 : 1); a += 10) {
    const co = Math.cos((a * Math.PI) / 180), si = Math.sin((a * Math.PI) / 180); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { const u = x * co - y * si, v = -(x * si + y * co); if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
    const s = Math.min(box.w / (x1 - x0), box.h / (y1 - y0), 1.2); if (!best || s > best.s * 1.0001) best = { s, co, si, ox: box.x + box.w / 2 - (s * (x0 + x1)) / 2, oy: box.y + box.h / 2 - (s * (y0 + y1)) / 2 };
  }
  return best;
}

function drawWorld(g, c, world, box, { streets = false, turn = false, home = false, small = false, ghost = true, view = null, crossing = null, built = false, fresh = [], floor = 0 } = {}) {
  const shape = shapeOf(world), rings = shape.rings, all = ghost && world.share < 0.97 ? shapeOf({ streets: possibleStreets(world), net: { barriers: [] } }).rings : null;
  const v = view || fit(rings, box, turn), at = (x, y) => [v.ox + v.s * (x * v.co - y * v.si), v.oy - v.s * (x * v.si + y * v.co)], k = small ? 0.6 : 1;
  const area = (list) => { const p = new Path2D(); for (const r of list) { r.forEach(([x, y], i) => (i ? p.lineTo(...at(x, y)) : p.moveTo(...at(x, y)))); p.closePath(); } return p; };
  const lines = (list) => { const p = new Path2D(); for (const l of list) l.forEach(([x, y], i) => (i ? p.lineTo(...at(x, y)) : p.moveTo(...at(x, y)))); return p; };
  g.save(); if (floor) { g.beginPath(); g.rect(0, 0, W, floor); g.clip(); }          // the pale world beyond stays out of the words
  if (all) pencil(g, c, area(all));
  if (streets) { const of = (cls) => lines(world.net.ways.filter((w) => w.cls === cls && !w.path).map((w) => w.line)); stroke(g, of('slow'), c.street, 5 * k); if (!c.dark) stroke(g, of('slow'), c.line, 1 * k); stroke(g, of('fast'), c.road, 11 * k); stroke(g, of('motorway'), c.road, 16 * k); }
  g.restore();
  const p = area(rings); rug(g, c, p, k);
  if (streets) { g.save(); g.clip(p); const q = lines(world.streets.map((s) => [[s.ax, s.ay], [s.bx, s.by]])); stroke(g, q, c.rugKerb, 9 * k); stroke(g, q, c.rugStreet, 6 * k); g.restore(); }
  tarmac(g, c, lines(stopLines(world.walls, 30)), k);
  const marks = (world.places || []).filter((q) => q.status === 'inside' && ORDER.includes(q.kind) && shape.contains(q.x, q.y) && (!small || fresh.some((o) => o.id === q.id))).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.x - b.x), taken = [], size = small ? 40 : 58;
  if (crossing) taken.push(at(crossing.x, crossing.y));
  for (const m of marks) {
    const [x, y] = at(m.x, m.y); if (taken.length > (small ? 10 : 16) || taken.some(([a, b]) => Math.hypot(a - x, b - y) < size * 1.15)) continue;
    taken.push([x, y]); const e = placeSprite(m.kind, 'inside', size, 1, c); g.drawImage(e, x - e.size / 2, y - e.size / 2, e.size, e.size);
  }
  if (crossing) mark(g, c, at(crossing.x, crossing.y), headingOf(world.net, crossing.road), built);
  if (home) { const [x, y] = at(world.home.x, world.home.y); drawHome(g, x, y, c, 2.4); }
  return v.s;
}

function possibleStreets({ net, distIfSafe: d }) {
  const s = net.segments, out = [];
  for (let i = 0; i < s.a.length; i++) if (d[s.a[i]] < Infinity && d[s.b[i]] < Infinity) out.push({ ax: net.x[s.a[i]], ay: net.y[s.a[i]], bx: net.x[s.b[i]], by: net.y[s.b[i]], da: d[s.a[i]], db: d[s.b[i]], side: 0 });
  return out;
}

const stroke = (g, p, colour, width, dash = []) => { g.setLineDash(dash); g.strokeStyle = colour; g.lineWidth = width; g.stroke(p); g.setLineDash([]); };
function pencil(g, c, p) { g.fillStyle = c.dark ? mix(c.beyond, '#ffffff', 0.04) : '#ffffff'; g.fill(p, 'evenodd'); stroke(g, p, c.line, 4, [3, 12]); }
function rug(g, c, p, k = 1) {
  g.save(); g.shadowColor = c.dark ? 'rgba(0,0,0,.7)' : 'rgba(30,50,30,.32)'; g.shadowBlur = 34 * k; g.shadowOffsetY = 12 * k; g.fillStyle = c.rug; g.fill(p, 'evenodd'); g.restore();
  g.save(); g.clip(p, 'evenodd');
  stroke(g, p, c.dark ? c.rugKerb : c.rugHalo, 40 * k, [15 * k, 13 * k]); stroke(g, p, c.rug, 33 * k);                          // a row of stitches, a little way in
  g.strokeStyle = fade(c.dark ? '#ffffff' : c.rugTree, c.dark ? 0.05 : 0.13); g.lineWidth = 2 * k; g.beginPath();
  const step = 9 * k; for (let y = 0; y < g.canvas.height; y += step) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke();      // woven rows
  stroke(g, p, c.rugEdge, 13 * k); g.restore();
}
function tarmac(g, c, p, k = 1) { g.save(); g.lineCap = 'butt'; stroke(g, p, c.dark ? c.tarmacEdge : c.tarmac, 30 * k); if (c.dark) stroke(g, p, c.tarmac, 26 * k); stroke(g, p, c.tarmacLine, 3.5 * k, [18 * k, 14 * k]); g.restore(); }
function mark(g, c, [x, y], heading, built) {
  g.save(); g.fillStyle = built ? c.fresh : c.stop; g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 29, 0, Math.PI * 2); g.fill(); g.stroke();
  g.strokeStyle = g.fillStyle = '#ffffff'; if (built) { g.translate(x, y); g.rotate(-heading); for (const d of [-13, -4.5, 4, 12.5]) g.fillRect(d - 2.5, -13, 5, 26); } else g.fillRect(x - 15, y - 4, 30, 8);
  g.restore();
}

// Not a map of anywhere: one fixed play rug for homes whose real shape would say too much.
function drawing(g, c, box) {
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2, r = box.h * 0.45, p = new Path2D(), road = new Path2D();
  for (let i = 0; i <= 120; i++) { const a = (i / 120) * Math.PI * 2, d = r * (1 + 0.1 * Math.sin(3 * a + 0.6) + 0.05 * Math.sin(5 * a)); p.lineTo(cx + d * 1.28 * Math.cos(a), cy + d * Math.sin(a) * 0.92); }
  p.closePath(); rug(g, c, p); g.save(); g.clip(p);
  road.moveTo(cx - 1.6 * r, cy + 0.12 * r); road.bezierCurveTo(cx - 0.6 * r, cy + 0.9 * r, cx - 0.3 * r, cy - 0.6 * r, cx + 0.35 * r, cy - 0.12 * r); road.bezierCurveTo(cx + 0.8 * r, cy + 0.2 * r, cx + 0.7 * r, cy + 0.8 * r, cx + 1.6 * r, cy + 0.25 * r);
  stroke(g, road, c.rugKerb, 62); stroke(g, road, c.rugStreet, 54); stroke(g, road, c.rugEdge, 4, [20, 18]); g.restore();
  for (const [kind, x, y, z] of [['kindergarten', -0.72, -0.18, 96], ['playground', 0.02, -0.52, 92], ['park', 0.72, -0.4, 104], ['park', 0.93, -0.14, 80], ['pitch', 0.3, 0.42, 74], ['primary', -0.28, 0.56, 96], ['ice_cream', 0.92, 0.36, 70], ['park', -0.93, 0.44, 84]]) { const e = placeSprite(kind, 'inside', z, 1, c); g.drawImage(e, cx + x * r - e.size / 2, cy + y * r - e.size / 2, e.size, e.size); }
}

// ---- words ----
const listOf = (names, lang) => new Intl.ListFormat(lang, { type: 'conjunction' }).format(names.slice(0, 4));
// Breaks at spaces, and shortens what still does not fit.
export function wrapText(g, words, width, most) {
  const out = ['']; const cut = (s) => { while (s.length > 1 && g.measureText(s + '…').width > width) s = s.slice(0, -1); return s.trimEnd() + '…'; };
  for (const w of words.split(' ')) { const next = out.at(-1) ? out.at(-1) + ' ' + w : w; if (g.measureText(next).width <= width || !out.at(-1)) out[out.length - 1] = next; else out.push(w); }
  if (out.length > most) { const last = out.slice(most - 1).join(' '); out.length = most; out[most - 1] = cut(last); }
  return out.map((l) => (g.measureText(l).width > width ? cut(l) : l));
}
function text(g, words, x, y, width, { size, bold = false, colour, most = 2 }) {
  g.font = `${bold ? 700 : 400} ${size}px ${FONT}`; g.fillStyle = colour; g.textAlign = 'left';
  for (const l of wrapText(g, words, width, most)) { g.fillText(l, x, y); y += size * 1.32; }
  return y;
}
// The whole sentence on one line, with its number much bigger than the rest, wherever the language puts it.
function headline(g, c, sentence, number, x, y, big, small) {
  const i = sentence.indexOf(number), parts = [[sentence.slice(0, i), small], [number, big], [sentence.slice(i + number.length), small]], wide = () => parts.reduce((s, [w, z]) => { g.font = `700 ${z}px ${FONT}`; return s + g.measureText(w).width; }, 0);
  const k = Math.min(1, 800 / wide()); g.textAlign = 'left';
  for (const [w, z] of parts) { g.font = `700 ${z * k}px ${FONT}`; g.fillStyle = z === big ? (c.dark ? c.rugEdge : '#1f7a34') : c.pageInk; g.fillText(w, x, y); x += g.measureText(w).width; }
  return y;
}
function pitchToScale(g, c, s, y, words) {
  const w = 105 * s, h = 68 * s, x = W - 60 - w; g.save(); g.fillStyle = c.rugPitch; g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.fillRect(x, y + 30, w, h); g.strokeRect(x + 3, y + 33, w - 6, h - 6); g.beginPath(); g.moveTo(x + w / 2, y + 33); g.lineTo(x + w / 2, y + 27 + h); g.moveTo(x + w / 2 + h / 6, y + 30 + h / 2); g.arc(x + w / 2, y + 30 + h / 2, h / 6, 0, 7); g.stroke();
  g.font = `400 21px ${FONT}`; g.textAlign = 'right'; g.fillStyle = c.ink; g.fillText(words, W - 60, y + 18); g.restore();
}
function foot(g, c, H, name, note, credit) {
  g.fillStyle = c.line; g.fillRect(60, H - 84, 960, 2); g.textAlign = 'left'; g.font = `700 28px ${FONT}`; g.fillStyle = c.pageInk; g.fillText(name, 60, H - 40);
  const x = 60 + g.measureText(name).width + 26; g.fillStyle = c.ink; g.textAlign = 'right';
  if (note) { g.font = `400 21px ${FONT}`; g.fillText(wrapText(g, note, W - 60 - x, 1)[0], W - 60, H - 51); }
  g.font = `400 18px ${FONT}`; g.fillText(credit, W - 60, H - (note ? 25 : 40));
}
