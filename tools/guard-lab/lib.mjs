// Shared by the guard lab: reading maps, choosing homes, small statistics.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildNetwork, worldAt, findPlaces, placesIn } from '../../src/engine/index.js';
import { pointsOf } from '../../src/engine/network.js';
import { random } from '../../src/guard/noise.js';

export const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEMOS = ['utrecht', 'heidelberg', 'helsinki-kallio'];
// --name value pairs from the command line, numbers as numbers
export const args = () => { const out = {}, a = process.argv.slice(2); for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const v = a[i + 1]; out[a[i].slice(2)] = v === undefined || v.startsWith('--') ? true : (i++, v !== '' && !Number.isNaN(+v) ? +v : v); } return out; };
export const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
// the value below which a share p of the list lies
export const at = (list, p) => { const s = Float64Array.from(list).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
export const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
export const pct = (v, digits = 0) => `${(100 * v).toFixed(digits)}%`;
export const seedOf = (...parts) => { let h = 2166136261; for (const c of parts.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// One map, its network and its places, ready to ask for the world of any home on it.
export function openMap(file, options = {}) {
  const osm = readJson(file), origin = osm.centre || osm.home, net = buildNetwork(osm, origin, options), all = findPlaces(osm, net);
  return { osm, net, worldOf(home, extra = {}) { const w = worldAt(net, home, extra); if (w.ok) w.places = placesIn(w, all); return w; } };
}

// Homes on a small demo map: beside local streets, near enough to the middle that their whole world fits on the map.
export function homesOnDemo(map, count, seed, within = 550) {
  const { net } = map, r = random(seed), [cx, cy] = net.proj.toXY(map.osm.home.lat, map.osm.home.lon), streets = net.ways.filter((w) => w.cls === 'slow' && !w.path && w.name), out = [];
  for (let tries = 0; tries < 4000 && out.length < count; tries++) {
    const line = streets[Math.floor(r() * streets.length)].line, [x, y] = line[Math.floor(r() * line.length)], hx = x + 20 * (r() - 0.5), hy = y + 20 * (r() - 0.5);
    if (Math.hypot(hx - cx, hy - cy) > within || out.some((h) => Math.hypot(h.x - hx, h.y - hy) < 200) || !pointsOf(net).near(hx, hy, 60).length) continue;
    out.push({ ...net.proj.toLatLon(hx, hy), x: hx, y: hy });
  }
  return out;
}
