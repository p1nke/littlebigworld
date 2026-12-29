// The child's world as a colouring page: one A4 sheet, black lines on white, with a box to tick for every place.
// It shows the home, because it is made for the family's own wall. The page says so next to the button.
import { t, lang as current } from '../i18n/index.js';
import { shapeOf } from '../map/shape.js';
import { sceneOf, dressOf } from '../map/paint.js';
import { layoutOf, TEXT } from '../map/names.js';
import { offsetLine, widthOf } from '../map/roads.js';
import { drawOutline, drawZebra } from '../map/icons.js';
import { listPlaces } from '../ui/model.js';

const LONG = 2338, SHORT = 1654, EDGE = 84, R = 3;      // A4 at 200 dots an inch; R = page dots for one dot on the map's own scale
const FONT = "Andika, system-ui, sans-serif", ROWS = 9;

// Named places first within each kind; shops and toilets are no destination for a colouring page unless there is little else.
export function playPlaces(places, most = ROWS) {
  const rows = listPlaces(places, 'inside'), fun = rows.filter((r) => !/shop|toilets/.test(r.place.kind)), picked = [], count = {};
  const fits = (r, n) => { const k = r.place.kind; if ((count[k] || 0) >= n) return false; count[k] = (count[k] || 0) + 1; return true; };
  for (const n of [2, 9]) for (const r of n === 2 ? fun : [...fun, ...rows.filter((x) => !fun.includes(x))]) if (picked.length < most && !picked.includes(r) && fits(r, n)) picked.push(r);
  return rows.filter((r) => picked.includes(r));
}

export async function makePlayMap(world, { osm = null, lang = current() } = {}) {
  await Promise.all([document.fonts?.load('700 20px Andika'), document.fonts?.load('400 20px Andika')]).catch(() => {});
  const shape = world.ok && world.streets.length ? shapeOf(world) : null; if (!shape) return null;
  const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const r of shape.rings) for (const [x, y] of r) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], -y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], -y); }
  const wide = (b[2] - b[0]) / (b[3] - b[1]) > 1.2, W = wide ? LONG : SHORT, H = wide ? SHORT : LONG, say = (k, v) => t('share.play.' + k, v, lang);
  const el = document.createElement('canvas'); el.width = W; el.height = H; const g = el.getContext('2d', { alpha: false }); g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  const wanted = playPlaces(world.places, ROWS + 4), across = wide ? 1 : 3, lines = Math.ceil(Math.min(ROWS, wanted.length) / across);
  heading(g, W, say);
  const box = wide ? [EDGE, 236, W - 2 * EDGE - 610, H - 236 - EDGE - 30] : [EDGE, 236, W - 2 * EDGE, H - 236 - (lines * 104 + 308)];
  const { rows, crosses } = map(g, box, world, osm, shape, b, say, wanted, lang);
  if (wide) list(g, rows, W - EDGE - 560, 280, 560, 1, say, lang, crosses); else list(g, rows, EDGE, box[1] + box[3] + 74, W - 2 * EDGE, across, say, lang, crosses);
  g.font = `400 24px ${FONT}`; g.textAlign = 'right'; g.fillStyle = '#444444'; g.fillText(t('map.credit', {}, lang), W - EDGE, H - 44);
  el.words = { alt: say('alt') }; return el;
}

function heading(g, W, say) {
  g.fillStyle = '#000000'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.font = `700 92px ${FONT}`; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = '#000000';
  g.strokeText(say('title'), EDGE, 158); g.fillStyle = '#ffffff'; g.fillText(say('title'), EDGE, 158);      // hollow letters, to colour in as well
  const x = EDGE + g.measureText(say('title')).width + 70; g.fillStyle = '#000000'; g.font = `400 32px ${FONT}`;
  g.fillText(say('owner'), x, 96); g.lineWidth = 3; g.setLineDash([2, 9]); g.lineCap = 'round'; g.beginPath(); g.moveTo(x, 164); g.lineTo(W - EDGE, 164); g.stroke(); g.setLineDash([]);
}

