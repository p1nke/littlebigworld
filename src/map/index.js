// The map. Draws one child's world on a canvas and turns fingers into questions about roads, places and crossings.
//
// How it stays quick: streets, rug and names are painted once onto a sheet a good deal larger than the screen. Moving the
// map only slides that sheet. A new sheet is painted in small bites between frames and swapped in when it is ready.
// Marks, the walk and the home sit on top and are drawn fresh each frame, so they keep their size while you zoom.
import { t } from '../i18n/index.js';
import { shapeOf } from './shape.js';
import { sceneOf, dressOf, paintSketch, paintRug, paintRoads, paintNames, fontOf } from './paint.js';
import { readPalette, rgb } from './palette.js';
import { texturesOf } from './textures.js';
import { layoutOf, labelFor, createRoom } from './names.js';
import { placeSprite, drawHome, drawSign, drawHat, drawZebra, tintOf } from './icons.js';
import { drawMarks } from './marks.js';
import { drawWalker } from './walker.js';
import { widthOf } from './roads.js';
import { wayAt, markAt, signAt } from './hit.js';
import { listen } from './gestures.js';
import { growthOf } from './grow.js';

export { placeSVG, ICON_KINDS } from './icons.js';
export { readPalette } from './palette.js';

const GROW_MS = 2500, MORE_MS = 1500, MOST = 7, MAX_PIXELS = 15e6, SPARE = 0.3;
const word = (kind) => t('places.one.' + kind);
const drain = (steps) => { for (const _ of steps); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const canvasOf = (w, h) => { const el = document.createElement('canvas'); el.width = Math.max(1, Math.round(w)); el.height = Math.max(1, Math.round(h)); return el; };

export function createMap(element, on = {}) {
  const make = (tag, cls, more = {}) => Object.assign(document.createElement(tag), { className: cls }, more);
  const root = make('div', 'rugmap'), canvas = make('canvas', 'rugmap-canvas', { tabIndex: 0 }), ctx = canvas.getContext('2d', { alpha: false }), help = make('p', 'rugmap-help', { textContent: t('map.how'), id: 'rugmap-' + Math.random().toString(36).slice(2) });
  const foot = make('div', 'rugmap-foot'), scale = make('span', 'rugmap-scale'), credit = make('a', 'rugmap-credit', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener', textContent: t('map.credit'), title: t('map.creditTitle') }), hint = make('div', 'rugmap-hint', { textContent: t('map.fingers') });
  canvas.setAttribute('role', 'application'); canvas.setAttribute('aria-label', t('map.label')); canvas.setAttribute('aria-describedby', help.id); hint.setAttribute('aria-hidden', 'true');
  foot.append(scale, credit); root.append(canvas, help, hint, foot); element.append(root);

  const besideAt = (s) => Math.min(26, widthOf('fast', s) / 2 / s + 5), wantsCalm = matchMedia('(prefers-reduced-motion: reduce)'), night = matchMedia('(prefers-color-scheme: dark)');
  const calm = () => on.reducedMotion ?? wantsCalm.matches;
  let W = 0, H = 0, dpr = 1, family = 'sans-serif', theme = '', chosen = 'auto', colours, textures;
  let world = null, scene = null, dress = null, shape = null, layout = null, layoutAt = 0;
  let cam = { x: 0, y: 0, s: 0.5 }, fitted = 'world', padding = {}, flight = null, slide = null, selection = null, picking = false, aim = false, walker = null, wantSigns = true, marked = null, sites = [], hats = [];
  let sheet = null, job = null, overview = null, growth = null, frame = 0, busy = 0, dirty = true, gone = false;

  // ---- colours and size
  const themeNow = () => { const page = document.documentElement.dataset.theme; return chosen !== 'auto' ? chosen : page === 'dark' || page === 'light' ? page : night.matches ? 'dark' : 'light'; };
  const kits = new Map();
  const kitOf = (name, ratio) => { const k = name + ratio; if (!kits.has(k)) { const c = readPalette(root, name); kits.set(k, { c, tex: texturesOf(c, ratio) }); } return kits.get(k); };
  function dressUp() { theme = themeNow(); root.dataset.rug = theme; ({ c: colours, tex: textures } = kitOf(theme, dpr)); family = getComputedStyle(root).fontFamily || 'sans-serif'; repaint(true); }
  const pen = canvasOf(1, 1).getContext('2d'), widths = new Map();
  const measure = (text, style) => { const k = style + family + text; let w = widths.get(k); if (w === undefined) { pen.font = fontOf(style, family); w = pen.measureText(text).width; widths.set(k, w); } return w; };

  function resize() {
    const r = root.getBoundingClientRect(), ratio = Math.min(3, window.devicePixelRatio || 1); gestures.settle();
    if (!r.width || !r.height || (r.width === W && r.height === H && ratio === dpr)) return;
    W = r.width; H = r.height; dpr = ratio; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (growth) endGrowth();
    if (world && fitted) cam = viewOf(fitted, W, H, padding);
    dressUp(); drawNow();
  }

  // ---- where are we looking? cam = middle of the screen in metres (y down) and pixels per metre
  function boundsOf(which) {
    const b = [Infinity, Infinity, -Infinity, -Infinity], add = (x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], -y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], -y); };
    if (shape) for (const r of shape.rings) for (const [x, y] of r) add(x, y);
    if (which === 'possible' && world?.orderIfSafe) for (const p of world.orderIfSafe) add(world.net.x[p], world.net.y[p]);
    if (b[0] === Infinity) { add(-250, -250); add(250, 250); }
    return b;
  }
  function viewOf(which, w, h, p = {}, b = boundsOf(which)) {
    const room = Math.min(w, h) * 0.05 + 8, l = room + (p.left || 0), r = room + (p.right || 0), u = room + (p.top || 0), d = room + 10 + (p.bottom || 0);
    const s = clamp(Math.min((w - l - r) / (b[2] - b[0]), (h - u - d) / (b[3] - b[1])), 0.05, 2.5);
    return { s, x: (b[0] + b[2]) / 2 + (r - l) / 2 / s, y: (b[1] + b[3]) / 2 + (d - u) / 2 / s };
  }
  const least = () => Math.min(viewOf('possible', W, H).s * 0.6, scene ? Math.min(W, H) / 2 / scene.reach.r : 1);
  function look(next, told = true) {
    const r = scene?.reach || { x: 0, y: 0, r: 1000 }; cam = { s: clamp(next.s, Math.min(least(), cam.s), MOST), x: clamp(next.x, r.x - r.r, r.x + r.r), y: clamp(next.y, -r.y - r.r, -r.y + r.r) };
    if (told && fitted) { fitted = ''; on.onView?.({ atWorld: false }); }
    busy = performance.now(); wake();
  }
  function fly(to, ms = 320) {
    slide = null; if (calm() || !W) { cam = { ...to }; repaint(); return; }
    const from = { ...cam }, t0 = performance.now(); flight = (now) => { const p = Math.min(1, (now - t0) / ms), e = 1 - (1 - p) ** 3, s = from.s * (to.s / from.s) ** e, k = Math.abs(to.s - from.s) < 1e-6 ? e : (1 / from.s - 1 / s) / (1 / from.s - 1 / to.s); cam = { s, x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }; busy = now; if (p === 1) flight = null; }; wake();
  }
  const zoomAt = (f, x, y, dx = 0, dy = 0) => { const s = clamp(cam.s * f, Math.min(least(), cam.s), MOST), mx = cam.x + (x - dx - W / 2) / cam.s, my = cam.y + (y - dy - H / 2) / cam.s; return { s, x: mx - (x - W / 2) / s, y: my - (y - H / 2) / s }; };
  const leave = () => { if (fitted) { fitted = ''; on.onView?.({ atWorld: false }); } };
  // screen pixel → pixels from the front door
  const fromDoor = (x, y) => [x - W / 2 + cam.x * cam.s, y - H / 2 + cam.y * cam.s];

  // ---- sheets
  function sheetFor(view, w, h, spare, ratio) {
    const room = Math.min(ratio, Math.sqrt(MAX_PIXELS / (w * h * (1 + 2 * spare) ** 2))), mx = Math.round(w * spare * room), my = Math.round(h * spare * room), pw = Math.round(w * room) + 2 * mx, ph = Math.round(h * room) + 2 * my;
    return { s: view.s, dpr: room, w: pw, h: ph, x: view.x - pw / 2 / room / view.s, y: view.y - ph / 2 / room / view.s };
  }
  const layoutFor = (v, more = {}) => { const m = 60; return layoutOf({ s: v.s, world: more.world || world, scene, dress, measure, words: word, signs: wantSigns, box: [v.x * v.s - m, v.y * v.s - m, (v.x * v.s) + v.w / v.dpr + m, (v.y * v.s) + v.h / v.dpr + m], ...more }); };
  function* paintSheet(v) {
    const next = canvasOf(v.w, v.h), g = next.getContext('2d', { alpha: false });
    yield* paintSketch(g, v, scene, colours, textures); yield* paintRug(g, v, scene, dress, colours, textures); yield* paintRoads(g, v, scene, dress, colours);
    const plan = layoutFor(v); yield; yield* paintNames(g, v, plan, colours, family);
    sheet = { ...v, el: next }; layout = plan; layoutAt = v.s; dirty = true;
  }
  function* paintOverview() {
    const { x, y, r } = scene.reach, side = 1300, v = { s: side / 2 / r, dpr: 1, w: side, h: side, x: x - r, y: -y - r }, el = canvasOf(side, side), g = el.getContext('2d', { alpha: false });
    yield* paintSketch(g, v, scene, colours, textures); yield* paintRug(g, v, scene, dress, colours, textures); yield* paintRoads(g, v, scene, dress, colours); overview = { ...v, el }; dirty = true;
  }
  // true = the picture itself changed, not only the view
  function repaint(all = false) { if (all) { sheet && (sheet.old = true); overview = null; job = null; } dirty = true; wake(); }
  function sheetFits() {
    if (!sheet || sheet.old || Math.abs(sheet.s / cam.s - 1) > 1e-4) return false;
    const w = W / 2 / cam.s, h = H / 2 / cam.s, spare = 0.08; return cam.x - w * (1 + spare) >= sheet.x && cam.y - h * (1 + spare) >= sheet.y && cam.x + w * (1 + spare) <= sheet.x + sheet.w / sheet.dpr / sheet.s && cam.y + h * (1 + spare) <= sheet.y + sheet.h / sheet.dpr / sheet.s;
  }
  function work(now) {
    if (!world || !W || growth) return false;
    const moving = now - busy < 90, scaled = sheet && Math.abs(sheet.s / cam.s - 1) > 1e-4;
    if (job && !moving && Math.abs(job.s / cam.s - 1) > 1e-4 && !job.view) job = null;
    if (!job && !sheetFits() && !(moving && scaled)) { const v = sheetFor(cam, W, H, SPARE, dpr); job = Object.assign(paintSheet(v), { s: v.s }); }
    if (!job && !overview && sheet && !moving) job = Object.assign(paintOverview(), { s: 0, view: true });
    if (!job) return !sheetFits();
    const t0 = performance.now(), budget = !sheet ? 40 : moving ? 4 : 9; while (performance.now() - t0 < budget) if (job.next().done) { job = null; break; }
    return true;
  }

  // ---- drawing one frame
  function wake() { if (!frame && !gone) frame = requestAnimationFrame(tick); }
  function tick(now) {
    frame = 0; if (gone) return;
    if (slide) { const k = Math.exp(-(now - slide.at) / 160); look({ s: cam.s, x: cam.x - (slide.x * (now - slide.at)) / cam.s, y: cam.y - (slide.y * (now - slide.at)) / cam.s }); slide.x *= k; slide.y *= k; slide.at = now; if (Math.hypot(slide.x, slide.y) < 0.03) slide = null; }
    flight?.(now);
    const more = work(now), moving = now - busy < 90; if (dirty || moving || growth) drawNow(now);
    if (more || moving || flight || slide || growth || dirty) wake();
  }
  const lay = (g, v, view, w, h, ratio) => { const k = view.s / v.s, sharp = Math.abs(k * ratio / v.dpr - 1) < 1e-3, snap = sharp ? Math.round : (n) => n; g.imageSmoothingEnabled = !sharp; g.drawImage(v.el, snap(((v.x - view.x) * view.s + w / 2) * ratio), snap(((v.y - view.y) * view.s + h / 2) * ratio), sharp ? v.w : (v.w / v.dpr) * k * ratio, sharp ? v.h : (v.h / v.dpr) * k * ratio); g.imageSmoothingEnabled = true; };
  function drawNow(now = performance.now()) {
    dirty = false; if (!W || !colours) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = colours.beyond; ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!world) return;
    if (growth) drawGrowth(now); else { if (overview && !sheetCovers()) lay(ctx, overview, cam, W, H, dpr); if (sheet) lay(ctx, sheet, cam, W, H, dpr); }
    if (marked) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.translate(W / 2 - cam.x * cam.s, H / 2 - cam.y * cam.s); drawMarks(ctx, marked, cam.s, besideAt(cam.s)); }
    const plan = layout; if (plan) drawTop(ctx, plan, { cam, w: W, h: H, ratio: dpr, c: colours, k: cam.s / layoutAt, front: growth?.front ?? Infinity, chosen: selection, home: true, signs: true, texts: growth ? growth.names : 1 });
    drawHats();
    if (walker) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawWalker(ctx, (walker.x - cam.x) * cam.s + W / 2, (-walker.y - cam.y) * cam.s + H / 2, colours, walker, 1.5); }
    if (aim && document.activeElement === canvas) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.translate(W / 2, H / 2); const p = new Path2D('M-13 0H-4M4 0H13M0 -13V-4M0 4V13'); ctx.lineCap = 'round'; ctx.strokeStyle = colours.homeRing; ctx.lineWidth = 5; ctx.stroke(p); ctx.strokeStyle = colours.home; ctx.lineWidth = 2.2; ctx.stroke(p); }
    drawScale();
  }
  // Hard hats: the parent's own always, published ones only where they hide no place. Coming closer makes room for more.
  function drawHats() {
    hats = []; if (!sites.length || !scene) return; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const hx = (world.home.x - cam.x) * cam.s + W / 2, hy = (-world.home.y - cam.y) * cam.s + H / 2;
    const k = cam.s / layoutAt, taken = (layout?.marks || []).filter((o) => o.size).map((o) => [o.x * k + W / 2 - cam.x * cam.s, o.y * k + H / 2 - cam.y * cam.s, o.size / 2 + 8]);
    for (const q of sites) {
      const x = (q.x - cam.x) * cam.s + W / 2, y = (-q.y - cam.y) * cam.s + H / 2; if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
      if (!q.mine && (!wantSigns || Math.hypot(x - hx, y - hy) < 26 || hats.some((o) => Math.hypot(o.px - x, o.py - y) < 36) || taken.some(([a, b, r]) => Math.hypot(a - x, b - y) < r))) continue;
      hats.push({ ...q, px: x, py: y });
    }
    for (const q of [...hats].reverse()) drawHat(ctx, q.px, q.py, q.mine, colours);
  }
  const hatAt = (x, y) => hats.find((q) => Math.hypot(q.px - x, q.py - y) < (q.mine ? 24 : 20));
  const sheetCovers = () => sheet && cam.x - W / 2 / cam.s >= sheet.x && cam.y - H / 2 / cam.s >= sheet.y && cam.x + W / 2 / cam.s <= sheet.x + sheet.w / sheet.dpr / sheet.s && cam.y + H / 2 / cam.s <= sheet.y + sheet.h / sheet.dpr / sheet.s;

  // Everything that keeps its size: the walk, crossings, places, names of places, home. `k` = zoom since the layout was made.
  function drawTop(g, plan, { cam: v, w, h, ratio, c, k, front, chosen: pick, home, signs, texts }) {
    g.setTransform(ratio, 0, 0, ratio, 0, 0); const ox = w / 2 - v.x * v.s, oy = h / 2 - v.y * v.s; g.translate(ox, oy); g.lineCap = g.lineJoin = 'round';
    const seen = (x, y, r = 90) => x + ox > -r && x + ox < w + r && y + oy > -r && y + oy < h + r;
    const place = pick?.place && plan.marks.find((m) => m.place.id === pick.place.id), opened = new Set((pick?.crossing?.opens || []).map((p) => p.id));
    if (pick?.place?.ring) { g.beginPath(); pick.place.ring.forEach(([x, y], i) => (i ? g.lineTo(x * v.s, -y * v.s) : g.moveTo(x * v.s, -y * v.s))); g.closePath(); g.strokeStyle = c.mark; if (c.dark) g.strokeStyle = c.home; g.lineWidth = 2.5; g.setLineDash([5, 5]); g.stroke(); g.setLineDash([]); }
    if (pick?.route?.line?.length > 1) drawWalk(g, pick.route, v.s, c);
    if (signs) for (const q of plan.signs) {
      const mine = pick?.crossing?.road === q.crossing.road, x = q.x * k, y = q.y * k, dx = q.sx - q.x, dy = q.sy - q.y; if (!seen(x, y)) continue;
      for (const r of q.crossing.roads || [q.crossing.road]) { const R = world.net.roads[r]; drawZebra(g, R.x * v.s, -R.y * v.s, q.heading, widthOf('fast', v.s) + 4, '#1c5fd8', '#ffffff', mine ? 15 : 11); }
      g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + dx * 0.4, y + dy * 0.4); g.lineTo(x + dx, y + dy); g.stroke(); g.strokeStyle = '#1c5fd8'; g.lineWidth = 2.4; g.stroke();
      if (mine) { g.fillStyle = c.home; g.beginPath(); g.arc(x + dx, y + dy, 25, 0, 7); g.fill(); g.fillStyle = c.homeRing; g.beginPath(); g.arc(x + dx, y + dy, 22, 0, 7); g.fill(); }
      drawSign(g, x + dx, y + dy, c, mine ? 1.15 : 0.9);
    }
    for (let i = plan.marks.length - 1; i >= 0; i--) {
      const m = plan.marks[i], p = m.place, x = m.x * k, y = m.y * k; if (m === place || !seen(x, y, 30)) continue;
      const age = p.status === 'inside' ? (front - (p.metres || 0)) / 90 : 1; if (age <= 0) continue;
      const pop = age >= 1 ? 1 : 1 + 2.2 * (age - 1) ** 3 + 1.2 * (age - 1) ** 2;
      if (opened.has(p.id)) { g.strokeStyle = c.fresh; g.lineWidth = 3; g.setLineDash([5, 4]); g.beginPath(); g.arc(x, y, Math.max(12, m.r + 4), 0, 7); g.stroke(); g.setLineDash([]); }
      if (!m.size) { g.fillStyle = p.status === 'inside' ? tintOf(p.kind, c) : c.ink; g.strokeStyle = p.status === 'inside' ? c.markRing : c.beyond; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 3.6 * pop, 0, 7); g.stroke(); g.fill(); continue; }
      const el = placeSprite(p.kind, p.status === 'inside' ? 'inside' : 'cut-off', m.size, ratio, c), z = el.size * pop; g.globalAlpha = p.status === 'far' ? 0.6 : 1; g.drawImage(el, x - z / 2, y - z / 2, z, z); g.globalAlpha = 1;
    }
    if (texts > 0) { g.globalAlpha = texts; for (const l of plan.texts) if (l.place !== place?.place) writeLabel(g, l, l.x + (k - 1) * l.place.x * layoutAtOf(plan), l.y - (k - 1) * l.place.y * layoutAtOf(plan), c, seen); g.globalAlpha = 1; }
    if (home) drawHome(g, world.home.x * v.s, -world.home.y * v.s, c);
    if (pick?.place) {
      const p = pick.place, x = p.x * v.s, y = -p.y * v.s, el = placeSprite(p.kind, p.status === 'inside' ? 'inside' : 'cut-off', 44, ratio, c);
      g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.fillStyle = c.home; g.beginPath(); g.arc(x, y, 31, 0, 7); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = p.status === 'inside' ? c.rugHalo : c.homeRing; g.beginPath(); g.arc(x, y, 28, 0, 7); g.fill();
      g.drawImage(el, x - el.size / 2, y - el.size / 2, el.size, el.size);
      const room = createRoom(), hx = world.home.x * v.s, hy = -world.home.y * v.s; room.take([hx - 17, hy - 17, hx + 17, hy + 17]); room.take([-1e3 - ox, -40 - oy, w + 1e3 - ox, 4 - oy]); room.take([-1e3 - ox, h - 26 - oy, w + 1e3 - ox, h + 60 - oy]);
      const l = labelFor({ place: p, x, y, r: 32 }, room, measure, word, true); if (l) writeLabel(g, l, l.x, l.y, c, seen);
    }
  }
  const layoutAtOf = (plan) => plan.s ?? layoutAt;
  function writeLabel(g, l, x, y, c, seen) {
    if (!seen(x, y, 120)) return;
    const inside = l.place.status === 'inside'; g.font = fontOf(l.style, family); g.textBaseline = 'middle'; g.textAlign = l.align; g.lineJoin = 'round';
    const tx = l.align === 'left' ? x - l.w / 2 + 3 : l.align === 'right' ? x + l.w / 2 - 3 : x; g.strokeStyle = inside ? c.rugHalo : c.beyond; g.lineWidth = 4; g.fillStyle = inside ? c.rugInk : c.ink;
    l.lines.forEach((s, i) => g.strokeText(s, tx, y + (i - (l.lines.length - 1) / 2) * l.line)); l.lines.forEach((s, i) => g.fillText(s, tx, y + (i - (l.lines.length - 1) / 2) * l.line));
  }
  // The walk as footsteps, with a mark wherever it goes over a fast road.
  function drawWalk(g, route, s, c) {
    g.beginPath(); route.line.forEach(([x, y], i) => (i ? g.lineTo(x * s, -y * s) : g.moveTo(x * s, -y * s)));
    g.strokeStyle = c.homeRing; g.lineWidth = 9; g.stroke(); g.strokeStyle = c.home; g.lineWidth = 5; g.setLineDash([0.1, 9]); g.stroke(); g.setLineDash([]);
    for (const q of route.crosses || []) {
      const x = q.x * s, y = -q.y * s, none = q.control === 'none'; g.fillStyle = c.homeRing; g.beginPath(); g.arc(x, y, 14, 0, 7); g.fill(); g.fillStyle = none ? c.stop : '#1c222b'; g.beginPath(); g.arc(x, y, 11.5, 0, 7); g.fill();
      if (q.control === 'signals') [['#ff5a3c', -5.6], ['#ffc21a', 0], ['#4fd06a', 5.6]].forEach(([f, d]) => { g.fillStyle = f; g.beginPath(); g.arc(x, y + d, 2.5, 0, 7); g.fill(); });
      else if (none) { g.strokeStyle = c.dark ? '#1c222b' : '#ffffff'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y - 5.5); g.lineTo(x, y + 1); g.moveTo(x, y + 5.6); g.lineTo(x, y + 5.7); g.stroke(); } else { g.fillStyle = '#ffffff'; for (const d of [-6, -2, 2, 6]) g.fillRect(x + d - 1, y - 5, 2.2, 10); }
    }
  }
  const scaleStep = (s) => [10, 20, 50, 100, 200, 500, 1000, 2000].findLast((m) => m * s <= 90) || 10;
  const scaleText = (m) => (m < 1000 ? t('map.metres', { n: m }) : t('map.kilometres', { n: m / 1000 }));
  let shown = ''; function drawScale() { const m = scaleStep(cam.s), key = m + ':' + (m * cam.s).toFixed(1); if (key !== shown) { shown = key; scale.style.width = m * cam.s + 'px'; scale.textContent = scaleText(m); } }

  // ---- the colour arriving
  function startGrowth(before) {
    const v = sheetFor(cam, W, H, 0, dpr), part = (paint, solid) => { const el = canvasOf(v.w, v.h), g = el.getContext('2d', { alpha: !solid }); drain(paint(g)); return { ...v, el }; };
    const run = growthOf(shape, before, rgb(colours.dark ? colours.lamp : '#ffffff')); if (run.empty) return null;
    layout = layoutFor(v); layoutAt = v.s; Object.assign(run, { ms: before ? MORE_MS : GROW_MS, front: before ? Math.max(run.start, 0) : 0, names: before ? 1 : 0, under: part((g) => paintSketch(g, v, scene, colours, textures), true), rug: part((g) => paintRug(g, v, scene, dress, colours, textures)), over: part((g) => paintRoads(g, v, scene, dress, colours)), text: part((g) => paintNames(g, v, layout, colours, family)), veil: canvasOf(canvas.width, canvas.height) });
    run.more = !!before; return run;
  }
  function drawGrowth(now) {
    // on a slow phone the colour takes a little longer rather than jumping
    const q = growth; q.spent = (q.spent || 0) + Math.min(80, q.last ? now - q.last : 0); if (q.last && now - q.last > 28) q.slow = (q.slow || 0) + 1; q.last = now;
    if (q.slow === 3 && !q.light) { q.light = true; q.veil = canvasOf(canvas.width / 2, canvas.height / 2); }      // half as sharp while it moves, if this phone cannot keep up
    const p = Math.min(1, q.spent / q.ms), e = p * (1 + 0.55 * (1 - p)), d = q.start + (q.end - q.start) * e; q.front = d; q.names = q.more ? 1 : clamp((p - 0.8) / 0.2, 0, 1);
    lay(ctx, q.under, cam, W, H, dpr);
    const g = q.veil.getContext('2d'), fine = q.light ? dpr / 2 : dpr, k = cam.s * dpr, [x, y, w, h] = q.box, spread = (el, to, r) => { const z = cam.s * r; to.setTransform(z, 0, 0, z, (W / 2 - cam.x * cam.s) * r, (H / 2 - cam.y * cam.s) * r); to.drawImage(el, x, y, w, h); to.setTransform(1, 0, 0, 1, 0, 0); };
    if (p < 1) { ctx.globalAlpha = colours.dark ? 0.4 : 0.7; spread(q.wash(d), ctx, dpr); ctx.globalAlpha = 1; }      // a bright edge runs ahead of the colour
    // only the part of the screen the world covers
    const l = Math.max(0, (W / 2 + (x - cam.x) * cam.s) * dpr), u = Math.max(0, (H / 2 + (y - cam.y) * cam.s) * dpr), pw = Math.min(canvas.width, l + w * k) - l, ph = Math.min(canvas.height, u + h * k) - u;
    if (pw > 0 && ph > 0) {
      const f = fine / dpr; g.save(); g.beginPath(); g.rect(l * f, u * f, pw * f, ph * f); g.clip(); g.globalCompositeOperation = 'copy'; spread(q.solid(d + 16 * p), g, fine); g.globalCompositeOperation = 'source-in'; lay(g, q.rug, cam, W, H, fine); g.restore();
      ctx.drawImage(q.veil, l * f, u * f, pw * f, ph * f, l, u, pw, ph);
    }
    lay(ctx, q.over, cam, W, H, dpr);
    if (q.names > 0) { ctx.globalAlpha = q.names; lay(ctx, q.text, cam, W, H, dpr); ctx.globalAlpha = 1; }
    if (p === 1) endGrowth();
  }
  function endGrowth() {
    const q = growth; if (!q) return; growth = null;
    // the finished picture becomes the first sheet, so nothing blinks
    const el = canvasOf(q.under.w, q.under.h), g = el.getContext('2d', { alpha: false }); for (const l of [q.under, q.rug, q.over, q.text]) g.drawImage(l.el, 0, 0);
    sheet = { ...q.under, el, old: q.stale }; q.done(); dirty = true; wake();
  }

  // ---- what fingers mean
  const pickAt = (x, y) => { const [px, py] = fromDoor(x, y), p = world.net.proj.toLatLon(px / cam.s, -py / cam.s); on.onPick?.(p); };
  function touched(x, y, kind, quick) {
    if (!world) return false;
    if (picking) { if (quick) pickAt(x, y); return true; }
    const hit = hatAt(x, y); if (hit) { on.onTapSite?.(hit); return true; }
    const [px, py] = fromDoor(x, y), k = cam.s / layoutAt, now = (layout?.marks || []).map((m) => ({ ...m, x: m.x * k, y: m.y * k })), signs = (layout?.signs || []).map((m) => ({ ...m, sx: m.x * k + m.sx - m.x, sy: m.y * k + m.sy - m.y, x: m.x * k, y: m.y * k }));
    const sign = signAt(signs, px, py), mark = markAt(now, px, py);
    if (sign && !(mark && mark.size && Math.hypot(mark.x - px, mark.y - py) < Math.hypot(sign.sx - px, sign.sy - py))) { on.onTapCrossing?.(sign.crossing); return true; }
    if (mark) { on.onTapPlace?.(mark.place); return true; }
    if (quick) return false;
    const way = wayAt(world.net.ways, px, py, cam.s, kind === 'mouse' ? 12 : undefined); if (way) on.onTapWay?.(way, [px / cam.s, -py / cam.s]);
    return !!way;
  }
  let hinted = 0;
  const gestures = listen(canvas, {
    touch: () => { flight = slide = null; if (growth) endGrowth(); if (aim) { aim = false; repaint(); } },
    move: (dx, dy) => look({ s: cam.s, x: cam.x - dx / cam.s, y: cam.y - dy / cam.s }),
    glide: (vx, vy) => { if (!calm() && Math.hypot(vx, vy) > 0.15) { slide = { x: vx, y: vy, at: performance.now() }; wake(); } },
    zoom: (f, x, y, dx, dy) => { flight = slide = null; if (growth) endGrowth(); look(zoomAt(f, x, y, dx, dy)); },
    tap: touched,
    twice: (x, y) => { leave(); fly(zoomAt(2, x, y)); },
    hold: (x, y) => { if (world) pickAt(x, y); },
    hover: (x, y) => { if (!layout || !world) return; const [px, py] = fromDoor(x, y), k = cam.s / layoutAt; canvas.style.cursor = picking ? 'crosshair' : hatAt(x, y) || signAt(layout.signs, px / k, py / k) || markAt(layout.marks, px / k, py / k) ? 'pointer' : ''; },
    step: (dx, dy) => { if (growth) endGrowth(); aim = true; leave(); fly({ s: cam.s, x: cam.x - dx / cam.s, y: cam.y - dy / cam.s }, 160); },
    closer: (f) => { if (growth) endGrowth(); leave(); fly(zoomAt(f, W / 2, H / 2), 200); },
    home: () => map.fit('world'),
    press: () => { aim = true; repaint(); if (!touched(W / 2, H / 2, 'key', true)) touched(W / 2, H / 2, 'key', false); },
    scrolledAway: () => { if (hinted++ > 2) return; hint.classList.add('is-on'); setTimeout(() => hint.classList.remove('is-on'), 1600); },
  });

  const map = {
    // Draws a world. Resolves when the colour has arrived.
    setWorld(next, { osm = scene?.osm, animate = false } = {}) {
      // the app adds crossings to a world a moment later: same world, so the colour keeps flowing
      if (next === world && scene?.net === next.net && scene.osm === osm) { if (growth) { layout = layoutFor(growth.under); growth.stale = true; } else repaint(true); return growth?.promise || Promise.resolve(); }
      if (growth) { growth.done(); growth = null; }
      const old = scene, sameHome = old && old.osm === osm && world?.home.lat === next.home.lat && world.home.lon === next.home.lon, before = sameHome ? shape : null, first = !sameHome;
      world = next; scene = old && old.net === next.net && old.osm === osm ? old : sceneOf(osm, next.net, old);
      shape = next.ok && next.streets.length ? shapeOf(next, { step: next.options.limitM > 1000 ? 6 : 4 }) : null; dress = dressOf(scene, next, shape);
      if (first) selection = null; if (first || fitted) { fitted = fitted || 'world'; flight = slide = null; if (W) cam = viewOf(fitted, W, H, padding); }
      if (first) { sheet = null; layout = null; on.onView?.({ atWorld: true }); } repaint(true);
      if (!animate || calm() || !shape || !W || document.hidden) return Promise.resolve();
      const run = startGrowth(before); if (!run) return Promise.resolve();
      growth = run; run.promise = new Promise((ok) => { run.done = ok; }); wake(); return run.promise;
    },
    setSelection(next) {
      selection = next && (next.place || next.route || next.crossing) ? next : null; repaint();
      const at = selection?.place || selection?.crossing, spots = [...(at ? [[at.x, at.y]] : []), ...(selection?.route?.line || [])]; if (!spots.length || !W || !world) return;
      const m = 46, l = m + (padding.left || 0), r = W - m - (padding.right || 0), u = m + (padding.top || 0), d = H - m - 20 - (padding.bottom || 0), onScreen = spots.map(([x, y]) => [(x - cam.x) * cam.s + W / 2, (-y - cam.y) * cam.s + H / 2]);
      if (onScreen.every(([x, y]) => x > l && x < r && y > u && y < d)) return;
      if (growth) endGrowth(); leave();
      const xs = spots.map((q) => q[0]), ys = spots.map((q) => -q[1]), box = [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1], s = Math.min(cam.s, (r - l) / (box[2] - box[0]), (d - u) / (box[3] - box[1]));
      fly({ s, x: (box[0] + box[2]) / 2 + (W / 2 - (l + r) / 2) / s, y: (box[1] + box[3]) / 2 + (H / 2 - (u + d) / 2) / s }, 420);
    },
    // The little figure of the child view: { x, y, beat, left, still } or null.
    setWalker(next) { walker = next; dirty = true; wake(); },
    // Metres from the middle of a fast road to its pavement, as wide as the road is drawn right now.
    get beside() { return besideAt(cam.s); },
    // The streets of a deal, from markLines(), or null.
    setMarks(list) { marked = list; dirty = true; wake(); },
    // Construction sites: [{ x, y, mine }], the important ones first.
    setSites(list) { sites = list; dirty = true; wake(); },
    showSigns(yes) { if (wantSigns === !!yes) return; wantSigns = !!yes; if (growth) endGrowth(); repaint(true); },
    setTheme(name) { chosen = name === 'dark' || name === 'light' ? name : 'auto'; if (growth) endGrowth(); dressUp(); },
    // 'world' = what they can reach, 'possible' = what they could reach if every road were easy to cross. `padding` = pixels covered by the page.
    fit(which = 'world', { padding: p, animate = true } = {}) { if (p) padding = p; fitted = which; if (!world || !W) return; if (growth) endGrowth(); const to = viewOf(which, W, H, padding); if (animate) fly(to, 420); else { cam = to; repaint(); } on.onView?.({ atWorld: true }); },
    zoomBy(f) { if (growth) endGrowth(); leave(); fly(zoomAt(f, W / 2, H / 2), 200); },
    // While picking, a tap tells where instead of what.
    setPicking(yes) { picking = !!yes; canvas.style.cursor = picking ? 'crosshair' : ''; },
    resize,
    // A still picture. Private unless asked: no home, no names, and no suggested crossings, because those can sit right outside the door.
    toCanvas({ width = 1200, height = 1200, labels = false, home = false, crossings = false, places = true, credit: signed = true, marks = null, theme: name = theme, padding: p = {} } = {}) {
      const el = canvasOf(width, height), g = el.getContext('2d', { alpha: false }); if (!world) return el;
      const ratio = clamp(Math.min(width, height) / 440, 0.5, 4), w = width / ratio, h = height / ratio, view = viewOf('world', w, h, p), v = { s: view.s, dpr: ratio, w: width, h: height, x: view.x - w / 2 / view.s, y: view.y - h / 2 / view.s }, kit = kitOf(name, ratio);
      drain(paintSketch(g, v, scene, kit.c, kit.tex)); drain(paintRug(g, v, scene, dress, kit.c, kit.tex)); drain(paintRoads(g, v, scene, dress, kit.c));
      const plan = layoutFor(v, { home, labels, signs: crossings }); if (!places) plan.marks = plan.marks.filter((m) => m.place.status === 'none'); drain(paintNames(g, v, plan, kit.c, family)); plan.s = v.s;
      if (marks) { g.setTransform(ratio, 0, 0, ratio, 0, 0); g.translate(w / 2 - view.x * view.s, h / 2 - view.y * view.s); drawMarks(g, marks, view.s, besideAt(view.s)); }
      drawTop(g, plan, { cam: view, w, h, ratio, c: kit.c, k: 1, front: Infinity, chosen: null, home, signs: crossings, texts: places && labels ? 1 : 0 });
      if (signed) { g.setTransform(ratio, 0, 0, ratio, 0, 0); g.font = `10px ${family}`; g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.strokeStyle = kit.c.beyond; g.lineWidth = 4; g.fillStyle = kit.c.ink; g.strokeText(t('map.credit'), w - 8, h - 8); g.fillText(t('map.credit'), w - 8, h - 8); }
      kits.delete(name + ratio === theme + dpr ? '' : name + ratio); return el;
    },
    destroy() { gone = true; growth?.done(); cancelAnimationFrame(frame); gestures.stop(); watch.disconnect(); pageTheme.disconnect(); night.removeEventListener('change', followSystem); canvas.removeEventListener('blur', unaim); root.remove(); },
  };

  const followSystem = () => { if (themeNow() !== theme) { if (growth) endGrowth(); dressUp(); } }, unaim = () => { if (aim) { aim = false; repaint(); } };
  const pageTheme = new MutationObserver(followSystem), watch = new ResizeObserver(resize);
  night.addEventListener('change', followSystem); canvas.addEventListener('blur', unaim); pageTheme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); watch.observe(root); watch.observe(document.body);
  document.fonts?.ready.then(() => { if (!gone) { widths.clear(); if (growth) growth.stale = true; else if (colours) repaint(true); } });
  document.fonts?.load(`700 12px Andika`).then(() => document.fonts.load('400 12px Andika')).then(() => { widths.clear(); if (!gone && !growth && colours) repaint(true); }, () => {});
  dressUp(); resize();
  return map;
}
