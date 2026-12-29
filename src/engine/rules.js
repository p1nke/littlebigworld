// What counts as a fast road, a slow street, a barrier and a crossing. Every judgement in the project lives here.
//
// Two groups of roads, because the same number on a sign means different things:
//   through roads (trunk … tertiary)  fast from `fastFrom`; fast when the map gives no speed
//   local streets (residential, …)    fast from `fastFrom` + 10; slow when the map gives no speed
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
  overrides: null,    // what the parent says: { ways: { [wayId]: 'slow' | 'fast' }, crossings: { [nodeId]: 'signals' | 'marked' | 'none' } }
};
export const LOCAL_EXTRA = 10;

const MAIN = { trunk: 80, trunk_link: 80, primary: 50, primary_link: 50, secondary: 50, secondary_link: 50, tertiary: 50, tertiary_link: 50 };
const STREET = new Set(['residential', 'living_street', 'service', 'road', 'unclassified']);
const PATH = new Set(['pedestrian', 'footway', 'path', 'track', 'cycleway', 'steps', 'bridleway', 'corridor']);
const NAMED_SPEED = { walk: 7, none: 130, living_street: 7, urban: 50, rural: 80, motorway: 120, zone30: 30, 'zone:30': 30, zone20: 20, school: 30 };

export function parseSpeed(tags) {
  for (const key of ['maxspeed', 'zone:maxspeed', 'maxspeed:type', 'source:maxspeed', 'zone:traffic']) {
    let v = tags[key];
    if (!v) continue;
    v = String(v).split(';')[0].trim().toLowerCase().replace(/^[a-z]{2}:/, '');
    if (v in NAMED_SPEED) return NAMED_SPEED[v];
    const m = v.match(/^(?:zone:?)?(\d+(?:\.\d+)?)\s*(mph)?/);
    if (m) return Math.round(m[2] ? m[1] * 1.609 : +m[1]);
  }
  return null;
}

// → null (ignore) or { cls: 'slow'|'fast'|'rail'|'motorway', speed, speedKnown, unsure, pave: [left, right] }
// ctx: { id, builtUp } – the way's id (for overrides) and whether it runs through a dense street network
export function classifyWay(tags, opts = DEFAULTS, ctx = {}) {
  const h = tags.highway, r = tags.railway;
  if (!h) {
    if ((r === 'rail' || r === 'light_rail' || r === 'narrow_gauge') && !isTunnel(tags)) return { cls: 'rail', speed: null, speedKnown: false, unsure: false, pave: [false, false] };
    return null;
  }
  if (tags.area === 'yes' && !PATH.has(h)) return null;
  const speed = parseSpeed(tags), known = speed !== null;
  if (h.startsWith('motorway') || tags.motorroad === 'yes' || h === 'busway' || h === 'raceway') return { cls: 'motorway', speed, speedKnown: known, unsure: false, pave: [false, false] };
  const shut = /^(no|private)$/.test(tags.foot || '') || (/^(no|private)$/.test(tags.access || '') && !/^(yes|designated|permissive|destination)$/.test(tags.foot || ''));
  if (h in MAIN || STREET.has(h)) {
    const main = h in MAIN, unsure = !known && h === 'unclassified', said = opts.overrides?.ways?.[ctx.id];
    const v = known ? speed : main ? MAIN[h] : unsure ? (ctx.builtUp ? 30 : 80) : 30;
    let fast = v >= opts.fastFrom + (main ? 0 : LOCAL_EXTRA);
    if (unsure && opts.unsureIs !== 'auto') fast = opts.unsureIs === 'fast';
    if (said) fast = said === 'fast';
    if (fast) return { cls: 'fast', speed: v, speedKnown: known, unsure: unsure && !said, pave: pavements(tags, v) };
    if (shut) return null;
    return { cls: 'slow', speed: v, speedKnown: known, unsure: unsure && !said, pave: [true, true] };
  }
  if (PATH.has(h)) return shut || tags.indoor === 'yes' ? null : { cls: 'slow', speed: null, speedKnown: true, unsure: false, path: true, pave: [true, true] };
  return null;
}
const isTunnel = (t) => t.tunnel === 'yes' || t.tunnel === 'building_passage' || +t.layer < 0;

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
  const c = (tags.crossing || '') + ';' + (tags.crossing_ref || '');
  if (tags.highway === 'traffic_signals' || /traffic_signals|traffic_lights|pelican|toucan|puffin/.test(c) || tags['crossing:signals'] === 'yes') return 'signals';
  if (/zebra|uncontrolled|(^|;)marked/.test(c) || (tags['crossing:markings'] && tags['crossing:markings'] !== 'no')) return 'marked';
  return 'none';
}
export const strongest = (a, b) => (CONTROL_RANK[a] <= CONTROL_RANK[b] ? a : b);
