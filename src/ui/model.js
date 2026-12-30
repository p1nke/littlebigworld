// What the page says about a world. No page in here, only sums and choices, so all of it can be tested.
import { mayCross } from '../engine/rules.js';

export const PITCH_HA = 0.714;                       // a football pitch of 105 by 68 metres
const PACE = 60;                                     // metres a minute: a child's pace, slower than a grown-up's 80
export const FAR = { min: 300, max: 1500, step: 100 };

export const pitches = (hectares) => Math.round(hectares / PITCH_HA);
export const minutes = (metres) => Math.max(1, Math.round(metres / PACE));
export const tidyMetres = (metres) => Math.max(10, Math.round(metres / 10) * 10);
export const tidyHectares = (ha) => (ha < 10 ? Math.round(ha * 10) / 10 : Math.round(ha));

// "About a third" says more than 29%. Returns the name of the sentence to use.
const FRACTIONS = [['tenth', 0.1], ['fifth', 0.2], ['quarter', 0.25], ['third', 1 / 3], ['half', 0.5], ['twothirds', 2 / 3], ['threequarters', 0.75], ['most', 0.9]];
export function shareWord(share) {
  if (share >= 0.97) return 'all';
  if (share < 0.07) return 'tiny';
  return FRACTIONS.reduce((best, f) => (Math.abs(f[1] - share) < Math.abs(best[1] - share) ? f : best))[0];
}

export function answerOf(world) {
  return { now: pitches(world.hectares), all: Math.max(pitches(world.possible), pitches(world.hectares)), hectares: tidyHectares(world.hectares), share: shareWord(world.share), noPavement: world.noPavement || null };
}

// Kindergartens and primary schools first (the owner asked for them by name), then playgrounds, then the rest.
export const KIND_ORDER = ['kindergarten', 'primary', 'playground', 'school', 'park', 'library', 'pitch', 'ice_cream', 'shop', 'water_play', 'toilets'];
const rank = (kind) => { const i = KIND_ORDER.indexOf(kind); return i < 0 ? KIND_ORDER.length : i; };

// Places of one status, in the order above and nearest first. Nameless ones of a kind right next to each other
// (four pitches on one sports ground) become one line, `n` says how many.
export function listPlaces(places, status) {
  const out = [];
  for (const p of places.filter((q) => q.status === status).sort((a, b) => rank(a.kind) - rank(b.kind) || a.metres - b.metres)) {
    const twin = !p.name && out.find((o) => o.place.kind === p.kind && !o.place.name && Math.hypot(o.place.x - p.x, o.place.y - p.y) < 90);
    if (twin) { twin.n++; twin.ids.push(p.id); } else out.push({ place: p, n: 1, ids: [p.id] });
  }
  return out;
}

// The lines worth showing before "show more": up to two of each of the first three kinds, then the nearest of every other kind.
export function shortList(rows, room = 6) {
  if (rows.length <= room + 1) return rows;          // hiding a single line behind a button helps nobody
  const seen = {}, keep = new Set();
  for (const r of rows) { const k = r.place.kind, n = (seen[k] = (seen[k] || 0) + 1); if (n <= (rank(k) < 3 ? 2 : 1) && keep.size < room) keep.add(r); }
  for (const r of rows) if (keep.size < room) keep.add(r);
  return rows.filter((r) => keep.has(r));
}

// Which of the kinds people asked for by name are not on the map at all within the walk?
export const missingKinds = (places) => ['kindergarten', 'primary', 'playground'].filter((k) => !places.some((p) => p.kind === k && p.status !== 'far'));

// The fast roads on a walk that this child may not cross, each name once. '' = the map gives no name.
// At a junction the map cannot say which of the roads was crossed, so one is enough: a road already in the list,
// or else the one that hems them in the most (`walls` comes longest first).
export function roadsInTheWay(walk, cross, walls = []) {
  const spots = (walk?.crosses || []).filter((c) => !mayCross(cross, c.control)).map((c) => (c.names.length ? c.names : ['']));
  const names = new Set(spots.filter((n) => n.length === 1).map((n) => n[0]));
  for (const n of spots) if (!n.some((x) => names.has(x))) names.add(walls.map((w) => w.name).find((x) => n.includes(x)) ?? n[0]);
  return [...names];
}

// What a new crossing opens, as short lines: named places by name, nameless ones counted by kind.
export function opensList(places) {
  const rows = new Map();
  for (const p of [...places].sort((a, b) => rank(a.kind) - rank(b.kind))) {
    const key = p.name ? p.kind + '|' + p.name : p.kind, r = rows.get(key);
    if (r) r.n++; else rows.set(key, { kind: p.kind, name: p.name || '', n: 1 });
  }
  return [...rows.values()];
}

// A crossing is worth a button when it adds at least one pitch or opens a place.
// In a big world one pitch more is no news: a crossing is worth showing when it adds 3 in 100, or opens up a place.
export const worthTrying = (c, hectares = 0) => !!c && ((pitches(c.gain) >= 1 && c.gain >= hectares * 0.03) || c.opens.length > 0);

// How many metres of map are needed around the home for a walk this long.
export const radiusFor = (limitM) => Math.max(1100, limitM + 200);
