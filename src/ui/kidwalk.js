// The walk the little figure takes, worked out beforehand: where it goes, where it waits, and whether it gets there.
// It only ever crosses a fast road where the parent's rules allow it.
import { mayCross } from '../engine/rules.js';
import { straightWay } from './explorer.js';

const STEP = 0.5;      // metres, for "about 400 steps"

// → { line, stops: [{ at, control }], blocked: road names or null, metres, steps }; `at` = metres along the line
// `beside` = how many metres from the middle of a fast road its pavement is drawn; on a small map roads are drawn wider than they are
export function kidWalk(world, place, beside = 9) {
  const { net } = world, inside = place.status === 'inside', way = straightWay(world, place, inside ? world.dist : world.distIfSafe); if (!way) return null;
  const line = [[world.home.x, world.home.y]], stops = []; let blocked = null, far = 0, metres = 0, lastRoad = -1;
  const add = (q) => { const p = line.at(-1); far += Math.hypot(q[0] - p[0], q[1] - p[1]); line.push(q); };
  for (let i = 0; i < way.points.length; i++) {
    const p = way.points[i], r = net.roadAt[p], over = i && r >= 0 && net.roadAt[way.points[i - 1]] === r && way.points[i - 1] !== p;
    if (over) {                                        // from one corner of a fast road to another: this is where it is crossed
      const R = net.roads[r]; if (!mayCross(world.options.cross, R.control)) { blocked = [...R.names]; break; }
      if (lastRoad < 0 || far - lastRoad > 30) stops.push({ at: far, control: R.control });      // both halves of a wide road are one wait
      lastRoad = far;
    } else if (i) metres += Math.hypot(net.x[p] - net.x[way.points[i - 1]], net.y[p] - net.y[way.points[i - 1]]);
    add(r >= 0 ? pavement(net, p, beside) : [net.x[p], net.y[p]]);
  }
  return inside || blocked ? { line, stops, blocked, metres, steps: tidySteps(metres / STEP) } : null;
}

// In the network a pavement lies on the middle line of its road. For the eye, and for a child watching, it has to be beside it.
export function pavement(net, p, beside = 9) {
  const r = net.roadAt[p], { arms } = net.roads[r], k = p - net.first[r], a = arms[k].angle, b = k + 1 < arms.length ? arms[k + 1].angle : arms[0].angle + 2 * Math.PI, half = (b - a) / 2, d = Math.min(2 * beside, beside / Math.max(0.5, Math.sin(Math.min(half, Math.PI / 2))));
  return [net.x[p] + d * Math.cos(a + half), net.y[p] + d * Math.sin(a + half)];
}
const tidySteps = (n) => (n < 100 ? Math.max(10, Math.round(n / 10) * 10) : Math.round(n / 50) * 50);

export function lengths(line) { const out = [0]; for (let i = 1; i < line.length; i++) out.push(out[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); return out; }
// Where the figure is after `d` metres, and which way it faces.
export function spotAt(line, at, d) {
  let i = 1; while (i < line.length - 1 && at[i] < d) i++; if (line.length < 2) return { x: line[0][0], y: line[0][1], left: false };
  const t = Math.max(0, Math.min(1, (d - at[i - 1]) / (at[i] - at[i - 1] || 1))), a = line[i - 1], b = line[i]; return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, left: b[0] < a[0] - 0.5 };
}
