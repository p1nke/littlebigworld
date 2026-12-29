// What did the finger mean? Everything in screen pixels from the front door, y down.
import { lookOf, widthOf } from './roads.js';

export const REACH = 24;            // how far from a road a finger still counts as on it
const STAND_BACK = { path: 9, rail: 5 };      // a street beats the pavement drawn right beside it

export function wayAt(ways, x, y, s, reach = REACH) {
  let best = null, least = reach; const mx = x / s, my = -y / s;
  for (const w of ways) {
    const look = lookOf(w), half = widthOf(look, s) / 2, back = STAND_BACK[look] || 0;
    for (let i = 1; i < w.line.length; i++) {
      const [ax, ay] = w.line[i - 1], [bx, by] = w.line[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((mx - ax) * dx + (my - ay) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.max(0, Math.hypot(mx - ax - t * dx, my - ay - t * dy) * s - half) + back;
      if (d < least) { least = d; best = w; }
    }
  }
  return best;
}
export const markAt = (marks, x, y) => { let best = null, least = Infinity; for (const m of marks) { const d = Math.hypot(m.x - x, m.y - y); if (d < Math.max(m.r, m.size ? 22 : 12) && d < least) { least = d; best = m; } } return best; };
export const signAt = (signs, x, y) => signs.find((g) => Math.hypot(g.sx - x, g.sy - y) < 22 || Math.hypot(g.x - x, g.y - y) < 14) || null;
