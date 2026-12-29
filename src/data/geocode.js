// Address search, only when somebody presses "search". In the countries of countries.js our own files answer (own.js), and the address
// stays here. What they do not know goes to Photon; why not Nominatim: docs/DATA.md.
import { DataError, stopIfCancelled } from './errors.js';
import { askService } from './ask.js';
import { squareOf } from './spot.js';
import { ownSearch, ownReverse } from './own.js';

export const PHOTON = { id: 'photon', name: 'Photon', url: 'https://photon.komoot.io' };
const LANGS = new Set(['en', 'de', 'fr']);            // others get the names as people there write them
const NUMBER_FIRST = new Set(['GB', 'IE', 'US', 'CA', 'AU', 'NZ', 'FR', 'LU', 'IN', 'ZA', 'SG', 'MT']);
const found = new Map();                              // this visit only: typed addresses are never written to the device
export const forgetSearches = () => found.clear();

const langOf = (code) => { const l = String(code || '').toLowerCase().split('-')[0]; return LANGS.has(l) ? l : null; };

async function ask(path, params, signal) {
  const url = `${PHOTON.url}${path}?${params}`; if (found.has(url)) return found.get(url);
  const text = await askService(PHOTON, url, { signal, timeoutMs: 12000, maxBytes: 2e6 });
  let data; try { data = JSON.parse(text); } catch { /* below */ }
  if (!Array.isArray(data?.features)) throw new DataError('busy', 'Photon sent something unreadable');
  found.set(url, data.features); if (found.size > 40) found.delete(found.keys().next().value);
  return data.features;
}

// → [{ label, detail, lat, lon }], best first; [] when nothing fits. `own` on the list says our files answered; with
// `everywhere` they are left out. `near` only as a square of 300 m, like everywhere else.
export async function searchAddress(text, { lang, near, signal, everywhere = false } = {}) {
  stopIfCancelled(signal);
  const q = String(text ?? '').normalize('NFC').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 200); if (!q) return [];
  if (!everywhere) { const mine = await ownSearch(q, { near, signal }); if (mine.length) return Object.assign(mine, { own: true }); }
  const params = new URLSearchParams({ q, limit: '8' }), l = langOf(lang); if (l) params.set('lang', l);
  if (Number.isFinite(near?.lat) && Number.isFinite(near?.lon)) { const s = squareOf(near); params.set('lat', s.lat); params.set('lon', s.lon); }
  for (const layer of ['house', 'street', 'locality', 'district', 'city']) params.append('layer', layer);
  const out = [], seen = new Set();
  for (const f of await ask('/api', params, signal)) {
    const r = readFeature(f), key = r && r.label + '|' + r.detail; if (!r || seen.has(key)) continue;       // a street in many pieces is one street
    seen.add(key); out.push(r); if (out.length === 6) break;
  }
  return out;
}

function readFeature(f) {
  const p = f?.properties || {}, [lon, lat] = f?.geometry?.coordinates || []; if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const road = p.street || (p.housenumber ? p.name : ''), door = road && p.housenumber ? (NUMBER_FIRST.has(p.countrycode) ? `${p.housenumber} ${road}` : `${road} ${p.housenumber}`) : road;
  const label = (p.type === 'house' || p.housenumber) && door ? door : p.name || door; if (!label) return null;
  const town = [p.postcode, p.city || p.county].filter(Boolean).join(' '), named = p.name && p.name !== label && p.name !== road ? p.name : '';
  const detail = [...new Set([named, p.district || p.locality, town, !p.city && p.state, p.country])].filter((v) => v && v !== label).join(', ');
  return { label, detail, lat, lon };
}

// The part of town for "use my location". Sends only the 300 m square, so it cannot name the street. → { label } or null
export async function reverse({ lat, lon, lang, signal }) {
  const mine = await ownReverse({ lat, lon }).catch(() => null); if (mine) return mine.label ? { label: mine.label } : null;
  const s = squareOf({ lat, lon }), params = new URLSearchParams({ lat: s.lat, lon: s.lon, radius: '1', limit: '1' }), l = langOf(lang); if (l) params.set('lang', l);
  for (const layer of ['house', 'street']) params.append('layer', layer);
  const p = (await ask('/reverse', params, signal))[0]?.properties; if (!p) return null;
  const label = [...new Set([p.district || p.locality, p.city || p.county || p.state])].filter(Boolean).join(', ');
  return label ? { label } : null;
}
