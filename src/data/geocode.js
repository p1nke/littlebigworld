// Address search, only when somebody presses "search". In the countries of countries.js our own files answer (own.js), and the address
// stays here. What they do not know goes to Photon, and to Nominatim only when Photon gives no answer at all: Nominatim's rules allow
// one question a second for all our visitors together, only on a press of the button, never while typing. See docs/DATA.md.
import { DataError, stopIfCancelled } from './errors.js';
import { askService } from './ask.js';
import { squareOf } from './spot.js';
import { ownSearch, ownReverse } from './own.js';

export const PHOTON = { id: 'photon', name: 'Photon', url: 'https://photon.komoot.io' };
export const NOMINATIM = { id: 'nominatim', name: 'Nominatim', url: 'https://nominatim.openstreetmap.org' };      // OpenStreetMap may ask us to stop: then set this to null
const LANGS = new Set(['en', 'de', 'fr']);            // others get the names as people there write them
const NUMBER_FIRST = new Set(['GB', 'IE', 'US', 'CA', 'AU', 'NZ', 'FR', 'LU', 'IN', 'ZA', 'SG', 'MT']);
const found = new Map();                              // this visit only: typed addresses are never written to the device
const PATIENCE = 6000, PAUSE = 600000; let photonBack = 0;      // a silent Photon is left out for ten minutes, so nobody waits for it twice
export const forgetSearches = () => { found.clear(); photonBack = 0; };

const langOf = (code) => { const l = String(code || '').toLowerCase().split('-')[0]; return LANGS.has(l) ? l : null; };

// One question, one service → the unpacked answer. The same question is not asked twice in a visit.
async function ask(service, path, params, signal, good) {
  const url = `${service.url}${path}?${params}`; if (found.has(url)) return found.get(url);
  const text = await askService(service, url, { signal, timeoutMs: PATIENCE, maxBytes: 2e6 });
  let data; try { data = good(JSON.parse(text)); } catch { /* below */ }
  if (!Array.isArray(data)) throw new DataError('busy', `${service.name} sent something unreadable`);
  found.set(url, data); if (found.size > 40) found.delete(found.keys().next().value);
  return data;
}

// Photon first. Nominatim only when Photon could not answer; "nothing found" is an answer.
async function either(first, second, signal) {
  if (Date.now() >= photonBack) {
    try { return await first(); } catch (e) { if (e.name === 'AbortError' || signal?.aborted || e.code === 'offline' || !NOMINATIM) throw e; photonBack = Date.now() + PAUSE; }
  }
  try { return await second(); } catch (e) { photonBack = 0; throw e; }
}
const photon = (path, params, signal) => ask(PHOTON, path, params, signal, (d) => d.features);
const nominatim = (path, params, lang, signal) => {
  params.set('format', 'jsonv2'); params.set('addressdetails', '1'); if (lang) params.set('accept-language', lang);
  return ask(NOMINATIM, path, params, signal, (d) => (Array.isArray(d) ? d : d.error ? [] : [d]).map(likePhoton));
};
// Nominatim's answer in Photon's words, so the rest of the page does not have to know who answered
export function likePhoton(r) {
  const a = r.address || {}, door = a.house_number && a.road, road = r.addresstype === 'road';
  return { geometry: { coordinates: [Number(r.lon), Number(r.lat)] }, road, properties: {
    type: door ? 'house' : road ? 'street' : 'city', street: door ? a.road : undefined, housenumber: door ? a.house_number : undefined, name: (road && a.road) || r.name || '',
    district: a.suburb || a.city_district || a.neighbourhood, city: a.city || a.town || a.village || a.municipality, county: a.county, state: a.state, postcode: a.postcode, country: a.country, countrycode: (a.country_code || '').toUpperCase() } };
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
  const second = () => {      // the square of 300 m again, with some land around it, as a hint and not a border
    const p = new URLSearchParams({ q, limit: '8', layer: 'address' }); if (params.has('lat')) { const y = +params.get('lat'), x = +params.get('lon'); p.set('viewbox', [x - 0.5, y - 0.3, x + 0.5, y + 0.3].map((v) => v.toFixed(3)).join()); }
    return nominatim('/search', p, lang, signal);
  };
  const out = [], seen = new Set(), number = /\d/.test(q.replace(/\b\d{4,}\b/g, ''));
  for (const f of await either(() => photon('/api', params, signal), second, signal)) {
    const r = readFeature(f), key = r && r.label + '|' + r.detail; if (!r || seen.has(key)) continue;       // a street in many pieces is one street
    seen.add(key); if (f.road && number) r.doorless = true; out.push(r); if (out.length === 6) break;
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
  const second = () => nominatim('/reverse', new URLSearchParams({ lat: s.lat, lon: s.lon, zoom: '14' }), lang, signal);
  const p = (await either(() => photon('/reverse', params, signal), second, signal))[0]?.properties; if (!p) return null;
  const label = [...new Set([p.district || p.locality, p.city || p.county || p.state])].filter(Boolean).join(', ');
  return label ? { label } : null;
}
