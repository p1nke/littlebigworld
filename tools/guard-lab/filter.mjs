// The smart rule: hundreds of guesses of where the child could be, walking on the real street network.
// Guesses that fit the positions get more weight. The answer is the share of the weight that lies outside the child's world.
//
// It knows three things a simple rule does not: where the pavements are, how fast a child can walk, and that the error of a phone
// position drifts slowly, so twelve positions in one minute are not twelve independent witnesses.
import { pointGrid } from '../../src/engine/grid.js';
import { random, normal, SPREAD } from '../../src/guard/noise.js';

export const SMART = {
  guesses: 150,         // on each side of the fence; both sides always keep some, so that a rare crossing is not overlooked
  crossing: 0.001,      // chance of a forbidden crossing each time a child passes a point where it could
  comingBack: 0.02,     // the same, for the way back
  drift: 60,            // seconds: how long the error keeps its size and direction
  jumps: 0.03,          // share of positions that are simply wrong
  fresh: 0.07,          // share of positions whose error has nothing to do with the one before
  proud: 1.2,           // phones claim to be better than they are
};

export function createFilter(ground, distanceOut, options = {}) {
  const o = { ...SMART, ...options }, r = random(o.seed || 1), N = o.guesses, M = 4 * N, { n, xs, ys, road, links } = ground;
  // streets just past the walking limit still lie in the drawn shape; being there is not leaving
  const inside = Uint8Array.from(ground.inside, (v, i) => (v || distanceOut(xs[i], ys[i]) < 0 ? 1 : 0));
  const head = new Int32Array(n + 1), to = [], len = []; for (let i = 0; i < n; i++) { for (const l of links[i]) { to.push(l.to); len.push(Math.max(0.5, l.len)); } head[i + 1] = to.length; }
  const others = Array.from({ length: n }, (_, i) => (road[i] < 0 ? null : ground.corners(i).filter((j) => links[j].length))), open = Uint8Array.from({ length: n }, (_, i) => (road[i] >= 0 && ground.mayCrossAt(i) ? 1 : 0));
  const near = pointGrid(xs, ys, 40), usable = (i) => links[i].length > 0;
  const make = () => ({ a: new Int32Array(M), e: new Int32Array(M), s: new Float32Array(M), v: new Float32Array(M), ox: new Float32Array(M), oy: new Float32Array(M), bx: new Float32Array(M), by: new Float32Array(M), w: new Float64Array(M), n: 0 });
  let now = make(), next = make(), last = -1, odds = -6;
  const COLS = ['a', 'e', 's', 'v', 'ox', 'oy', 'bx', 'by'];
  const speed = () => { const u = r(); return u < 0.45 ? 0 : u < 0.92 ? 0.7 + 0.9 * r() : 2 + r(); };

  // new guesses close to a position, on both sides, with a total weight for each side
  function scatter(set, x, y, sigma, count, weightIn, weightOut) {
    const reach = Math.max(25, 2.5 * sigma), pts = near.near(x, y, reach).filter(([, i]) => usable(i));
    for (const side of [1, 0]) {
      const some = pts.filter(([, i]) => inside[i] === side); if (!some.length) continue;
      let sum = 0; const p = some.map(([d]) => (sum += Math.exp(-(d * d) / (2 * sigma * sigma)) + 1e-9)), total = (side ? weightIn : weightOut) / count;
      for (let k = 0; k < count && set.n < M; k++) { const u = r() * sum; let q = 0; while (p[q] < u) q++; const i = some[q][1], j = set.n++; set.a[j] = i; set.e[j] = head[i] + Math.floor(r() * (head[i + 1] - head[i])); set.s[j] = 0; set.v[j] = speed(); set.ox[j] = 2 * normal(r); set.oy[j] = 2 * normal(r); set.bx[j] = x - xs[i]; set.by[j] = y - ys[i]; set.w[j] = total; }
    }
  }

  function move(set, k, dt) {
    if (r() < 1 - Math.exp(-dt / 90)) set.v[k] = speed();
    let left = set.v[k] * dt * (0.85 + 0.3 * r()), a = set.a[k], e = set.e[k], s = set.s[k], w = set.w[k];
    while (left > 0) {
      const L = len[e]; if (s + left < L) { s += left; break; }
      left -= L - s; const from = a; let p = to[e]; const c = others[p];
      if (c && c.length) {
        if (open[p]) { if (r() < 0.3) { p = c[Math.floor(r() * c.length)]; left -= 15; } }
        else {                                                         // try it far more often than it happens, and weigh it down for that
          const real = inside[p] ? o.crossing : o.comingBack, tried = 0.1;
          if (r() < tried) { w *= real / tried; p = c[Math.floor(r() * c.length)]; left -= 15; } else w *= (1 - real) / (1 - tried);
        }
      }
      const h = head[p], m = head[p + 1] - h; let q = h + Math.floor(r() * m);
      if (m > 1 && to[q] === from && r() < 0.9) q = h + ((q - h + 1 + Math.floor(r() * (m - 1))) % m);
      a = p; e = q; s = 0;
    }
    set.a[k] = a; set.e[k] = e; set.s[k] = s; set.w[k] = w;
    const keep = Math.exp(-dt / 20), size = (set.v[k] ? 2 : 14) * Math.sqrt(1 - keep * keep);   // children who are not walking somewhere run about
    set.ox[k] = keep * set.ox[k] + size * normal(r); set.oy[k] = keep * set.oy[k] + size * normal(r);
  }

  function weigh(set, x, y, sigma, dt) {
    const keep = Math.exp(-dt / o.drift), v1 = sigma * sigma * (1 - keep * keep) + (0.3 * sigma) ** 2, v0 = sigma * sigma * 1.1, c1 = (1 - o.jumps - o.fresh) / (2 * Math.PI * v1), c0 = o.fresh / (2 * Math.PI * v0), wild = o.jumps / (Math.PI * 150 * 150);
    for (let k = 0; k < set.n; k++) {
      const a = set.a[k], b = to[set.e[k]], f = set.s[k] / len[set.e[k]], gx = xs[a] + (xs[b] - xs[a]) * f, gy = ys[a] + (ys[b] - ys[a]) * f, inn = inside[b] === 1;
      let px = gx + set.ox[k], py = gy + set.oy[k]; const d = distanceOut(px, py);
      if (inn ? d > -3 : d < 3) { set.ox[k] = 0; set.oy[k] = 0; px = gx; py = gy; }     // playing about does not take them over the road
      const ex = x - px, ey = y - py, dx = ex - keep * set.bx[k], dy = ey - keep * set.by[k];
      set.w[k] *= c1 * Math.exp(-(dx * dx + dy * dy) / (2 * v1)) + c0 * Math.exp(-(ex * ex + ey * ey) / (2 * v0)) + wild;
      set.bx[k] = ex; set.by[k] = ey;
    }
  }

  // Keeps N guesses on each side, more copies of the heavy ones. The two sides are never mixed, so their total weights stay honest.
  function renew(set, out) {
    const sum = [0, 0], sq = [0, 0], count = [0, 0]; for (let k = 0; k < set.n; k++) { const i = inside[to[set.e[k]]]; sum[i] += set.w[k]; sq[i] += set.w[k] ** 2; count[i]++; }
    const all = sum[0] + sum[1]; if (!(all > 0)) return false;
    out.n = 0;
    for (const i of [0, 1]) {
      if (!count[i] || !(sum[i] > 0)) continue;
      if (sum[i] ** 2 / sq[i] > count[i] / 2 && count[i] < 1.4 * N && count[i] > 0.6 * N) { for (let k = 0; k < set.n; k++) if (inside[to[set.e[k]]] === i) { const j = out.n++; for (const c of COLS) out[c][j] = set[c][k]; out.w[j] = set.w[k] / all; } continue; }
      let u = r() / N, acc = 0; for (let k = 0; k < set.n; k++) { if (inside[to[set.e[k]]] !== i) continue; acc += set.w[k] / sum[i]; while (u < acc) { const j = out.n++; for (const c of COLS) out[c][j] = set[c][k]; out.w[j] = sum[i] / all / N; u += 1 / N; } }
    }
    odds = Math.log((sum[0] + 1e-300) / (sum[1] + 1e-300));
    return true;
  }

  return {
    // → log odds that the child is outside: 0 is fifty-fifty, 4.6 is 99 to 1
    feed({ x, y, accuracy, time }) {
      const sigma = Math.hypot(accuracy * SPREAD * o.proud, 2), dt = last < 0 ? 0 : time - last; last = time;
      if (dt === 0 || dt > 900) { now.n = 0; odds = Math.max(-6, Math.min(6, odds * Math.exp(-dt / 3600))); const p = 1 / (1 + Math.exp(-odds)); scatter(now, x, y, sigma, N, 1 - p, p); return odds; }
      for (let k = 0; k < now.n; k++) move(now, k, dt);
      weigh(now, x, y, sigma, dt);
      if (!renew(now, next)) { now.n = 0; last = -1; return this.feed({ x, y, accuracy, time }); }
      [now, next] = [next, now];
      // a few new guesses close to the position, in case all others have lost the trail
      const p = 1 / (1 + Math.exp(-odds)); scatter(now, x, y, sigma, Math.ceil(N / 20), 0.02 * (1 - p), 0.02 * p);
      return odds;
    },
    // the middle of the guesses on the likelier side
    where() { let sx = 0, sy = 0, sw = 0; for (let k = 0; k < now.n; k++) { const e = now.e[k], a = now.a[k], b = to[e], f = now.s[k] / len[e]; if ((inside[b] === 1) !== odds <= 0) continue; sx += now.w[k] * (xs[a] + (xs[b] - xs[a]) * f + now.ox[k]); sy += now.w[k] * (ys[a] + (ys[b] - ys[a]) * f + now.oy[k]); sw += now.w[k]; } return sw ? { x: sx / sw, y: sy / sw } : null; },
  };
}
