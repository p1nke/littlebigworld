// Gets the streets of one neighbourhood from a free Overpass service, straight from the visitor's browser.
// What it may ask, whom, and what they learn: docs/DATA.md.
import { LISTS, AREA_STREET, tidy, hasStreets } from './keep.js';
import { DataError, cancelled, stopIfCancelled, isOffline } from './errors.js';
import { askService, restsFor } from './ask.js';
import { squareOf, boxOf } from './spot.js';
import { getMap, putMap, forgetMaps } from './cache.js';
import { forgetSearches } from './geocode.js';
import { ownMap, forgetOwn } from './own.js';

// Only services whose own rules allow a web page like this one (read in December 2026, see docs/DATA.md).
// overpass-api.de is not here on purpose: it is for the OpenStreetMap community only.
export const SERVERS = [
  { id: 'coffee', name: 'Private.coffee', url: 'https://overpass.private.coffee/api/interpreter', world: true },
  { id: 'dresel', name: 'dresel.systems', url: 'https://ovp.dresel.systems/api/interpreter', box: [34, -25, 72, 45] },      // Europe, perhaps not every country
];
export const MOST_RADIUS = 2500;
const SERVER_S = 20, PATIENCE_MS = 28000, MAX_BYTES = 30e6, MEMORY = 128 * 1024 * 1024;

export function buildQuery(box) {
  const at = `(${box.map((v) => v.toFixed(5)).join(',')})`, any = (key) => `[${key}~"^(${LISTS.want[key].split(' ').join('|')})$"]`;
  const lines = [`way${any('highway')}`, `rel[highway~"${AREA_STREET.source}"]`, `way${any('railway')}`, ...Object.keys(LISTS.want).filter((k) => k !== 'highway' && k !== 'railway').map((k) => `nwr${any(k)}`)];
  // a: the things themselves. b: plus the pieces of big areas, only where they touch the box. Then the points of all lines.
  return `[out:json][timeout:${SERVER_S}][maxsize:${MEMORY}];(${lines.map((l) => l + at + ';').join('')})->.a;(.a;way(r.a)${at};)->.b;(.b;node(w.b););out body qt;`;
}

// onStatus({ step: 'saved' | 'asking' | 'receiving' | 'sorting', server, bytes })
export async function loadArea({ lat, lon, radiusM = 1100, signal, onStatus = () => {}, fresh = false }) {
  stopIfCancelled(signal);
  if (!(radiusM <= MOST_RADIUS)) throw new DataError('too-big', `at most ${MOST_RADIUS} m around the home`);
  const square = squareOf({ lat, lon });
  if (!fresh) {
    const saved = await getMap(square.key, radiusM); stopIfCancelled(signal);
    if (saved) try { const map = JSON.parse(saved.text); onStatus({ step: 'saved' }); return { ...map, cached: true }; } catch { /* damaged: fetch it again */ }
  }
  if (isOffline()) throw new DataError('offline', 'no internet');
  const map = (await ownArea(square, radiusM, signal, onStatus)) || (await fetchArea(square, radiusM, signal, onStatus));
  await putMap(square.key, radiusM, JSON.stringify(map)); stopIfCancelled(signal);
  return { ...map, cached: false };
}

// In the countries we have files for, the website itself has the map, and nobody else is asked. → the map, or null
async function ownArea(square, radiusM, signal, onStatus) {
  const own = await ownMap(boxOf(square, radiusM), signal); if (!own) return null;
  onStatus({ step: 'sorting' }); const kept = tidy(own.elements); if (!hasStreets(kept)) return null;
  return { elements: kept, centre: { lat: square.lat, lon: square.lon }, radius: radiusM, mapDate: own.mapDate, fetchedAt: new Date().toISOString(), source: 'own', attribution: '© OpenStreetMap contributors, ODbL' };
}

// Asks the first service that is not resting, and at most one other. Never both at once.
async function fetchArea(square, radiusM, signal, onStatus) {
  const body = new URLSearchParams({ data: buildQuery(boxOf(square, radiusM)) });     // a plain form: browsers send it without asking first
  const here = SERVERS.filter((s) => s.world || (square.lat > s.box[0] && square.lon > s.box[1] && square.lat < s.box[2] && square.lon < s.box[3])), awake = here.filter((s) => !restsFor(s.id));
  if (!awake.length) throw new DataError('busy', 'all map services asked for a pause', { retryAfterS: Math.min(...here.map((s) => restsFor(s.id))) });
  let first = null;
  for (const server of awake) {
    try {
      onStatus({ step: 'asking', server: server.name });
      const text = await askService(server, server.url, { method: 'POST', body, signal, timeoutMs: PATIENCE_MS, maxBytes: MAX_BYTES, onBytes: (bytes) => onStatus({ step: 'receiving', server: server.name, bytes }) });
      onStatus({ step: 'sorting', server: server.name });
      const { elements, mapDate } = readAnswer(text, server), kept = tidy(elements);
      // a service that has only some countries also answers "nothing" for a real town, so only the whole-world one is believed
      if (!hasStreets(kept)) throw server.world ? new DataError('empty', 'no streets here') : new DataError('busy', `${server.name} has no map of this place`);
      return { elements: kept, centre: { lat: square.lat, lon: square.lon }, radius: radiusM, mapDate, fetchedAt: new Date().toISOString(), source: server.name, attribution: '© OpenStreetMap contributors, ODbL' };
    } catch (e) {
      if (signal?.aborted) throw cancelled();
      if (!(e instanceof DataError) || ['empty', 'too-big', 'offline'].includes(e.code)) throw e;
      first ||= e;
    }
  }
  throw first;
}

// Overpass reports trouble inside a normal answer: `remark` says why it stopped, and what came with it is only half a map.
function readAnswer(text, server) {
  let data; try { data = JSON.parse(text); } catch { throw new DataError('busy', `${server.name} sent something that is not a map`); }
  const remark = String(data?.remark || '');
  if (/out of memory|maxsize/i.test(remark)) throw new DataError('too-big', remark);
  if (/timed out|timeout/i.test(remark)) throw new DataError('timeout', remark);
  if (/error/i.test(remark) || !Array.isArray(data?.elements)) throw new DataError('busy', remark || `${server.name} sent something that is not a map`);
  return { elements: data.elements, mapDate: String(data.osm3s?.timestamp_osm_base || '').slice(0, 10) };
}

// Everything the data part remembers about places somebody looked at. → true when nothing is left on the device
export async function forgetEverything() { forgetSearches(); forgetOwn(); return forgetMaps(); }
