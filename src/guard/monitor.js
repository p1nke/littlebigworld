// Is the child still in their own world? Pure logic: positions in, a state out. No phone, no clock, no network.
//
//   const monitor = createMonitor(areaOf(world, { pad: 60 }))
//   monitor.feed({ x, y, accuracy, time })  → { state, since, event?, still }     time in SECONDS, x and y as in the engine
//   monitor.at(time)                        → the same, when nothing has arrived. Call it every minute or so: silence is news too.
//
//   state  inside | edge (too close to tell the side) | outside | lost (no usable position for a while: "I do not know")
//   event  left | back | lost | found, only at the moment it happens
//   still  seconds since the phone last moved clearly. A phone left on a bench looks like a child sitting on it; only the parent can tell.
//
// This does NOT notice a crossing while it happens. With normal phone positions the alarm comes minutes later: docs/GUARD-LAB.md.
//
// How it decides: every position is weighed. How badly does it fit "still on their pavement", how badly "on the far one", given how vague
// the phone says it is? The difference is added up, never below zero, and `alarmAt` is the line. The error of a phone drifts slowly,
// so a position that repeats the last error counts little, and no single position, however far off, can raise the alarm alone.

export const MONITOR = {
  alarmAt: 10,       // more = fewer false alarms and later alarms. 10 kept every setting of the guard lab under 1 false alarm in 4 weeks
  half: 7,           // metres from the middle of a fast road to its pavement
  drift: 60,         // seconds a phone keeps the same error
  proud: 1.2,        // phones are worse than they claim by about this much
  spacing: 12,       // seconds: positions closer together than this add nothing new
  most: 2,           // the most one position may add when they come every 15 s; more when they are rarer
  edge: 15,          // metres from the shape's edge that count as `edge`; more when the position is vague
  vague: 60,         // metres: a position that claims to be worse than this is not used
  unknown: 30,       // metres assumed when the phone does not say how good a position is
  lostAfter: 600,    // seconds without a usable position until the answer is "I do not know"
  backFor: 60,       // seconds inside until an alarm is over
};

export function createMonitor(area, options = {}) {
  const o = { ...MONITOR, ...options }, distance = o.distance || distanceOut(area);
  let state = 'lost', since = null, now = -Infinity, heard = null;    // heard: time of the last usable position
  let score = 0, scored = null, wasIn = 0, wasOut = 0, home = null, out = false, anchor = null;
  const answer = (event) => ({ state, since, ...(event && { event }), still: anchor && heard !== null ? heard - anchor.time : 0 });
  const enter = (next, time) => { if (next !== state || since === null) { state = next; since = time; } };

  function silence(time) {
    if (!(time > now)) return answer();
    now = time; if (since === null) since = time;
    if (state === 'lost' || heard === null || time - heard < o.lostAfter) return answer();
    enter('lost', time); return answer('lost');
  }

  function weigh(d, accuracy, time) {
    const gap = scored === null ? Infinity : time - scored; if (gap < o.spacing) return;
    if (gap > o.lostAfter) score = 0;                                  // too long ago to add to
    const sigma = Math.hypot((accuracy * o.proud) / 1.515, 2), keep = Math.exp(-gap / o.drift), a = Math.max(0, d + o.half) / sigma, b = Math.max(0, o.half - d) / sigma;
    const most = o.most * Math.min(3.5, Math.max(1, Math.sqrt(gap / 15))); let say = ((a - keep * wasIn) ** 2 - (b - keep * wasOut) ** 2) / (2 * (1 - keep * keep + 0.09));
    if (d <= 0) say = Math.min(0, say);                                // a position inside never speaks for being outside
    score = Math.max(0, score + Math.max(-most, Math.min(most, say))); wasIn = a; wasOut = b; scored = time;
  }

  return {
    at: silence,
    feed({ x, y, accuracy, time } = {}) {
      if (!Number.isFinite(time)) return answer();
      if (heard !== null && time <= heard) return answer();            // late or twice: what we know is newer
      const good = accuracy === undefined || accuracy === null || !(accuracy > 0) ? o.unknown : accuracy;
      if (!Number.isFinite(x) || !Number.isFinite(y) || good > o.vague) return silence(time);
      const late = heard !== null && time - heard >= o.lostAfter, found = heard !== null && (state === 'lost' || late), d = distance(x, y);
      now = Math.max(now, time); heard = time;
      if (!anchor || Math.hypot(x - anchor.x, y - anchor.y) > Math.max(25, 2 * good)) anchor = { x, y, time };
      weigh(d, good, time);
      let event;
      if (!out && score > o.alarmAt && d > 0) { out = true; home = null; event = 'left'; }
      else if (out) { if (d > 0 || late) home = d > 0 ? null : time; else { home ??= time; if (time - home >= o.backFor) { out = false; score = 0; event = 'back'; } } }
      enter(out ? 'outside' : d > -Math.max(o.edge, good) ? 'edge' : 'inside', time);
      return answer(event || (found ? 'found' : undefined));
    },
  };
}

// Metres from any spot to the edge of the shape: above 0 outside, below 0 inside. `area` needs `rings` and `contains(x, y)`.
export function distanceOut(area, { margin = 150 } = {}) {
  const step = area.step || 5, xs = area.rings.flatMap((r) => r.map((p) => p[0])), ys = area.rings.flatMap((r) => r.map((p) => p[1])), least = (l) => l.reduce((a, b) => Math.min(a, b)), most = (l) => l.reduce((a, b) => Math.max(a, b));
  const snap = (v, from) => (area.step ? from + Math.floor((v - from) / step) * step : v), x0 = snap(least(xs) - margin, area.x0), y0 = snap(least(ys) - margin, area.y0), w = Math.ceil((most(xs) + margin - x0) / step) + 1, h = Math.ceil((most(ys) + margin - y0) / step) + 1;
  const on = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) on[j * w + i] = area.contains(x0 + i * step, y0 + j * step) ? 1 : 0;
  const toShape = toNearest(on, 1, w, h), toRest = toNearest(on, 0, w, h), d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = step * (on[i] ? 0.5 - toRest[i] : toShape[i] - 0.5);
  return (x, y) => {
    const fx = (x - x0) / step, fy = (y - y0) / step, cx = Math.max(0, Math.min(w - 1.001, fx)), cy = Math.max(0, Math.min(h - 1.001, fy)), i = Math.floor(cx), j = Math.floor(cy), u = cx - i, v = cy - j, k = j * w + i;
    return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + w] * (1 - u) + d[k + w + 1] * u) * v + step * Math.hypot(fx - cx, fy - cy);
  };
}

// For every square: how many squares to the nearest one with this value. Exact, after Felzenszwalb and Huttenlocher.
export function toNearest(on, value, w, h) {
  const f = new Float64Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n);
  for (let i = 0; i < f.length; i++) f[i] = on[i] === value ? 0 : 1e12;
  const sweep = (m, at) => {
    for (let q = 0; q < m; q++) g[q] = f[at(q)];
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < m; q++) { let s; do s = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * (q - v[k])); while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = Infinity; }
    k = 0; for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; f[at(q)] = (q - v[k]) ** 2 + g[v[k]]; }
  };
  for (let i = 0; i < w; i++) sweep(h, (j) => j * w + i);
  for (let j = 0; j < h; j++) sweep(w, (i) => j * w + i);
  return f.map(Math.sqrt);
}
