// The website's own map and address files, for the countries in countries.js. Made by tools/country.py, read here.
// They come from the same address as the page itself, so nobody else learns what is looked at or typed.
//
// Every function gives `null` when our files cannot answer: another country, too close to a border, no files on this website,
// or something went wrong. Then the outside services are asked, as anywhere else in the world.
import { COUNTRIES, fold, wordsOf } from './countries.js';
import { cancelled } from './errors.js';
import { distance } from './spot.js';

const PATIENCE = 15000, MOST_TILES = 40, KEPT = 24;
let elsewhere = null; const base = () => elsewhere || new URL('../../maps/', import.meta.url);
export const ownPlace = () => base();
export const filesAt = (url) => { elsewhere = url && new URL(url); forgetOwn(); };                // for tests
// The build writes into the page which countries it brought along (tools/build.mjs), so nobody asks for files that are not there.
const brought = () => (elsewhere ? Object.keys(COUNTRIES) : (globalThis.document?.querySelector('meta[name="lbw-maps"]')?.content || '').split(' ').filter((c) => COUNTRIES[c]));
export const inBox = ([s, w, n, e], lat, lon) => lat > s && lat < n && lon > w && lon < e;
export const countryAt = (lat, lon) => brought().filter((c) => inBox(COUNTRIES[c].box, lat, lon));

// ---------------------------------------------------------------------------------------------------------------- fetching

const indexes = new Map(), files = new Map();
export const forgetOwn = () => { indexes.clear(); files.clear(); };       // for tests

async function get(path, again = true) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), PATIENCE);
  try {
    const res = await fetch(new URL(path, base()), { signal: stop.signal, credentials: 'omit' }); if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  } catch (e) { if (again && e instanceof TypeError) return get(path, false); throw e; } finally { clearTimeout(timer); }      // a dropped connection gets a second try
}
// Some servers unpack these files on the way, others do not.
async function unpack(bytes) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
const text = (bytes) => new TextDecoder().decode(bytes);

function remember(map, key, make) {
  if (!map.has(key)) { const made = make(); map.set(key, made); made.catch(() => map.delete(key)); if (map.size > KEPT) map.delete(map.keys().next().value); }
  return map.get(key);
}
// Not tied to one visitor's "cancel": the next question needs the same file. → index or null
function indexOf(code) {
  return remember(indexes, code, async () => { const i = JSON.parse(text(await get(`${code}/index.json`))); if (!i.tiles || typeof i.shards !== 'string') throw new Error('not an index'); i.shards = new Set(i.shards.split(' ')); return i; }).catch(() => null);
}

// --------------------------------------------------------------------------------------------------------------------- tiles

const tileX = (lon, z) => ((lon + 180) / 360) * 2 ** z, tileY = (lat, z) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z;

// Which files hold this box. → ['11-1166-592', …], or null when a part of it is not ours
export function tilesFor(index, [s, w, n, e]) {
  const z0 = index.top, out = [], x0 = tileX(w, z0), x1 = tileX(e, z0), y0 = tileY(n, z0), y1 = tileY(s, z0);
  for (let y = Math.floor(y0); y <= Math.floor(y1); y++) for (let x = Math.floor(x0); x <= Math.floor(x1); x++) {
    const tree = index.tiles[`${x}-${y}`]; if (!tree) return null; let at = 0, fine = true;
    const walk = (z, tx, ty) => {
      const k = 2 ** (z - z0), touches = tx <= x1 * k && tx + 1 >= x0 * k && ty <= y1 * k && ty + 1 >= y0 * k, c = tree[at++];
      if (c === '(') { for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) walk(z + 1, 2 * tx + i, 2 * ty + j); at++; }
      else if (touches && c === 'x') fine = false; else if (touches && c === '1') out.push(`${z}-${tx}-${ty}`);
    };
    walk(z0, x, y); if (!fine) return null;
  }
  return out.length > MOST_TILES ? null : out;
}

