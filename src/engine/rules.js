// What counts as a fast road, a slow street, a barrier and a crossing. Every judgement in the project lives here.
//
// Two groups of roads, because the same number on a sign means different things:
//   through roads (trunk … tertiary)  fast from `fastFrom`; fast when the map gives no speed
//   local streets (residential, …)    fast from `fastFrom` + 10; slow when the map gives no speed
// Miles: 30 mph is 48 km/h, so at the default a British main road at 30 is fast and a street of houses at 30 is slow; 25 mph is 40.
// The odd one out is `unclassified` with no speed: slow inside a town, fast in the countryside, and always marked `unsure`.
// A parent knows their own streets better than any map, so `overrides` beats every rule here.

export const CROSS = { none: 0, signals: 1, marked: 2, anywhere: 3 };   // how brave the child may be
const CONTROL_RANK = { signals: 1, marked: 2, none: 3 };                // how brave a crossing asks them to be
export const mayCross = (mode, control) => CROSS[mode] >= CONTROL_RANK[control];

export const DEFAULTS = {
  limitM: 800,        // longest walk from home
  cross: 'signals',   // none | signals | marked | anywhere
  fastFrom: 40,       // km/h: this limit and above counts as fast
  unsureIs: 'auto',   // roads the map is unsure about: auto (slow in town, fast outside) | fast | slow
  overrides: null,    // what the parent says: { ways: { [wayId]: 'slow' | 'fast' }, crossings: { [nodeId]: 'signals' | 'marked' | 'none' }, sites: [[lat, lon]] = construction sites nobody can walk past }
};
export const LOCAL_EXTRA = 10;

const MAIN = { trunk: 80, trunk_link: 80, primary: 50, primary_link: 50, secondary: 50, secondary_link: 50, tertiary: 50, tertiary_link: 50 };
const STREET = new Set(['residential', 'living_street', 'service', 'road', 'unclassified']);
const PATH = new Set(['pedestrian', 'footway', 'path', 'track', 'cycleway', 'steps', 'bridleway', 'corridor', 'platform']);
const BUS_ONLY = { busway: 50, bus_guideway: 80 };          // no pavement, but people do cross them at lights
const RAIL = new Set(['rail', 'light_rail', 'narrow_gauge', 'subway', 'preserved', 'funicular']);

// Speeds. A sign may say a number, a word or a country's rule (`FI:urban`). Whenever there is a choice, the highest one counts:
// the other direction, other lanes, other hours. So a limit that holds only in school hours never makes a road slow.
const MPH = 1.609;
const WORD = { walk: 7, living_street: 7, pedestrian: 7, pedestrian_zone: 20, bicycle_road: 30, urban: 50, built_up: 50, rural: 90, extraurban: 90, trunk: 110, expressway: 110, motorway: 130, none: 130, national: 97, nsl_restricted: 48, nsl_single: 97, nsl_dual: 113 };
const URBAN = { ru: 60, gb: 48, uk: 48, us: 48 }, RURAL = { de: 100, at: 100, gb: 97, uk: 97, us: 89, se: 70, nl: 80, fi: 80, dk: 80, no: 80, fr: 80, ch: 80, ie: 80 };
const inMiles = (country) => country === 'gb' || country === 'uk' || country === 'us';

// One sign: '50', '30 mph', 'FI:urban', 'DE:zone:30', 'zone20', 'walk' → km/h, or null when it says nothing about speed ('sign', '2011 survey')
function readLimit(text, country = '') {
  let v = text.trim().toLowerCase(); const c = v.match(/^([a-z]{2})(?:[-_][a-z]{2,3})?:\s*(.+)$/);
  if (c) { country = c[1]; v = c[2].trim(); }
  const m = v.match(/^(zone)?[\s:_]*(\d{1,3}(?:\.\d+)?)\s*(mph|km\/h|kmh|kph)?$/);
  if (m) { const n = +m[2]; return n > 0 ? Math.round(m[3] === 'mph' || (!m[3] && inMiles(country)) ? n * MPH : n) : null; }
  if (v === 'urban') return URBAN[country] || WORD.urban;
  if (v === 'rural') return RURAL[country] || WORD.rural;
  return WORD[v] ?? null;
}
function highest(value, country) {
  let always = null, sometimes = null;
  for (const s of String(value).replace(/\([^)]*\)/g, '').split(/[;|,]/)) { const n = readLimit(s.replace(/@.*/, ''), country); if (n === null) continue; if (s.includes('@')) sometimes = Math.max(sometimes, n); else always = Math.max(always, n); }
  return always === null ? null : Math.max(always, sometimes);
}

