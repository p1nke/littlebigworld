// Fetches the roadworks that cities and road offices publish, and writes one small file per country: node tools/works.mjs --out works
// Run every few days by .github/workflows/works.yml. What each source is, and what it does not say: docs/DATA.md.
//
// { made: '2026-12-30', sources: [{ name, licence, url }], works: [[source, lat, lon, until, name], …] }
// A long work gets a sign every 150 m. Nothing here says whether one can walk past, so the app only shows signs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const APART = 150, MOST = 12, SMALL = 25, SOON = 3;      // metres between signs, signs for one work, too small to show, days ahead
const KY = 110574, kx = (lat) => 111320 * Math.cos((lat * Math.PI) / 180), day = (d) => new Date(d).toISOString().slice(0, 10);
export const dateIn = (text, zone) => (text ? new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(new Date(text)) : '');

export const SOURCES = {
  fi: [
    { name: 'Helsingin kaupunki', licence: 'CC BY 4.0', url: 'https://hri.fi/data/dataset/3fe3e476-0f14-48e5-aa1e-e0d7b70d58b3', read: readHelsinki,
      ask: "https://kartta.hel.fi/ws/geoserver/avoindata/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=avoindata:Kaivuilmoitus_alue&outputFormat=application/json&srsName=EPSG:4326&propertyName=singlegeom,tyo_alkaa,tyo_paattyy,toiminnallinen_kunto,osoite,status" },
    { name: 'Fintraffic', licence: 'CC BY 4.0', url: 'https://www.digitraffic.fi/', read: readFintraffic, ask: 'https://tie.digitraffic.fi/api/traffic-message/v2/roadworks' },
  ],
  hr: [
    { name: 'Grad Zagreb', licence: 'Otvorena dozvola', url: 'https://data.zagreb.hr/dataset/prometnice', read: readZagreb,
      ask: 'https://data.zagreb.hr/dataset/7ff5514d-0a1f-4f6c-86bd-8ed9a3c55eee/resource/e48b6992-add0-45a1-ae95-c5d97d8db259/download/data.json' },
  ],
};

// ---- each source → [{ from, until, name, line | area }], coordinates as [lon, lat], dates as '2026-12-30'

// Permits to dig in streets and parks. The work must be fit for use again on `toiminnallinen_kunto`; the permit itself runs on for months.
export function readHelsinki(data) {
  return data.features.filter((f) => f.geometry && f.properties.status === 'Käynnissä').flatMap(({ geometry: g, properties: p }) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
    .map((rings) => ({ from: p.tyo_alkaa, until: p.toiminnallinen_kunto || p.tyo_paattyy, name: short(p.osoite), area: rings[0] })));
}
// Works on national roads. Only those that say something about people on foot, or that close the road: a lowered speed limit is no reason for a sign.
export const FOR_WALKERS = /pedestrian|road closed|closed to all/;
export function readFintraffic(data) {
  return data.features.filter((f) => f.geometry).flatMap(({ geometry: g, properties: p }) => (p.announcements || []).flatMap((a) => a.roadWorkPhases || []).filter((w) => (w.restrictions || []).some((r) => FOR_WALKERS.test(r.type)))
    .flatMap((w) => (g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : [])
      .map((line) => ({ from: dateIn(w.timeAndDuration?.startTime, 'Europe/Helsinki'), until: dateIn(w.timeAndDuration?.endTime, 'Europe/Helsinki'), name: short(w.locationDetails?.roadAddressLocation?.primaryPoint?.roadName || (w.location?.description || '').split(/[,\n]/)[0]), line }))));
}
export function readZagreb(data) {
  return data.filter((r) => r.type === 'ROAD_CLOSED' && r.subtype === 'ROAD_CLOSED_CONSTRUCTION' && r.polyline).map((r) => {
    const n = r.polyline.trim().split(/\s+/).map(Number), line = []; for (let i = 1; i < n.length; i += 2) line.push([n[i], n[i - 1]]);
    return { from: dateIn(r.expectedStartTime, 'Europe/Zagreb'), until: dateIn(r.expectedEndTime, 'Europe/Zagreb'), name: short(r.street), line };
  });
}
const short = (s) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > 60 ? t.slice(0, 57).replace(/[\s,]+\S*$/, '') + ' …' : t; };