// One file → { places, elements }, in the same shape as an answer from the map services
export function readTile(bytes) {
  const head = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), { tags, places } = JSON.parse(text(bytes.subarray(4, 4 + head))), elements = [];
  let at = 4 + head;
  const next = () => { let v = 0, k = 1, b; do { b = bytes[at++]; v += (b & 127) * k; k *= 128; } while (b > 127); return v % 2 ? -(v + 1) / 2 : v / 2; };
  const column = (n) => { const out = new Array(n); let v = 0; for (let i = 0; i < n; i++) out[i] = (v += next()); return out; };
  const withTags = (o, t) => (t ? { ...o, tags: tags[t - 1] } : o);
  const n = next(), ids = column(n), lat = column(n), lon = column(n), nodes = ids.map((id, i) => ({ type: 'node', id, lat: lat[i] / 1e6, lon: lon[i] / 1e6 }));
  for (let k = next(), i = 0; k > 0; k--) { i += next(); nodes[i].tags = tags[next() - 1]; }
  for (const x of nodes) elements.push(x);
  for (let k = next(), id = 0; k > 0; k--) { id += next(); const t = next(); elements.push(withTags({ type: 'way', id, nodes: column(next()).map((i) => ids[i]) }, t)); }
  for (let k = next(), id = 0; k > 0; k--) {
    id += next(); const t = next(), members = []; let ref = 0; for (let m = next(); m > 0; m--) { ref += next(); members.push({ type: 'way', ref, role: ['outer', 'inner', ''][next()] }); }
    elements.push(withTags({ type: 'relation', id, members }, t));
  }
  if (at !== bytes.length) throw new Error('not a tile'); return { places, elements };
}
const tile = (code, name) => remember(files, `${code}/${name}`, async () => readTile(await unpack(await get(`${code}/t/${name}.map`))));

// Only what touches the box, exactly what the map services would send for it. The same line may come from two tiles.
export function cutOut(parts, [s, w, n, e]) {
  const spots = new Map(), lines = new Map(), areas = new Map();
  for (const p of parts) for (const x of p.elements) {
    if (x.type === 'node') spots.set(x.id, x); else if (x.type === 'way') lines.set(x.id, x);
    else areas.set(x.id, x);
  }
  const out = [], used = new Set();
  for (const [id, l] of lines) {
    const pts = l.nodes.map((i) => spots.get(i)); let touches = false;
    for (let i = 1; i < pts.length && !touches; i++) touches = crosses(pts[i - 1], pts[i], s, w, n, e);
    if (touches) { out.push(l); for (const i of l.nodes) used.add(i); } else lines.delete(id);
  }
  for (const r of areas.values()) if (r.members.some((m) => lines.has(m.ref))) out.push(r);
  for (const p of spots.values()) if (used.has(p.id) || (p.tags && inBox([s, w, n, e], p.lat, p.lon))) out.push(p);
  return out;
}
function crosses(a, b, s, w, n, e) {
  let from = 0, to = 1; const dy = b.lat - a.lat, dx = b.lon - a.lon;
  for (const [d, q] of [[-dx, a.lon - w], [dx, e - a.lon], [-dy, a.lat - s], [dy, n - a.lat]]) {
    if (d === 0) { if (q < 0) return false; } else { const t = q / d; if (d < 0) from = Math.max(from, t); else to = Math.min(to, t); if (from > to) return false; }
  }
  return true;
}

// → { elements, mapDate } or null
export async function ownMap(box, signal) {
  const lat = (box[0] + box[2]) / 2, lon = (box[1] + box[3]) / 2;
  for (const code of countryAt(lat, lon)) {
    const index = await indexOf(code); if (signal?.aborted) throw cancelled();
    const names = index && tilesFor(index, box); if (!names?.length) continue;
    try { const parts = await Promise.all(names.map((n) => tile(code, n))); if (signal?.aborted) throw cancelled(); return { elements: cutOut(parts, box), mapDate: index.date }; } catch (e) { if (e.name === 'AbortError') throw e; }
  }
  return null;
}

// ----------------------------------------------------------------------------------------------------------------- addresses

const LONGEST = 9, SAFE = /[^a-z0-9_]/gu, safe = (key) => key.replace(SAFE, (c) => `-${c.codePointAt(0).toString(16)}-`);

// Which address files may hold names with this word. Files are named after how their words begin.
export function shardsFor(shards, word) {
  const w = [...word.padEnd(LONGEST, '_')].slice(0, LONGEST).join('');
  for (let n = LONGEST; n >= 2; n--) if (shards.has(w.slice(0, n))) return [w.slice(0, n)];
  const longer = [...shards].filter((k) => k.startsWith(word)); return longer.length <= 3 ? longer : [];
}
// The same for a word with one letter wrong near its beginning. Only looked at when nothing else was found.
export function shardsNear(shards, word, most = 12) {
  const close = (key) => { const k = key.replace(/_+$/, ''); return k[0] === word[0] && [0, -1, 1].some((d) => oneOff(k, word.slice(0, k.length + d))); };
  return [...shards].filter(close).sort((a, b) => b.length - a.length).slice(0, most);
}
const shard = (code, key) => remember(files, `${code}/a/${key}`, async () => JSON.parse(text(await unpack(await get(`${code}/a/${safe(key)}.a`)))));