export function parseSpeed(tags) {
  const from = (tags['maxspeed:type'] || tags['source:maxspeed'] || tags['zone:maxspeed'] || '').match(/^([A-Za-z]{2}):/), country = from ? from[1].toLowerCase() : '';
  let top = null;
  for (const key of ['maxspeed', 'maxspeed:forward', 'maxspeed:backward', 'maxspeed:lanes']) if (tags[key]) { const n = highest(tags[key], country); if (n !== null && (top === null || n > top)) top = n; }
  // at some hours it may be faster than the plain sign says; slower hours change nothing
  if (top !== null && tags['maxspeed:conditional']) { top = Math.max(top, highest(String(tags['maxspeed:conditional']).replace(/\([^)]*\)/g, '').replace(/@[^;|]*/g, ''), country)); }
  if (top !== null || !(tags['zone:maxspeed'] || tags['maxspeed:type'] || tags['source:maxspeed'] || tags['zone:traffic'])) return top;
  for (const key of ['zone:maxspeed', 'maxspeed:type', 'source:maxspeed', 'zone:traffic']) if (tags[key]) { const n = highest(tags[key]); if (n !== null) return n; }
  return null;
}
// A main road signed slow in one direction only: the map is silent about the other half, and that half may be fast.
const oneWaySigned = (t) => !t.maxspeed && !t['maxspeed:forward'] !== !t['maxspeed:backward'] && !/^(yes|true|1|-1|reverse)$/.test(t.oneway || '') && t.junction !== 'roundabout';
const changingSigns = (t) => /signals|variable/.test(t.maxspeed || '') || (t['maxspeed:variable'] && t['maxspeed:variable'] !== 'no');

// At what height does a way run? Two ways that cross on the drawing without sharing a point really meet, unless this says otherwise.
const LEVELS = new Map(), GROUND = { kind: '', z: 0, floor: 0 }; LEVELS.set('0/0', GROUND);
export function levelOf(t) {
  if (!t.bridge && !t.tunnel && !t.layer && !t.covered && !t.level && !t.location) return GROUND;
  const under = /^(underground|underwater)$/.test(t.location || ''), over = /^(roof|overhead|elevated|bridge)$/.test(t.location || '');
  const kind = (t.bridge && !/^(no|boardwalk|low_water_crossing)$/.test(t.bridge)) || over ? 'bridge' : (t.tunnel && !/^(no|building_passage|passage|culvert|avalanche_protector)$/.test(t.tunnel)) || under ? 'tunnel'
    : /passage/.test(t.tunnel || '') ? 'passage' : (t.covered && t.covered !== 'no') || t.tunnel === 'avalanche_protector' ? 'covered' : '';
  const layer = parseFloat(t.layer), z = Number.isFinite(layer) ? layer : kind === 'bridge' ? 1 : kind === 'tunnel' ? -1 : 0, floor = /^-?\d+(\.\d+)?$/.test(t.level || '') ? +t.level : 0;
  const key = kind + z + '/' + floor; let l = LEVELS.get(key); if (!l) LEVELS.set(key, l = { kind, z, floor }); return l;
}
// Is `other` clearly above or below the road or railway `road`? A road that runs through a building has paths on top of it;
// a path that goes through a building and then meets a road outside is on the ground.
export function apart(road, other) {
  if (road === other) return false;
  if (road.z !== other.z || road.floor !== other.floor) return true;
  return road.kind !== (other.kind === 'passage' && road.kind !== 'passage' ? '' : other.kind);
}

