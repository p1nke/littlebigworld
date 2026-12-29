// Hides the home from the map services: they only ever hear about a square of about 300 by 300 metres that it lies in.
// Everything sent out is worked out from the square alone, so two neighbours send exactly the same words.
export const CELL = 300;
const KY = 110574, KX = 111320, STEP = CELL / KY, round = (v) => Math.round(v * 1e5) / 1e5;

// → { key, lat, lon } of the middle of the square. The longitude steps depend on the row only, never on the home itself.
export function squareOf({ lat, lon }) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) throw new RangeError('not a place on the map');
  const row = Math.floor(lat / STEP), midLat = (row + 0.5) * STEP, stepLon = CELL / (KX * Math.cos((midLat * Math.PI) / 180)), col = Math.floor(lon / stepLon);
  return { key: `${row}:${col}`, lat: round(midLat), lon: round((col + 0.5) * stepLon) };
}

// The box to ask for: `radiusM` around any home in the square, so half a square more on every side (and 5 m for rounding).
export function boxOf(square, radiusM) {
  const m = radiusM + CELL / 2 + 5, dLat = m / KY, dLon = m / (KX * Math.cos((square.lat * Math.PI) / 180));
  return [square.lat - dLat, square.lon - dLon, square.lat + dLat, square.lon + dLon].map(round);     // south, west, north, east
}

// Metres between two places that are not far apart. Good enough to say which is nearer.
export const distance = (a, b) => Math.hypot((a.lat - b.lat) * KY, (a.lon - b.lon) * KX * Math.cos((a.lat * Math.PI) / 180));