const oneOff = (a, b) => {                              // one letter wrong, missing or too many
  if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let k = 0; while (k < Math.min(a.length, b.length) - i && a.at(-1 - k) === b.at(-1 - k)) k++;
  return Math.max(a.length, b.length) - i - k <= 1;
};
// How well a typed word fits a word of a name: 0 to 4. Endings may differ, because many languages bend their names.
export function fits(typed, word) {
  if (typed === word) return 4; if (typed.length >= 3 && word.startsWith(typed)) return 3;
  if (typed.length >= 5 && word.length >= 5 && oneOff(typed, word)) return 2;
  let n = 0; while (n < typed.length && typed[n] === word[n]) n++;
  return n >= 5 && n >= Math.max(typed.length, word.length) - 3 ? 1 : 0;
}
const best = (typed, words) => Math.max(0, ...words.map((w) => fits(typed, w)));

// "Mannerheimintie 10 A 5, 00100 Helsinki" → the words, and what may be a house number
function understand(q) {
  const all = wordsOf(q), numbers = [], words = [];
  all.forEach((w, i) => {
    if (/^\d{1,4}[a-z]?$/.test(w)) numbers.push({ i, n: w, long: /^\d+$/.test(w) && /^[a-z]$/.test(all[i + 1] || '') ? w + all[i + 1] : '' });
    else if (!/^\d{5}$/.test(w) && w.length > 1) words.push({ i, w, extra: w.length <= 3 && /^\d/.test(all[i - 1] || '') });      // "200 bis", "10 krs"
  });
  return { numbers, words };
}

// Everything one country's files know about the question. Each word that was typed has to mean something, or it is another place.
function judge(entry, asked, country, towns, dull) {
  const [kind, name, also, town, part, lat, lon, size, flat] = entry, names = [name, ...also].map((n) => ({ n, w: wordsOf(n) }));
  const where = wordsOf([town, ...(towns[town] || []), part].join(' ')); let score = 0, top = null;
  for (const { n, w } of names) {
    let s = 0, hits = 0, placed = false; const usedNumbers = new Set();
    for (const { w: typed, extra } of asked.words) {
      const here = best(typed, w), there = best(typed, where);
      if (here > 0 && here >= there) { s += here * 3; if (!dull.has(typed)) hits++; } else if (there > 1 || (there && where.length)) { s += there * 2; placed = true; } else if (country.has(typed)) placed = true; else if (dull.has(typed) || extra) s += 0; else { s = -1; break; }
    }
    if (s < 0) continue;
    for (const x of asked.numbers) if (w.includes(x.n)) { usedNumbers.add(x); s += 6; }
    if (!hits && !usedNumbers.size) continue;
    s -= Math.min(3, w.filter((v) => !dull.has(v) && !/^\d+$/.test(v) && !asked.words.some((a) => fits(a.w, v))).length);
    if (!top || s > top.s) top = { s, n, placed, left: asked.numbers.filter((x) => !usedNumbers.has(x)) };
  }
  if (!top) return null; score = top.s; let label = top.n, spot = { lat, lon };
  const wanted = top.left[0];
  if (kind === 's') {
    if (wanted) {
      const door = findDoor(flat, wanted); if (door) { label += ' ' + door.n.toUpperCase().replace(/^(\d+)([A-Z])$/, '$1 $2'); spot = { lat: lat + door.y / 1e5, lon: lon + door.x / 1e5 }; score += door.exact ? 5 : 3; }
    }
  } else if (wanted) return null;                       // a village has no house number of its own
  return { kind, label, town: town === top.n ? '' : town, part, ...spot, score, size, sure: top.placed, doorless: kind === 's' && !!wanted && label === top.n };
}
export function findDoor(flat, { n, long }) {
  let y = 0, x = 0, plain = null, range = null, first = null; const num = parseInt(n, 10);
  for (let i = 0; i < flat.length; i += 3) {
    const own = String(flat[i]); y += flat[i + 1]; x += flat[i + 2]; const spot = { n: own, y, x };
    if (long && own === long) return { ...spot, exact: true };
    if (own === n) plain ||= { ...spot, exact: true };
    const span = /^(\d+)[a-z]?[-–](\d+)/.exec(own); if (span && num >= +span[1] && num <= +span[2] && (num - span[1]) % 2 === 0) range ||= spot;
    if (parseInt(own, 10) === num) first ||= spot;
  }
  return plain || range || first;
}