// → null (ignore) or { cls: 'slow'|'fast'|'rail'|'motorway', wall, speed, speedKnown, unsure, pave: [left, right] }
// wall: never to be crossed on the ground, not even at lights. Slip roads and expressways are fast roads nobody may walk along.
// ctx: { id, builtUp } – the way's id (for overrides) and whether it runs through a dense street network
export function classifyWay(tags, opts = DEFAULTS, ctx = {}) {
  const h = tags.highway, r = tags.railway, none = [false, false];
  if (!h) return RAIL.has(r) && levelOf(tags).kind !== 'tunnel' ? { cls: 'rail', wall: true, speed: null, speedKnown: false, unsure: false, pave: none } : null;
  if (tags.area === 'yes' && !PATH.has(h)) return null;
  const footOk = /^(yes|designated|permissive|destination)$/.test(tags.foot || ''), shut = /^(no|private)$/.test(tags.foot || '') || (/^(no|private|military|permit)$/.test(tags.access || '') && !footOk);
  if (PATH.has(h) && tags.motorroad !== 'yes') return shut || tags.indoor === 'yes' ? null : { cls: 'slow', wall: false, speed: null, speedKnown: true, unsure: false, path: true, pave: [true, true] };
  const read = parseSpeed(tags), speed = h in MAIN && read < MAIN[h] && oneWaySigned(tags) ? null : read, known = speed !== null, said = opts.overrides?.ways?.[ctx.id];
  if (h === 'motorway' || h === 'raceway') return { cls: 'motorway', wall: true, speed, speedKnown: known, unsure: false, pave: none };
  if (h === 'motorway_link' || tags.motorroad === 'yes') return { cls: 'motorway', wall: false, speed: speed ?? 80, speedKnown: known, unsure: false, pave: none };
  if (h in MAIN || STREET.has(h) || h in BUS_ONLY) {
    const bus = h in BUS_ONLY, main = h in MAIN || bus, unsure = !known && !changingSigns(tags) && (h === 'unclassified' || h === 'road');
    const v = known ? speed : changingSigns(tags) ? 80 : bus ? BUS_ONLY[h] : main ? MAIN[h] : unsure ? (ctx.builtUp ? 30 : 80) : 30;
    let fast = v >= opts.fastFrom + (main ? 0 : LOCAL_EXTRA);
    if (unsure && opts.unsureIs !== 'auto') fast = opts.unsureIs === 'fast';
    if (said) fast = said === 'fast';
    if (fast) return { cls: 'fast', wall: false, speed: v, speedKnown: known, unsure: unsure && !said, pave: bus && !tags.sidewalk ? none : pavements(tags, v) };
    if (shut || bus && !footOk) return null;
    if (h === 'service' && levelOf(tags).kind === 'tunnel' && !footOk) return null;    // the way down to a garage, not a walk under the road
    return { cls: 'slow', wall: false, speed: v, speedKnown: known, unsure: unsure && !said, pave: [true, true] };
  }
  return null;
}

// May a child walk along each side of this fast road? No pavement on the map means yes in town, no at 70 and above.
function pavements(tags, speed) {
  if (tags.foot === 'no' || tags.foot === 'use_sidepath') return [false, false];
  const s = tags.sidewalk, L = tags['sidewalk:left'], R = tags['sidewalk:right'], B = tags['sidewalk:both'];
  if (s === 'no' || s === 'none' || B === 'no') return [false, false];
  if (s === 'left') return [true, false];
  if (s === 'right') return [false, true];
  if (L === 'no' || R === 'no') return [L !== 'no', R !== 'no'];
  if (s || L || R || B) return [true, true];
  return speed >= 70 ? [false, false] : [true, true];
}

// What helps you cross at this point on a road? signals | marked | none
export function crossingControl(tags = {}) {
  const c = ((tags.crossing || '') + ';' + (tags.crossing_ref || '')).toLowerCase(), lights = tags['crossing:signals'], lines = tags['crossing:markings'];
  if (saysNoHelp(tags)) return 'none';
  if (lights !== 'no' && ((tags.highway === 'traffic_signals' && !NOT_FOR_WALKERS.test(tags.traffic_signals || '')) || /traffic_signals|traffic_lights|pelican|toucan|puffin|pegasus/.test(c) || (lights && lights !== 'no'))) return 'signals';
  if (lines !== 'no' && (/zebra|tiger|uncontrolled|(^|;)(marked|controlled)/.test(c) || lines)) return 'marked';
  return 'none';
}
const NOT_FOR_WALKERS = /emergency|ramp_meter|blink|level_crossing|priority/;      // lights that never stop cars for someone on foot
export const saysNoHelp = (tags) => /^(no|unmarked)$/.test(tags.crossing || '');
export const strongest = (a, b) => (CONTROL_RANK[a] <= CONTROL_RANK[b] ? a : b);
