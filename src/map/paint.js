// Paints one sheet of map: the pencil sketch of the city, the rug on top of it, the fast roads on top of that.
// Every painter is a generator that rests between strokes, so a slow phone can do the work in small bites while a finger moves.
// On a sheet one unit is one metre, x to the right and y DOWN from the front door.
import { groundOf, treesOf, pitchFrame, reachOf } from './ground.js';
import { chunksOf, levelsOf, namedLines, lookOf, stopLines, offsetLine, usedCrossings, headingOf, widthOf } from './roads.js';
import { fade, mix, rgb } from './palette.js';
import { patternFor } from './textures.js';
import { drawZebra } from './icons.js';
import { TEXT } from './names.js';

const TAU = Math.PI * 2, TONES = 6;
const trace = (lines, closed = false, path = new Path2D()) => { for (const l of lines) { path.moveTo(l[0][0], -l[0][1]); for (let i = 1; i < l.length; i++) path.lineTo(l[i][0], -l[i][1]); if (closed) path.closePath(); } return path; };

// Everything about a neighbourhood that stays the same while the child's rules change.
export function sceneOf(osm, net, old = null) {
  const o = net.proj.origin, same = old && old.osm === osm && old.origin.lat === o.lat && old.origin.lon === o.lon;
  const ground = same ? old.ground : osm ? groundOf(osm, net.proj) : { areas: [], rivers: [] }, levels = same ? old.levels : levelsOf(osm);
  if (!same) for (const a of ground.areas) a.path = trace(a.rings, true);
  const scene = {
    osm, net, origin: o, ground, levels, trees: same ? old.trees : treesOf(ground.areas), reach: reachOf(osm, net),
    chunks: chunksOf(net.ways.filter((w) => w.cls === 'slow'), levels), names: namedLines(net.ways), paths: new Map(),
  };
  return scene;
}

