// What we keep of the map, and nothing else. The download, the sample places and tools/extract.py all use this one list,
// so a sample place behaves exactly like a real one.
//
// tools/extract.py reads LISTS as JSON: keep it plain (double quotes, no comments inside).
export const LISTS = {
  "want": {
    "highway": "motorway motorway_link trunk trunk_link primary primary_link secondary secondary_link tertiary tertiary_link unclassified residential living_street service road pedestrian footway path track cycleway steps bridleway corridor platform busway bus_guideway raceway",
    "railway": "rail light_rail narrow_gauge subway preserved funicular tram",
    "leisure": "playground park pitch garden common recreation_ground nature_reserve dog_park swimming_area bathing_place",
    "amenity": "school kindergarten childcare library toy_library ice_cream toilets",
    "shop": "kiosk convenience supermarket bakery confectionery pastry ice_cream",
    "landuse": "grass meadow forest recreation_ground village_green allotments cemetery basin reservoir",
    "natural": "water wood scrub grassland heath wetland beach sand shingle bay coastline",
    "waterway": "river canal stream riverbank dock",
    "place": "square"
  },
  "tags": "name ref highway railway oneway junction noexit maxspeed maxspeed:forward maxspeed:backward maxspeed:lanes maxspeed:conditional maxspeed:variable zone:maxspeed maxspeed:type source:maxspeed zone:traffic motorroad foot access area indoor sidewalk sidewalk:left sidewalk:right sidewalk:both crossing crossing_ref crossing:signals crossing:markings traffic_signals footway path cycleway tunnel bridge covered location layer level barrier entrance leisure amenity shop landuse natural waterway place type sport",
  "schoolTags": "official_name alt_name short_name website contact:website url isced:level school school:type school:de school:FR school_type education grades min_age max_age"
};

const set = (s) => new Set(s.split(' ')), WANT = Object.entries(LISTS.want).map(([key, values]) => [key, set(values)]);
const TAGS = set(LISTS.tags), SCHOOL_TAGS = set(LISTS.schoolTags), SCHOOL = /^(school|kindergarten|childcare)$/;
const PATHS = set('pedestrian footway path track cycleway steps bridleway corridor platform');

export const AREA_STREET = /^(pedestrian|footway)$/;      // streets that are squares rather than lines
export const wanted = (t) => WANT.some(([key, values]) => values.has(t[key]));

// Driveways and corridors nobody may enter: the engine ignores them, and they are a good part of every city map.
export function uselessWay(t) {
  if (t.highway === 'service') return /^(no|private)$/.test(t.access || '') && !t.foot && !Object.keys(t).some((k) => k.includes('maxspeed') || k === 'zone:traffic');
  return PATHS.has(t.highway) && (t.indoor === 'yes' || /^(no|private)$/.test(t.foot || '') || (/^(no|private)$/.test(t.access || '') && !t.foot));
}

export function slimTags(t = {}) {
  const school = SCHOOL.test(t.amenity || ''), out = {}; let any = false;
  for (const k in t) if (TAGS.has(k) || (school && (SCHOOL_TAGS.has(k) || /^name:[a-z]{2}$/.test(k)))) { out[k] = t[k]; any = true; }
  return any ? out : null;
}

const round = (v) => Math.round(v * 1e6) / 1e6;      // 6 digits: about 10 cm

// Any Overpass answer or saved map → only what the app reads, each thing once.
export function tidy(elements) {
  const nodes = new Map(), ways = new Map(), rels = new Map(), byType = { node: nodes, way: ways, relation: rels };
  for (const e of elements) {
    const box = byType[e?.type], old = box?.get(e.id); if (!box) continue;
    if (!old || (e.tags && !old.tags)) box.set(e.id, e);
  }
  const keptRels = [], ofRel = new Set(), keptWays = [], used = new Set(), out = [];
  for (const r of rels.values()) {
    if (r.tags?.type !== 'multipolygon' || !wanted(r.tags) || (r.tags.highway && !AREA_STREET.test(r.tags.highway))) continue;
    const members = (r.members || []).filter((m) => m.type === 'way').map((m) => ({ type: 'way', ref: m.ref, role: m.role || '' }));
    if (!members.some((m) => ways.has(m.ref))) continue;
    keptRels.push({ type: 'relation', id: r.id, tags: slimTags(r.tags), members }); for (const m of members) ofRel.add(m.ref);
  }
  for (const w of ways.values()) {
    const t = w.tags || {}, part = ofRel.has(w.id); if (!Array.isArray(w.nodes) || !(part || (wanted(t) && !uselessWay(t)))) continue;
    const tags = slimTags(t); keptWays.push({ type: 'way', id: w.id, nodes: w.nodes, ...(tags && { tags }) }); for (const id of w.nodes) used.add(id);
  }
  for (const n of nodes.values()) {
    if (!Number.isFinite(n.lat) || !Number.isFinite(n.lon) || !(used.has(n.id) || (n.tags && wanted(n.tags)))) continue;
    const tags = slimTags(n.tags); out.push({ type: 'node', id: n.id, lat: round(n.lat), lon: round(n.lon), ...(tags && { tags }) });
  }
  const byId = (a, b) => a.id - b.id;
  return [...out.sort(byId), ...keptWays.sort(byId), ...keptRels.sort(byId)];
}
export const hasStreets = (elements) => elements.some((e) => e.type === 'way' && e.tags?.highway);
