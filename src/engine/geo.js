// Flat local coordinates in metres around one point. Good to well under 1% within a few kilometres.
export function projector(origin) {
  const kx = 111320 * Math.cos((origin.lat * Math.PI) / 180), ky = 110574;
  return {
    origin,
    toXY: (lat, lon) => [(lon - origin.lon) * kx, (lat - origin.lat) * ky],
    toLatLon: (x, y) => ({ lat: origin.lat + y / ky, lon: origin.lon + x / kx }),
  };
}
export const TAU = Math.PI * 2;
export const angleOf = (x1, y1, x2, y2) => { const a = Math.atan2(y2 - y1, x2 - x1); return a < 0 ? a + TAU : a; };
export function segmentsCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const o = (px, py, qx, qy, rx, ry) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  return o(ax, ay, bx, by, cx, cy) !== o(ax, ay, bx, by, dx, dy) && o(cx, cy, dx, dy, ax, ay) !== o(cx, cy, dx, dy, bx, by);
}
export function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
