// What a parent has corrected on the map. A plain list, oldest first, so it can be shown, undone and kept on the device.
//   { kind: 'way', name, ids: [wayId], says: 'slow' | 'fast', was: 'slow' | 'fast' }
//   { kind: 'crossing', name, ids: [nodeId], says: 'signals' | 'marked' | 'none', was }

//   { kind: 'site', name, ids: ['lat,lon'], says: 'closed', was: 'open', since: '2026-12-30' }   a construction site, no way through

// The shape the engine wants.
export function overridesFrom(list) {
  const out = { ways: {}, crossings: {}, sites: list.filter((c) => c.kind === 'site').map(spotOf) };
  for (const c of list) if (c.kind !== 'site') for (const id of c.ids) (c.kind === 'way' ? out.ways : out.crossings)[id] = c.says;
  return out;
}

export const spotOf = (site) => site.ids[0].split(',').map(Number);

const share = (a, b) => a.kind === b.kind && a.ids.some((id) => b.ids.includes(id));
export const findCorrection = (list, kind, id) => list.find((c) => c.kind === kind && c.ids.includes(id)) || null;

// Adds one, or changes the earlier word on the same street. Saying again what the map said in the first place removes it,
// unless the map was only guessing: then the parent's word is worth keeping.
export function addCorrection(list, next, { guessed = false } = {}) {
  const old = list.find((c) => share(c, next)), was = old ? old.was : next.was, rest = list.filter((c) => c !== old);
  if (next.says === was && !guessed) return rest;
  const ids = old ? [...new Set([...old.ids, ...next.ids])] : next.ids;
  return [...rest, { ...next, ids, was }];
}
export const undoCorrection = (list, item) => list.filter((c) => c !== item);

const canBeCorrected = (w) => !w.path && (w.cls === 'slow' || w.cls === 'fast');

// The map cuts one street into many pieces. A correction is meant for the street, so this finds every piece in view:
// the same name anywhere on the loaded map, or, for a street without a name, the nameless pieces joined to it end to end.
export function piecesOf(net, way) {
  if (!canBeCorrected(way)) return [];
  if (way.name) return net.ways.filter((w) => canBeCorrected(w) && w.name === way.name);
  const like = net.ways.filter((w) => canBeCorrected(w) && !w.name && w.highway === way.highway && w.cls === way.cls);
  const ends = (w) => [w.line[0], w.line.at(-1)].map((p) => p.map(Math.round).join()), found = new Set([way]), open = [way];
  while (open.length) { const mine = ends(open.pop()); for (const w of like) if (!found.has(w) && ends(w).some((e) => mine.includes(e))) { found.add(w); open.push(w); } }
  return [...found];
}

// The road point a crossing sits on. Crossings and walks only tell us where it is, the engine wants the map's own number for it.
export function roadPointAt(net, x, y, within = 4) {
  let best = -1, d = within;
  net.roads.forEach((r, i) => { const e = Math.hypot(r.x - x, r.y - y); if (e < d) { d = e; best = i; } });
  return best;
}

// The nearest real map point on a fast road where a crossing can be noted. Points we added ourselves (id below 0) do not last.
export function crossingSpotNear(net, x, y, within = 60) {
  let best = -1, d = within;
  net.roads.forEach((r, i) => { if (r.id <= 0 || r.arms.length < 2) return; const e = Math.hypot(r.x - x, r.y - y); if (e < d) { d = e; best = i; } });
  return best;
}

// The nearest spot on a street or path to where the finger came down, so the sign stands on the street.
export function spotOn(way, x, y) {
  let best = null, d = Infinity;
  for (let i = 1; i < way.line.length; i++) {
    const [ax, ay] = way.line[i - 1], [bx, by] = way.line[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const e = Math.hypot(ax + t * dx - x, ay + t * dy - y); if (e < d) { d = e; best = [ax + t * dx, ay + t * dy]; }
  }
  return best || [x, y];
}
export const siteAt = (lat, lon, name = '', since = '') => ({ kind: 'site', name, ids: [`${lat.toFixed(5)},${lon.toFixed(5)}`], says: 'closed', was: 'open', since });