// → [{ label, detail, lat, lon }], best first. [] when our countries do not know it. Never throws, except when cancelled.
export async function ownSearch(q, { near, signal, most = 6 } = {}) {
  const asked = understand(q); if (!asked.words.length) return [];
  // The country the visitor is probably in comes first. The others are only looked at when it knows nothing, so more countries never make a search heavier.
  const all = brought(), here = all.filter((c) => likely(c, asked, near)), rest = all.filter((c) => !here.includes(c));
  let found = await inCountries(here, asked); if (!found.length) found = await inCountries(rest, asked);
  if (signal?.aborted) throw cancelled();
  const far = (r) => (near ? Math.min(6, distance(near, r) / 20000) : 0), top = Math.max(0, ...found.map((r) => r.score));
  return tidyList(found.filter((r) => r.score >= top - 4).map((r) => ({ ...r, rank: r.score * 2 + r.size / 2 - far(r) })).sort((a, b) => b.rank - a.rank)).slice(0, most);
}
function likely(code, asked, near) {
  const { zone, box } = COUNTRIES[code], named = Object.keys(COUNTRIES).find((c) => asked.words.some(({ w }) => COUNTRIES[c].names.split(' ').includes(w)));
  if (named) return named === code; if (near) return inBox(box, near.lat, near.lon);
  return new Intl.DateTimeFormat().resolvedOptions().timeZone === zone;
}
async function inCountries(codes, asked) {
  return (await Promise.all(codes.map(async (code) => {
    const land = COUNTRIES[code], index = await indexOf(code); if (!index) return [];
    const country = new Set(land.names.split(' ')), dull = new Set(land.dull.split(' ').filter(Boolean)), telling = asked.words.filter(({ w }) => !dull.has(w) && !country.has(w));
    const search = (telling.length ? telling : asked.words).slice(0, 5), seen = new Set(), out = [], look = async (keys) => {
      const lists = await Promise.all([...new Set(keys)].map((k) => shard(code, k).catch(() => [])));
      for (const list of lists) for (const e of list) { const key = e[0] + e[1] + e[5] + e[6]; if (seen.has(key)) continue; seen.add(key); const r = judge(e, asked, country, index.towns || {}, dull); if (r) out.push({ ...r, code }); }
    };
    await look(search.flatMap(({ w }) => shardsFor(index.shards, w)));
    if (!out.length) await look(search.filter(({ w }) => w.length >= 5).slice(0, 2).flatMap(({ w }) => shardsNear(index.shards, w)));
    return out;
  }))).flat();
}
function tidyList(list) {
  const out = [], seen = new Set();
  for (const r of list) {
    const town = r.town.replace(/^(?:Grad|Općina) /, ''), place = [r.part !== town && r.part, town !== r.label && town].filter(Boolean).join(', '), detail = [place, countryName(r.code)].filter(Boolean).join(', '), key = fold(r.label + '|' + detail); if (seen.has(key)) continue;
    seen.add(key); out.push({ label: r.label, detail, lat: Math.round(r.lat * 1e6) / 1e6, lon: Math.round(r.lon * 1e6) / 1e6, doorless: r.doorless, sure: r.sure });
  }
  return out;
}
function countryName(code) { const lang = globalThis.document?.documentElement?.lang || 'en'; try { return new Intl.DisplayNames([lang], { type: 'region' }).of(code.toUpperCase()); } catch { return code.toUpperCase(); } }

// The part of town at a spot. → { label }, or null when our files do not cover it
export async function ownReverse({ lat, lon }) {
  for (const code of countryAt(lat, lon)) {
    const index = await indexOf(code), names = index && tilesFor(index, [lat, lon, lat, lon]); if (!names?.length) continue;
    const { places } = await tile(code, names[0]).catch(() => ({ places: [] })), spot = { lat, lon };
    const near = places.map(([name, town, la, lo]) => ({ name, town, far: distance(spot, { lat: la, lon: lo }) })).filter((p) => p.far < 3000).sort((a, b) => a.far - b.far)[0];
    return { label: near ? [...new Set([near.name, near.town])].filter(Boolean).join(', ') : '' };
  }
  return null;
}

// The countries this website really has files for, by name in the language of the page
export async function ownCountries() { const there = await Promise.all(brought().map(async (c) => (await indexOf(c)) && countryName(c))); return there.filter(Boolean); }
