// Made-up phone positions, so that the alarm can be tested without following a real child.
// Nothing in here was measured on a phone. PHONE lists every number that was assumed; a field test can replace them.

export const PHONE = {
  error: 10,            // metres: two out of three positions are at most this far off (what phones call `accuracy`)
  every: 15,            // seconds between two positions
  drift: [30, 120],     // seconds the error needs to wander off, drawn once per outing
  jitter: 0.25,         // share of the error that is new in every position; the rest drifts
  mapOff: 1.5,          // metres per direction by which the street map itself is off, drawn once per outing
  told: [0.7, 1.2],     // the accuracy a phone claims, as a share of the real one: often a little too proud
  jumpEvery: 1800,      // seconds between two big jumps, on average
  jumpSize: [30, 120],  // metres
  jumpLasts: 25,        // seconds, on average
  jumpTold: 0.5,        // how often the phone knows that a jump is a bad position
  missing: 0.04,        // share of positions that never arrive
  gapEvery: 7200,       // seconds between two longer gaps outdoors, on average
  gapLasts: [60, 480],  // seconds
  indoorSeen: 0.4,      // share of positions that arrive from inside a building
  indoorError: 40,      // metres, same meaning as `error`
};

// The same seed always gives the same numbers, so every result can be repeated.
export function random(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const between = (r, [lo, hi]) => lo + (hi - lo) * r();
export const normal = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const wait = (r, mean) => -mean * Math.log(1 - r());

// Two out of three positions within `error` metres means this spread per direction (for a bell-shaped error in two directions).
export const SPREAD = 1 / 1.515;

// What the sky, the walls and the phone do during one walk, second by second. Drawn once and then used for every error size
// and every interval, so that two settings are compared on the same walk with the same bad luck.
export function skyOver(walk, r, phone = PHONE) {
  const n = walk.x.length, dx = new Float32Array(n), dy = new Float32Array(n), jx = new Float32Array(n), jy = new Float32Array(n);
  const jumpTold = new Uint8Array(n), gap = new Uint8Array(n), claim = new Float32Array(n);
  const keep = Math.exp(-1 / Math.exp(between(r, phone.drift.map(Math.log)))), fresh = Math.sqrt(1 - keep * keep), proud = between(r, phone.told);
  let x = normal(r), y = normal(r), c = normal(r);
  for (let i = 0; i < n; i++) {
    dx[i] = x; dy[i] = y; claim[i] = proud * Math.exp(0.2 * c);
    x = keep * x + fresh * normal(r); y = keep * y + fresh * normal(r); c = keep * c + fresh * normal(r);
  }
  for (let t = wait(r, phone.jumpEvery); t < n; t += wait(r, phone.jumpEvery)) {
    const size = between(r, phone.jumpSize), way = 2 * Math.PI * r(), told = r() < phone.jumpTold ? 1 : 0, end = Math.min(n, t + 3 + wait(r, phone.jumpLasts));
    for (let i = Math.floor(t); i < end; i++) { jx[i] = size * Math.cos(way); jy[i] = size * Math.sin(way); jumpTold[i] = told; }
    t = end;
  }
  for (let t = wait(r, phone.gapEvery); t < n; t += wait(r, phone.gapEvery)) {
    const end = Math.min(n, t + between(r, phone.gapLasts));
    for (let i = Math.floor(t); i < end; i++) gap[i] = 1;
    t = end;
  }
  return { dx, dy, jx, jy, jumpTold, gap, claim, map: [phone.mapOff * normal(r), phone.mapOff * normal(r)], seed: Math.floor(r() * 4294967296), phone };
}

// The positions an app would get: [{ x, y, accuracy, time }], time in seconds. Missing ones are simply not there.
export function positions(walk, sky, { error = PHONE.error, every = PHONE.every } = {}) {
  const { phone } = sky, r = random(sky.seed ^ Math.imul(every, 0x9e3779b1)), out = [], whole = SPREAD, slow = whole * Math.sqrt(1 - phone.jitter ** 2), quick = whole * phone.jitter;
  for (let t = Math.floor(r() * every); t < walk.x.length; t += every) {
    const indoors = walk.indoors[t], e = indoors ? Math.max(error, phone.indoorError) : error, a = normal(r), b = normal(r), seen = r();
    if (sky.gap[t] || seen < phone.missing || (indoors && seen > phone.indoorSeen)) continue;
    const jump = Math.hypot(sky.jx[t], sky.jy[t]);
    out.push({
      x: walk.x[t] + sky.map[0] + e * (slow * sky.dx[t] + quick * a) + sky.jx[t],
      y: walk.y[t] + sky.map[1] + e * (slow * sky.dy[t] + quick * b) + sky.jy[t],
      accuracy: Math.max(e * sky.claim[t], sky.jumpTold[t] ? jump : 0),
      time: t,
    });
  }
  return out;
}
