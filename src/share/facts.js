// What a picture may know. Everything drawn or written comes from here, so this is the one place to check for leaks.
import { placesIn } from '../engine/places.js';
import { sharedSpot, worldFromSpot } from './spot.js';
import { PITCH_HA, shareWord } from '../ui/model.js';

// 'about 55': close enough to picture it, and it cannot disagree with the app over one pitch
export const roughly = (n) => (n < 20 ? Math.max(1, Math.round(n)) : n < 100 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10);
const WALL = 60;       // shorter bits of road are not worth a mention, metres

// kind: 'spot'    the real shape, drawn from a spot that many homes share (the default)
//       'drawing' too few homes share a spot: rough numbers and a made-up shape that says so
//       'home'    the parent chose to show the home
export function cardFacts(world, { showStreets = false, showHome = false } = {}) {
  if (!world?.ok) return null;
  if (showHome) return { kind: 'home', streets: true, ...numbers(world), world, warn: 'share.warn.home', note: 'share.card.noteHome' };
  const spot = sharedSpot(world), seen = spot && worldFromSpot(world, spot);
  if (!seen) return { kind: 'drawing', streets: false, pitches: coarse(world.hectares / PITCH_HA), share: shareWord(coarseShare(world.share)), rule: ruleOf(world), limitM: world.options.limitM, roads: null, held: null, world: null, warn: 'share.private.drawing', note: 'share.card.noteDrawing' };
  seen.places = movedPlaces(world, seen);
  const n = numbers(seen); if (!showStreets) n.roads = null;
  return { kind: 'spot', streets: !!showStreets, ...n, world: seen, warn: showStreets ? 'share.warn.streets' : 'share.private.spot', note: 'share.card.noteSpot' };
}

const ruleOf = (w) => w.options.cross;
function numbers(w) {
  const walls = w.walls.filter((x) => x.metres >= WALL);
  return { pitches: roughly(w.hectares / PITCH_HA), share: shareWord(w.share), rule: ruleOf(w), limitM: w.options.limitM, held: walls.length, roads: [...new Set(walls.map((x) => x.name).filter(Boolean))] };
}
// These two come from the real home, so they are rounded hard: exact ones leave two homes in a known neighbourhood.
const coarse = (n) => (n < 15 ? 10 : Math.round(n / 10) * 10);
const coarseShare = (s) => (s >= 0.875 ? 0.9 : Math.max(0.25, Math.round(s * 4) / 4));

// The same places, seen from the spot instead of from the home.
function movedPlaces(from, to) {
  const move = (x, y) => { const p = from.net.proj.toLatLon(x, y); return to.net.proj.toXY(p.lat, p.lon); };
  return placesIn(to, (from.places || []).map((p) => { const [x, y] = move(p.x, p.y); return { ...p, x, y, ring: p.ring ? p.ring.map(([a, b]) => move(a, b)) : null }; }));
}
