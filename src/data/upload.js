// Opens a saved map from the visitor's own device: Overpass JSON, or an .osm file from openstreetmap.org → Export.
// Nothing is sent anywhere.
import { DataError } from './errors.js';
import { tidy, hasStreets } from './keep.js';

const MOST_BYTES = 80e6;

// → map data like everywhere else, with `home` in the middle of the map as a first guess
export async function parseUpload(file) {
  if (file.size > MOST_BYTES) throw new DataError('too-big', `more than ${MOST_BYTES / 1e6} MB`);
  const text = (await file.text()).replace(/^\uFEFF/, '').trimStart();
  let raw; try { raw = text[0] === '<' ? readXml(text) : JSON.parse(text); } catch { /* below */ }
  if (!Array.isArray(raw?.elements)) throw new DataError('bad-file', 'neither Overpass JSON nor an .osm file');
  const elements = tidy(raw.elements); if (!hasStreets(elements)) throw new DataError('empty', 'no streets in this file');
  const b = raw.bounds || spread(elements), centre = raw.centre || { lat: (b[0] + b[2]) / 2, lon: (b[1] + b[3]) / 2 };
  // without stated bounds nobody knows where the map was cut, so no radius: a wrong one would hide cut-off roads
  const radius = !raw.radius && !raw.bounds ? undefined : Math.round(raw.radius || Math.min((b[2] - b[0]) * 55287, (b[3] - b[1]) * 55660 * Math.cos((centre.lat * Math.PI) / 180)));
  return { elements, centre, radius, home: raw.home || centre, name: raw.name || '', mapDate: raw.mapDate || String(raw.osm3s?.timestamp_osm_base || '').slice(0, 10), fetchedAt: null, source: 'file', attribution: '© OpenStreetMap contributors, ODbL' };
}

// Where most points lie; long roads and rivers stick out, so the outer 5% on each side do not count.
function spread(elements) {
  const nodes = elements.filter((e) => e.type === 'node'), at = (key, p) => { const v = nodes.map((n) => n[key]).sort((a, b) => a - b); return v[Math.floor(p * (v.length - 1))]; };
  return [at('lat', 0.05), at('lon', 0.05), at('lat', 0.95), at('lon', 0.95)];
}

// .osm files are flat and simple, so reading tag by tag is enough. It also keeps a hostile file from doing anything clever.
const NAMED = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const plain = (s) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, x, n) => (n ? NAMED[n] ?? all : +(d || '0x' + x) <= 0x10ffff ? String.fromCodePoint(+(d || '0x' + x)) : all));
function readXml(text) {
  if (!/<osm[\s>]/.test(text.slice(0, 2000))) return null;
  const elements = []; let now = null, bounds = null;
  for (const [, close, tag, rest] of text.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)(node|way|relation|nd|tag|member|bounds)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    if (close) { if (tag === now?.type) now = null; continue; }
    const a = {}; for (const [, k, q1, q2] of rest.matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[k] = plain(q1 ?? q2);
    if (tag === 'bounds') bounds = ['minlat', 'minlon', 'maxlat', 'maxlon'].map((k) => +a[k]);
    else if (tag === 'nd') now?.nodes?.push(+a.ref);
    else if (tag === 'member') now?.members?.push({ type: a.type, ref: +a.ref, role: a.role || '' });
    else if (tag === 'tag') { if (now) (now.tags ||= {})[a.k] = a.v; }
    else {
      now = { type: tag, id: +a.id, ...(tag === 'node' ? { lat: +a.lat, lon: +a.lon } : tag === 'way' ? { nodes: [] } : { members: [] }) };
      if (a.action !== 'delete') elements.push(now); if (rest.endsWith('/')) now = null;
    }
  }
  return { elements, bounds: bounds?.every(Number.isFinite) ? bounds : null };
}
