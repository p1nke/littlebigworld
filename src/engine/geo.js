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

// How two segments a–b and c–d meet, to the nearest centimetre. `hits` lists every end point that lies on the other segment as
// [which end (0 a, 1 b, 2 c, 3 d), how far along the other segment (0..1)]. Without any, a true crossing gives { t, u }.
export const TOUCH = 0.01;
export function meeting(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy, R = Math.hypot(rx, ry), S = Math.hypot(sx, sy);
  if (!R || !S) return null;
  const a = (sx * (ay - cy) - sy * (ax - cx)) / S, b = (sx * (by - cy) - sy * (bx - cx)) / S; if ((a > TOUCH && b > TOUCH) || (a < -TOUCH && b < -TOUCH)) return null;
  const c = (rx * (cy - ay) - ry * (cx - ax)) / R, d = (rx * (dy - ay) - ry * (dx - ax)) / R; if ((c > TOUCH && d > TOUCH) || (c < -TOUCH && d < -TOUCH)) return null;
  const hits = [], on = (end, off, x, y, ox, oy, vx, vy, L) => { if (Math.abs(off) > TOUCH) return; const m = ((x - ox) * vx + (y - oy) * vy) / L; if (m >= -TOUCH && m <= L + TOUCH) hits.push([end, m / L]); };
  on(0, a, ax, ay, cx, cy, sx, sy, S); on(1, b, bx, by, cx, cy, sx, sy, S); on(2, c, cx, cy, ax, ay, rx, ry, R); on(3, d, dx, dy, ax, ay, rx, ry, R);
  if (hits.length) return { hits };
  return a * b < 0 && c * d < 0 ? { t: a / (a - b), u: c / (c - d) } : null;
}