function map(g, [X, Y, W, H], world, osm, shape, b, say, wanted, lang) {
  const S = Math.min(4.2, (W - 130) / (b[2] - b[0]), (H - 130) / (b[3] - b[1])), s = S / R, scene = sceneOf(osm, world.net), dress = dressOf(scene, world, shape);
  const cx = X + W / 2 - ((b[0] + b[2]) / 2) * S, cy = Y + H / 2 - ((b[1] + b[3]) / 2) * S, line = (l, p = new Path2D()) => { l.forEach(([x, y], i) => (i ? p.lineTo(x * S, -y * S) : p.moveTo(x * S, -y * S))); return p; };
  const all = (ways) => { const p = new Path2D(); for (const w of ways) line(w.line, p); return p; }, area = (rings) => { const p = new Path2D(); for (const r of rings) { line(r, p); p.closePath(); } return p; };
  const pen = (p, colour, width, dash = []) => { g.strokeStyle = colour; g.lineWidth = width; g.setLineDash(dash); g.stroke(p); g.setLineDash([]); };
  g.save(); const frame = new Path2D(); frame.roundRect(X, Y, W, H, 40); g.save(); g.clip(frame); g.translate(cx, cy); g.lineJoin = g.lineCap = 'round';
  const slow = world.net.ways.filter((w) => w.cls === 'slow'), fast = world.net.ways.filter((w) => w.cls === 'fast' || w.cls === 'motorway'), rail = world.net.ways.filter((w) => w.cls === 'rail'), look = (w) => (w.path ? 'path' : /service|living/.test(w.highway) ? 'lane' : 'street');
  // beyond: thin and pale, so that it is clear where the page to colour ends
  pen(all(slow.filter((w) => !w.path)), '#d2d2d2', 3);

  // inside: everything is an outline
  const rim = area(shape.rings); g.save(); g.clip(rim, 'evenodd'); g.fillStyle = '#ffffff'; g.fillRect(-cx, -cy, X + W + 10, Y + H + 10);
  for (const a of scene.ground.areas) {
    if (/grass|square/.test(a.kind)) continue; const p = area(a.rings); pen(p, '#6a6a6a', 3, a.kind === 'school' ? [4, 12] : []);
    if (a.kind === 'water') { g.save(); g.clip(p, 'evenodd'); const w = new Path2D(); for (let y = a.box[1]; y < a.box[3]; y += 34 / S) for (let x = a.box[0]; x < a.box[2]; x += 66 / S) { const px = x * S, py = -y * S; w.moveTo(px, py); w.quadraticCurveTo(px + 10, py - 9, px + 20, py); w.quadraticCurveTo(px + 30, py + 9, px + 40, py); } pen(w, '#8a8a8a', 2.5); g.restore(); }
  }
  for (const r of scene.ground.rivers) { const w = Math.max(9, r.width * S), p = line(r.line); pen(p, '#6a6a6a', w + 6); pen(p, '#ffffff', w); }
  let last = []; const trees = new Path2D(); for (const q of scene.trees) { const x = q.x * S, y = -q.y * S; if (last.some(([a, c]) => Math.abs(a - x) < 46 && Math.abs(c - y) < 46)) continue; last.push([x, y]); trees.moveTo(x + 13, y); trees.arc(x, y, 13, 0, 7); trees.moveTo(x, y + 13); trees.lineTo(x, y + 25); }
  g.fillStyle = '#ffffff'; g.fill(trees); pen(trees, '#6a6a6a', 3);
  pen(all(slow.filter((w) => w.path)), '#808080', 3, [3, 10]);
  for (const kind of ['lane', 'street']) pen(all(slow.filter((w) => !w.path && look(w) === kind)), '#000000', widthOf(kind, s) * R + 7);
  for (const kind of ['lane', 'street']) pen(all(slow.filter((w) => !w.path && look(w) === kind)), '#ffffff', widthOf(kind, s) * R);
  pen(rim, '#000000', 14); g.restore();

  // what ends the world: tracks, and fast roads in grey with STOP signs along them
  pen(all(rail), '#777777', 4); g.lineCap = 'butt'; pen(all(rail), '#777777', 18, [4, 16]); g.lineCap = 'round';
  const wide = widthOf('fast', s) * R, roads = new Path2D(), pale = new Path2D();
  for (const w of fast) for (let i = 1; i < w.line.length; i++) { const a = w.line[i - 1], b = w.line[i], near = dress.farFrom((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) < 30; line([a, b], near ? roads : pale); }
  pen(pale, '#d2d2d2', wide * 0.6); g.save(); g.clip(rim, 'evenodd'); pen(rim, '#000000', 14); g.restore(); pen(roads, '#000000', wide + 8); pen(roads, '#c4c4c4', wide); g.lineCap = 'butt'; const middle = new Path2D(); for (const w of fast) { let on = false; for (let i = 1; i < w.line.length; i++) { const a = w.line[i - 1], b = w.line[i]; if (dress.farFrom((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) >= 30) { on = false; continue; } if (!on) middle.moveTo(a[0] * S, -a[1] * S); middle.lineTo(b[0] * S, -b[1] * S); on = true; } } pen(middle, '#ffffff', 4, [16, 18]); g.lineCap = 'round';
  for (const z of dress.crossings) drawZebra(g, z.x * S, -z.y * S, z.heading, wide + 6, '#ffffff', '#000000', 26);

  const measure = (text, style) => { g.font = `${TEXT[style].bold ? 700 : 400} ${TEXT[style].size}px ${FONT}`; return g.measureText(text).width; };
  const mine = { ...world, crossings: [], places: wanted.map((r) => r.place) }, h = [-cx / R, -cy / R, (X + W - cx) / R, (Y + H - cy) / R];
  const plan = layoutOf({ s, world: mine, scene, dress, measure, words: (k) => t('places.one.' + k, {}, lang), box: h, signs: false });
  // only places that found room on the map get a line in the list, so every number can be found
  const rows = wanted.filter((r) => plan.marks.some((m) => m.place.id === r.place.id)).slice(0, ROWS); plan.marks = plan.marks.filter((m) => rows.some((r) => r.place.id === m.place.id));
  const whole = ([x, y]) => x > h[0] + 8 && x < h[2] - 8 && y > h[1] + 8 && y < h[3] - 8; plan.streets = plan.streets.filter((n) => (n.inside || n.heavy) && whole(n.pts[0]) && whole(n.pts.at(-1)));
  const onRoad = (x, y) => { g.lineWidth = wide + 40; return g.isPointInStroke(roads, x + cx, y + cy); };
  names(g, plan.streets); stops(g, dress.stops, S, wide, plan, say, world.home, onRoad, dress.crossings);
  for (const m of plan.marks) { const z = Math.max(m.size || 21, 24) * R * 0.92, i = rows.findIndex((r) => r.place.id === m.place.id); drawOutline(g, m.place.kind, m.x * R, m.y * R, z); badge(g, m.x * R + z * 0.42, m.y * R - z * 0.42, i + 1); }
  home(g, world.home.x * S, -world.home.y * S, say('home')); g.restore();
  g.lineWidth = 6; g.strokeStyle = '#000000'; g.stroke(frame); g.restore();
  return { rows, crosses: dress.crossings.length > 0 };
}

function names(g, streets) {
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const n of streets) {
    const a = n.pts[0], b = n.pts.at(-1), m = n.pts[n.pts.length >> 1]; g.save(); g.translate(m[0] * R, m[1] * R); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
    g.font = `${n.heavy ? 700 : 400} ${TEXT[n.style].size * R * 0.86}px ${FONT}`; g.strokeStyle = n.heavy ? '#c4c4c4' : '#ffffff'; g.lineWidth = n.heavy ? 9 : 13; g.strokeText(n.name, 0, 0); g.fillStyle = '#000000'; g.fillText(n.name, 0, 0); g.restore();
  }
}
// An eight-sided sign every so often, on the child's side of the road, where nothing else is.
function stops(g, list, S, wide, plan, say, door, onRoad, crossings) {
  const r = 32, taken = [...plan.marks.map((m) => [m.x * R, m.y * R, 80]), ...plan.streets.flatMap((n) => n.pts.map(([x, y]) => [x * R, y * R, 46])), [door.x * S, -door.y * S, 110], ...crossings.map((z) => [z.x * S, -z.y * S, 70])];
  for (const l of list) {
    const o = offsetLine(l, (wide / 2 + r + 6) / S); let gone = 270;
    for (let i = 1; i < o.length; i++) { const [ax, ay] = o[i - 1], [bx, by] = o[i], d = Math.hypot(bx - ax, by - ay) * S; for (let q = 0; q < d; q += 24) { gone += 24; if (gone < 330) continue; const x = (ax + ((bx - ax) * q) / d) * S, y = -(ay + ((by - ay) * q) / d) * S; if (taken.some(([a, c, m]) => Math.hypot(a - x, c - y) < m + r * 0.4) || onRoad(x, y)) continue; taken.push([x, y, 260]); gone = 0; sign(g, x, y, r, say('stop')); } }
  }
}
function sign(g, x, y, r, word) {
  g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; g[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(a), y + r * Math.sin(a)); } g.closePath();
  g.fillStyle = '#ffffff'; g.strokeStyle = '#000000'; g.lineWidth = 5; g.fill(); g.stroke(); g.fillStyle = '#000000'; g.textAlign = 'center'; g.textBaseline = 'middle'; let z = 21; do g.font = `700 ${z}px ${FONT}`; while (g.measureText(word).width > r * 1.65 && z-- > 9); g.fillText(word, x, y + 1);
}
function home(g, x, y, word) {
  g.save(); g.translate(x, y); g.scale(3.6, 3.6); g.lineJoin = 'round'; const house = new Path2D('M0 -13L13 -1.5H9.5V11H-9.5V-1.5H-13z'), more = new Path2D('M-3 11V4.6C-3 1 3 1 3 4.6V11M-6.6 0.5H-3.2V4H-6.6zM3.4 0.5H6.8V4H3.4zM5 -8.4V-12H8V-5.8');
  g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.stroke(house); g.fillStyle = '#ffffff'; g.fill(house); g.strokeStyle = '#000000'; g.lineWidth = 1.8; g.stroke(house); g.lineWidth = 1.1; g.stroke(more); g.restore();
  g.font = `700 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = '#ffffff'; g.lineWidth = 12; g.strokeText(word, x, y + 62); g.fillStyle = '#000000'; g.fillText(word, x, y + 62);
}
function badge(g, x, y, n) { if (!n) return; g.beginPath(); g.arc(x, y, 19, 0, 7); g.fillStyle = '#000000'; g.fill(); g.fillStyle = '#ffffff'; g.font = `700 25px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x, y + 1); }