// Everything about one world: how heavy each piece of fast road is drawn, where the stop edges run, where the walk crosses.
export function dressOf(scene, world, shape) {
  const tones = {}, far = distanceTo(shape);
  for (const w of world.net.ways) {
    if (w.cls === 'slow') continue;
    const under = scene.levels.get(w.id) === -1, look = lookOf(w) + (under ? ':down' : '') + (w.unsure ? ':unsure' : ''), t = (tones[look] ||= Array.from({ length: TONES }, () => []));
    let run = null, last = -1;
    for (let i = 1; i < w.line.length; i++) {
      const a = w.line[i - 1], b = w.line[i], d = far((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), tone = Math.max(0, Math.min(TONES - 1, Math.round((TONES - 1) * (1 - (d - 30) / 130))));
      if (tone !== last) { run = [a]; t[tone].push(run); last = tone; }
      run.push(b);
    }
  }
  const kinds = new Map(); for (const p of world.places || []) kinds.set(p.id, p.kind);
  return { world, shape, tones, kinds, farFrom: far, headingAt: (road) => headingOf(world.net, road), paths: new Map(), rim: shape && trace(shape.rings, true), stops: stopLines(world.walls), crossings: shape ? usedCrossings(world) : [] };
}

// Metres from the coloured shape, looked up on a coarse grid. Only used to let roads fade, so rough is fine.
function distanceTo(shape, size = 20, reach = 9) {
  if (!shape) return () => Infinity;
  const w = Math.ceil((shape.w * shape.step) / size) + 2 * reach, h = Math.ceil((shape.h * shape.step) / size) + 2 * reach, x0 = shape.x0 - reach * size, y0 = shape.y0 - reach * size, d = new Float32Array(w * h).fill(1e6);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (shape.contains(x0 + i * size, y0 + j * size)) d[j * w + i] = 0;
  const pull = (c, q, m) => { if (d[q] + m < d[c]) d[c] = d[q] + m; }, g = size, x = size * 1.414;
  for (let j = 1; j < h; j++) for (let i = 1; i < w - 1; i++) { const c = j * w + i; pull(c, c - 1, g); pull(c, c - w, g); pull(c, c - w - 1, x); pull(c, c - w + 1, x); }
  for (let j = h - 2; j >= 0; j--) for (let i = w - 2; i > 0; i--) { const c = j * w + i; pull(c, c + 1, g); pull(c, c + w, g); pull(c, c + w + 1, x); pull(c, c + w - 1, x); }
  return (px, py) => { const i = Math.round((px - x0) / size), j = Math.round((py - y0) / size); return i >= 0 && j >= 0 && i < w && j < h ? d[j * w + i] : 1e6; };
}

// ---- tools shared by the painters

const metres = (ctx, v) => { const k = v.s * v.dpr; ctx.setTransform(k, 0, 0, k, -v.x * k, -v.y * k); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash([]); ctx.globalAlpha = 1; };
const boxIn = (v) => [v.x, -(v.y + v.h / v.dpr / v.s), v.x + v.w / v.dpr / v.s, -v.y];         // the sheet in engine metres, y up
const touches = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const flood = (ctx, v) => ctx.fillRect(v.x, v.y, v.w / v.dpr / v.s, v.h / v.dpr / v.s);

// Strokes one kind of street, chunk by chunk, only where it is on the sheet.
function* strokeSlow(ctx, v, scene, slots, style, wide, dash = []) {
  const box = boxIn(v); ctx.strokeStyle = style; ctx.lineWidth = wide / v.s; ctx.setLineDash(dash.map((d) => d / v.s)); ctx.lineCap = dash.length ? 'butt' : 'round';
  for (const c of scene.chunks) {
    if (!touches(c.box, box)) continue;
    for (const slot of slots) {
      if (!c.lines[slot]) continue;
      c.paths ||= {}; ctx.stroke(c.paths[slot] ||= trace(c.lines[slot])); yield;
    }
  }
  ctx.setLineDash([]); ctx.lineCap = 'round';
}
const LANES = ['lane', 'lane:up', 'lane:down', 'lane:unsure', 'lane:up:unsure', 'lane:down:unsure'], STREETS = LANES.map((l) => l.replace('lane', 'street')), PATHS = ['path', 'path:down'];
const SURE = (l) => l.filter((x) => !x.includes('unsure')), UNSURE = (l) => l.filter((x) => x.includes('unsure'));

// ---- 1. beyond: a pencil sketch on paper

export function* paintSketch(ctx, v, scene, c, tex) {
  const { s } = v, box = boxIn(v), pencil = patternFor(ctx, tex.pencil, s);
  metres(ctx, v); ctx.fillStyle = c.beyond; flood(ctx, v);
  const hatch = patternFor(ctx, tex.hatch, s), ripple = patternFor(ctx, tex.ripple, s);
  for (const a of scene.ground.areas) {
    if (!touches(a.box, box) || a.size * s * s < 40) continue;
    const water = a.kind === 'water', green = /park|wood/.test(a.kind);
    if (water || green) { ctx.fillStyle = water ? c.water : c.green; ctx.fill(a.path, 'evenodd'); ctx.fillStyle = water ? ripple : hatch; ctx.fill(a.path, 'evenodd'); }
    if (water || green || /pitch|play|school/.test(a.kind)) { ctx.strokeStyle = pencil; ctx.lineWidth = 1 / s; ctx.stroke(a.path); }
    yield;
  }
  ctx.strokeStyle = c.water;
  for (const r of scene.ground.rivers) { ctx.lineWidth = Math.max(1.2, r.width * s) / s; ctx.stroke(trace([r.line])); } yield;
  if (s > 0.55) yield* strokeSlow(ctx, v, scene, PATHS, c.path, widthOf('path', s) * 0.8, [4, 3]);
  const lane = widthOf('lane', s), street = widthOf('street', s);
  yield* strokeSlow(ctx, v, scene, LANES, pencil, lane + 1.7);
  yield* strokeSlow(ctx, v, scene, STREETS, pencil, street + 2);
  yield* strokeSlow(ctx, v, scene, LANES, c.street, lane);
  yield* strokeSlow(ctx, v, scene, STREETS, c.street, street);
  // the map data ends somewhere: let the pencil fade out there instead of stopping dead
  const { x, y, r } = scene.reach, g = ctx.createRadialGradient(x, -y, r * 0.84, x, -y, r * 1.02);
  g.addColorStop(0, fade(c.beyond, 0)); g.addColorStop(1, c.beyond); ctx.fillStyle = g; flood(ctx, v);
}

// ---- 2. the child's world: the rug

export function* paintRug(ctx, v, scene, dress, c, tex) {
  if (!dress.rim) return;
  const { s } = v, box = boxIn(v), px = 1 / s;
  metres(ctx, v); ctx.save(); ctx.clip(dress.rim, 'evenodd');
  ctx.fillStyle = c.rug; flood(ctx, v);
  const wool = patternFor(ctx, tex.wool, s), waves = patternFor(ctx, tex.waves, s);
  const COLOUR = { grass: mix(c.rug, c.dark ? c.rugPark : '#ffffff', 0.18), park: c.rugPark, wood: c.rugWood, water: c.rugWater, sand: c.rugSand, play: c.rugSand, pitch: c.rugPitch, square: mix(c.rugStreet, c.rug, 0.35) };
  const pale = c.dark ? c.beyond : '#ffffff', GROUNDS = { kindergarten: mix(pale, c.kinder, 0.36), primary: mix(pale, c.school, 0.36), school: mix(pale, c.school, 0.2) };      // their own colour, so the whole ground helps to find them
  for (const a of scene.ground.areas) {
    if (!touches(a.box, box)) continue;
    ctx.fillStyle = COLOUR[a.kind] || GROUNDS[dress.kinds.get(a.id)] || GROUNDS.school; ctx.fill(a.path, 'evenodd');
    if (a.kind === 'water') { ctx.fillStyle = waves; ctx.fill(a.path, 'evenodd'); }
    if (a.kind === 'pitch') pitchLines(ctx, a, s, c);
    yield;
  }
  ctx.strokeStyle = c.rugWater;
  for (const r of scene.ground.rivers) { ctx.lineWidth = Math.max(1.6, r.width * s) / s; ctx.stroke(trace([r.line])); } yield;
  ctx.fillStyle = wool; flood(ctx, v); yield;
  if (c.dark) { const q = dress.shape, l = (dress.light ||= lampLight(q, rgb(c.lamp))); ctx.drawImage(l, q.x0 - q.step / 2, -(q.y0 + (q.h - 0.5) * q.step), q.w * q.step, q.h * q.step); yield; }
  yield* trees(ctx, v, scene, c, box);
  const lane = widthOf('lane', s), street = widthOf('street', s) + (s < 1 ? 0.4 : 0);
  yield* strokeSlow(ctx, v, scene, PATHS, c.rugPath, Math.max(1, widthOf('path', s)), s > 0.8 ? [5, 2.5] : []);
  yield* strokeSlow(ctx, v, scene, SURE(LANES), c.rugKerb, lane + 1.6);
  yield* strokeSlow(ctx, v, scene, SURE(STREETS), c.rugKerb, street + 2.2);
  yield* strokeSlow(ctx, v, scene, UNSURE(LANES), c.rugKerb, lane + 1.6, [5, 4]);
  yield* strokeSlow(ctx, v, scene, UNSURE(STREETS), c.rugKerb, street + 2.2, [6, 5]);
  yield* strokeSlow(ctx, v, scene, LANES, c.rugStreet, lane);
  yield* strokeSlow(ctx, v, scene, STREETS, c.rugStreet, street);
  // the hem: a darker line all around, sewn with light stitches
  ctx.strokeStyle = c.rugEdge; ctx.lineWidth = 5 * px; ctx.stroke(dress.rim); yield;
  ctx.restore();
  paintStops(ctx, v, dress, c); yield;       // part of the rug, so it lights up when the colour arrives
}

function pitchLines(ctx, a, s, c) {
  const f = (a.frame ||= pitchFrame(a.rings[0])); if (f.wide * s < 9 || f.full < 0.8) return;
  const m = Math.min(f.long, f.wide), inset = m * 0.07, L = f.long / 2 - inset, W = f.wide / 2 - inset;
  ctx.save(); ctx.transform(f.ux, -f.uy, f.uy, f.ux, f.x, -f.y);
  ctx.strokeStyle = fade('#ffffff', c.dark ? 0.6 : 0.85); ctx.lineWidth = Math.max(0.8, 0.35 * s) / s;
  ctx.beginPath(); ctx.rect(-L, -W, 2 * L, 2 * W); ctx.moveTo(0, -W); ctx.lineTo(0, W);
  if (!/tennis|volley/.test(a.sport)) { ctx.moveTo(W * 0.3, 0); ctx.arc(0, 0, W * 0.3, 0, TAU); if (f.long > 38) for (const q of [-1, 1]) ctx.rect(q > 0 ? L - L * 0.26 : -L, -W * 0.5, L * 0.26, W); }
  ctx.stroke(); ctx.restore();
}

function* trees(ctx, v, scene, c, box) {
  const { s } = v; if (s < 0.3) return;
  let n = 0; const shade = fade(c.rugEdge, c.dark ? 0 : 0.28), light = fade('#ffffff', c.dark ? 0.1 : 0.22);
  const paths = [new Path2D(), new Path2D(), new Path2D()];
  for (const t of scene.trees) {
    if (t.x < box[0] || t.x > box[2] || t.y < box[1] || t.y > box[3]) continue;
    const r = Math.max(t.r, 1.7 / s), put = (p, dx, dy, q) => { p.moveTo(t.x + dx + q, -t.y + dy); p.arc(t.x + dx, -t.y + dy, q, 0, TAU); };
    if (s > 0.6) { put(paths[0], r * 0.22, r * 0.34, r); put(paths[2], -r * 0.25, -r * 0.3, r * 0.42); } put(paths[1], 0, 0, r);
    if (++n % 400 === 0) yield;
  }
  ctx.fillStyle = shade; ctx.fill(paths[0]); ctx.fillStyle = c.rugTree; ctx.fill(paths[1]); yield; ctx.fillStyle = light; ctx.fill(paths[2]); yield;
}

// ---- 3. what stops them: railways, motorways and fast roads

export function* paintRoads(ctx, v, scene, dress, c) {
  const { s } = v, px = 1 / s; metres(ctx, v);
  const path = (look, t) => { const k = look + t; if (!dress.paths.has(k)) dress.paths.set(k, dress.tones[look]?.[t]?.length ? trace(dress.tones[look][t]) : null); return dress.paths.get(k); };
  const each = function* (look, draw) { for (let t = 0; t < TONES; t++) { const p = path(look, t); if (p) { draw(p, t / (TONES - 1)); yield; } } };
  const rail = widthOf('rail', s);
  // the old map sign for a railway, a line with sleepers, so it is never taken for a crossing
  for (const slot of ['rail', 'rail:down']) yield* each(slot, (p, t) => { const colour = mix(c.line, c.rail, slot === 'rail' ? t : t * 0.3); ctx.lineCap = 'butt'; ctx.strokeStyle = colour; ctx.lineWidth = Math.max(1.3, 0.5 * s) * px; ctx.stroke(p); ctx.lineWidth = Math.max(4.6, rail * 0.8) * px; ctx.setLineDash([Math.max(1.2, 0.4 * s) * px, Math.max(5, 2.4 * s) * px]); ctx.stroke(p); ctx.setLineDash([]); ctx.lineCap = 'round'; });
  for (const look of ['motorway', 'fast']) {
    const w = widthOf(look, s);
    for (const slot of [look, look + ':unsure']) yield* each(slot, (p, t) => { ctx.strokeStyle = mix(c.line, c.tarmacEdge, t); ctx.lineWidth = (w + 1.8 + t) * px; ctx.stroke(p); });
    for (const slot of [look, look + ':unsure']) yield* each(slot, (p, t) => { ctx.strokeStyle = mix(c.road, c.tarmac, t); ctx.lineWidth = w * px; ctx.stroke(p); });
    for (const slot of [look, look + ':unsure']) yield* each(slot, (p, t) => {
      const d = Math.max(5, 3 * s); ctx.lineCap = 'butt'; ctx.strokeStyle = fade(t > 0.4 ? c.tarmacLine : c.beyond, c.dark ? 0.9 : 0.95); ctx.lineWidth = Math.max(1, 0.32 * s) * px; ctx.setLineDash([d * px, d * 1.15 * px]); ctx.stroke(p); ctx.setLineDash([]); ctx.lineCap = 'round';
    });
  }
  // where the walk crosses a fast road
  if (s > 0.28) for (const z of dress.crossings) { const k = v.s * v.dpr; ctx.setTransform(v.dpr, 0, 0, v.dpr, -v.x * k, -v.y * k); drawZebra(ctx, z.x * s, -z.y * s, z.heading, widthOf('fast', s) + 1, null, c.dark ? '#cfd6de' : '#ffffff', Math.max(5, 3.4 * s)); }
}

function paintStops(ctx, v, dress, c) {
  const { s } = v, px = 1 / s, kerb = Math.min(8, Math.max(4.4, 2.8 * s)), off = (widthOf('fast', s) / 2 + 1.2 + kerb / 2) * px;
  ctx.lineCap = 'butt';
  for (const line of dress.stops) {
    const p = trace([offsetLine(line, off)]);
    ctx.setLineDash([]); ctx.strokeStyle = c.stopGap; ctx.lineWidth = (kerb + 0.6) * px; ctx.stroke(p);
    ctx.setLineDash([7 * px, 4 * px]); ctx.strokeStyle = c.stop; ctx.lineWidth = kerb * px; ctx.stroke(p);
  }
  ctx.setLineDash([]); ctx.lineCap = 'round';
}

// At night the streets light up the ground beside them. One pixel per grid cell, blown up softly.
function lampLight(shape, [r, g, b]) {
  const { w, h, off } = shape, el = document.createElement('canvas'); el.width = w; el.height = h; const x = el.getContext('2d'), img = x.createImageData(w, h);
  for (let c = 0; c < w * h; c++) { const i = 4 * ((h - 1 - ((c / w) | 0)) * w + (c % w)); img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = off[c] < 90 ? 105 * Math.exp(-off[c] / 13) : 0; }
  x.putImageData(img, 0, 0); return el;
}

// ---- 4. street names

const JOINED = /[\u0590-\u08ff\u0900-\u0dff\u0e00-\u0fff\u1780-\u17ff]/;      // scripts whose letters must not be drawn one by one
export const fontOf = (style, family) => `${TEXT[style].bold ? 700 : 400} ${TEXT[style].size}px ${family}`;

export function* paintNames(ctx, v, layout, c, family) {
  const k = v.s * v.dpr; ctx.setTransform(v.dpr, 0, 0, v.dpr, -v.x * k, -v.y * k); ctx.setLineDash([]); ctx.lineJoin = ctx.lineCap = 'round'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  for (const n of layout.streets) {
    const wide = widthOf(n.look, v.s), roomy = wide > TEXT[n.style].size + 2; ctx.font = fontOf(n.style, family);
    let ink = c.ink, halo = c.beyond;
    if (n.heavy) { ink = '#ffffff'; halo = null; ctx.strokeStyle = c.tarmac; ctx.lineWidth = Math.max(wide, 17); ctx.beginPath(); n.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
    else if (n.inside && roomy) { ink = '#16260f'; halo = c.rugStreet; } else if (n.inside) { ink = c.rugInk; halo = c.rugHalo; } else if (n.style === 'fast') halo = c.dark ? c.beyond : '#ffffff';
    writeAlong(ctx, n, ink, halo); yield;
  }
}

function writeAlong(ctx, { name, pts }, ink, halo) {
  const put = (text, x, y, a) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = 3.6; ctx.strokeText(text, 0, 0.5); } ctx.restore(); return () => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = ink; ctx.fillText(text, 0, 0.5); ctx.restore(); }; };
  const a = pts[0], b = pts.at(-1), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const bow = Math.max(...pts.map(([x, y]) => Math.abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / L)), m = pts[pts.length >> 1];
  if (bow < 1.6) { put(name, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, turn)(); return; }
  if (JOINED.test(name)) { if (bow < 5) put(name, m[0], m[1], turn)(); return; }
  const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const spot = (d) => { let i = 1; while (i < at.length - 1 && at[i] < d) i++; const t = (d - at[i - 1]) / (at[i] - at[i - 1] || 1), p = pts[i - 1], q = pts[i]; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
  const full = ctx.measureText(name).width, from = (at.at(-1) - full) / 2, later = []; let before = '';
  for (const ch of name) { const x0 = ctx.measureText(before).width; before += ch; const x1 = ctx.measureText(before).width, d = from + (x0 + x1) / 2, p = spot(d - 4), q = spot(d + 4), o = spot(d); if (ch !== ' ') later.push(put(ch, o[0], o[1], Math.atan2(q[1] - p[1], q[0] - p[0]))); }
  for (const f of later) f();
}
