// Roadworks that cities and road offices publish (tools/works.mjs). One small file for a whole country, from this website's own
// address, so nobody learns which street is looked at. They are only signs on the map: no source says whether one can walk past.
import { countryAt, ownPlace } from './own.js';

const OLD = 21, PATIENCE = 8000; const files = new Map();      // days after which a file nobody has made again is not believed any more
export const forgetWorks = () => files.clear();                // for tests
const load = (code) => { if (!files.has(code)) files.set(code, fetch(new URL(`../works/${code}.json`, ownPlace()), { credentials: 'omit', signal: AbortSignal.timeout(PATIENCE) }).then((r) => (r.ok ? r.json() : null)).catch(() => { files.delete(code); return null; })); return files.get(code); };

// → [{ lat, lon, until, name, source }] around a home, nearest first. Never throws; [] when there is nothing to tell.
export async function worksNear({ lat, lon }, metres = 1000, today = new Date().toISOString().slice(0, 10)) {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180), out = [];
  for (const code of countryAt(lat, lon)) {
    const f = await load(code); if (!Array.isArray(f?.works) || !Array.isArray(f.sources) || !(Date.parse(today) - Date.parse(f.made) < OLD * 864e5)) continue;
    for (const [s, la, lo, until, name] of f.works) { const d = Math.hypot((la - lat) * 110574, (lo - lon) * kx); if (d <= metres && until >= today) out.push({ lat: la, lon: lo, until, name: String(name || ''), source: f.sources[s]?.name || '', d }); }
  }
  return out.sort((a, b) => a.d - b.d).map(({ d, ...w }) => w);
}