function list(g, rows, x, y, w, across, say, lang, crosses) {
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#000000'; g.font = `700 ${across === 1 ? 32 : 38}px ${FONT}`; const title = wrapped(g, say('legend'), w); title.forEach((l, i) => g.fillText(l, x, y + i * 42)); y += (title.length - 1) * 42 + 34;
  const each = w / across, tall = 104;
  rows.forEach((r, i) => {
    const a = x + (i % across) * each, b = y + Math.floor(i / across) * tall, p = r.place; g.strokeStyle = '#000000'; g.lineWidth = 4; g.strokeRect(a + 2, b + 20, 44, 44); drawOutline(g, p.kind, a + 98, b + 42, 66); badge(g, a + 126, b + 16, i + 1);
    const words = p.name || (r.n > 1 ? t(`places.count.${p.kind}`, { n: r.n }, lang) : t(`places.one.${p.kind}`, {}, lang)); g.font = `400 28px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#000000';
    const l = wrapped(g, words, each - 160, 2); l.forEach((v, k) => g.fillText(v, a + 146, b + 43 + (k - (l.length - 1) / 2) * 32));
  });
  let end = y + Math.ceil(rows.length / across) * tall + 34; g.textBaseline = 'alphabetic'; g.font = `400 28px ${FONT}`;
  for (const k of ['stopNote', crosses && 'crossNote', 'draw']) if (k) { for (const l of wrapped(g, say(k), w)) { g.fillText(l, x, end); end += 38; } if (across === 1) end += 16; }
}
export function wrapped(g, text, w, most = 4) {
  const out = ['']; for (const word of text.split(' ')) { const l = out.at(-1), next = l ? l + ' ' + word : word; if (l && g.measureText(next).width > w) out.push(word); else out[out.length - 1] = next; }
  if (out.length > most) { out.length = most; let l = out[most - 1]; while (l && g.measureText(l + '…').width > w) l = l.slice(0, -1); out[most - 1] = l + '…'; } return out;
}