// ---- where the signs stand
export function signsFor({ line, area }) {
  const pts = line || area, k = kx(pts[0][1]), flat = pts.map(([lon, lat]) => [lon * k, lat * KY]), xs = flat.map((p) => p[0]), ys = flat.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), back = ([x, y]) => [+(y / KY).toFixed(5), +(x / k).toFixed(5)];
  if (line) {
    const long = flat.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - flat[i - 1][0], p[1] - flat[i - 1][1]) : 0), 0), n = Math.min(MOST, Math.max(1, Math.round(long / APART))), out = [];
    let at = 0, i = 1; for (let j = 0; j < n; j++) { const want = ((j + 0.5) / n) * long; let step; while (i < flat.length - 1 && at + (step = Math.hypot(flat[i][0] - flat[i - 1][0], flat[i][1] - flat[i - 1][1])) < want) { at += step; i++; }
      step = Math.hypot(flat[i]?.[0] - flat[i - 1][0], flat[i]?.[1] - flat[i - 1][1]) || 1; const t = Math.min(1, (want - at) / step); out.push(back(flat[i] ? [flat[i - 1][0] + (flat[i][0] - flat[i - 1][0]) * t, flat[i - 1][1] + (flat[i][1] - flat[i - 1][1]) * t] : flat[i - 1])); }
    return out;
  }
  if (Math.max(w, h) < SMALL) return [];
  const inside = (x, y) => { let q = false; for (let i = 0, j = flat.length - 1; i < flat.length; j = i++) if (flat[i][1] > y !== flat[j][1] > y && x < ((flat[j][0] - flat[i][0]) * (y - flat[i][1])) / (flat[j][1] - flat[i][1]) + flat[i][0]) q = !q; return q; };
  // the widest piece of each cut through the area; cuts 150 m apart, along its longer side
  const tall = h > w, lo = tall ? Math.min(...ys) : Math.min(...xs), size = Math.max(w, h), n = Math.min(MOST, Math.max(1, Math.round(size / APART))), out = [];
  for (let j = 0; j < n; j++) {
    const c = lo + ((j + 0.5) / n) * size, cuts = []; for (let i = 1; i < flat.length; i++) { const [a, b] = tall ? [1, 0] : [0, 1], p = flat[i - 1], q = flat[i]; if (p[a] > c !== q[a] > c) cuts.push(p[b] + ((q[b] - p[b]) * (c - p[a])) / (q[a] - p[a])); }
    cuts.sort((a, b) => a - b); let best = null; for (let i = 1; i < cuts.length; i += 2) if (!best || cuts[i] - cuts[i - 1] > best[1] - best[0]) best = [cuts[i - 1], cuts[i]];
    if (best) { const m = (best[0] + best[1]) / 2, spot = tall ? [m, c] : [c, m]; if (inside(...spot)) out.push(back(spot)); }
  }
  return out;
}

export function fileOf(read, today) {
  const soon = day(new Date(today).getTime() + SOON * 864e5), works = [], seen = new Set();
  read.forEach(({ works: list }, s) => { for (const w of list) if (w.until && w.until >= today && (!w.from || w.from <= soon)) for (const [lat, lon] of signsFor(w)) { const key = lat.toFixed(4) + lon.toFixed(4); if (seen.has(key)) continue; seen.add(key); works.push([s, lat, lon, w.until, w.name]); } });
  return { made: today, sources: read.map(({ source: { name, licence, url } }) => ({ name, licence, url })), works: works.sort((a, b) => a[1] - b[1] || a[2] - b[2]) };
}

async function get(source) {
  const res = await fetch(source.ask, { headers: { 'user-agent': 'littlebigworld (github.com/p1nke/littlebigworld)', 'digitraffic-user': 'littlebigworld', accept: 'application/json' }, signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`${source.name} answered ${res.status}`); return res.json();
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) {
  const out = process.argv[process.argv.indexOf('--out') + 1] || 'works', today = day(Date.now()); mkdirSync(out, { recursive: true });
  for (const [code, sources] of Object.entries(SOURCES)) {
    const read = [];
    for (const source of sources) {
      const data = await get(source), works = source.read(data); read.push({ source, works });      // one source that fails stops everything: the last good files stay
      if (source.read === readFintraffic) { const n = {}; for (const f of data.features) for (const a of f.properties.announcements || []) for (const w of a.roadWorkPhases || []) for (const r of w.restrictions || []) n[r.type] = (n[r.type] || 0) + 1; console.log('restrictions', JSON.stringify(n)); }
    }
    const file = fileOf(read, today), text = JSON.stringify(file); writeFileSync(join(out, `${code}.json`), text);
    console.log(code, sources.map((s, i) => `${s.name}: ${read[i].works.length} works, ${file.works.filter((w) => w[0] === i).length} signs`).join('; '), `${Math.round(text.length / 1024)} kB`);
  }
}
