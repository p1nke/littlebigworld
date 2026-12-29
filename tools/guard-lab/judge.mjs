// Tunes every rule on the `tune` homes so that it is quiet enough, then reports it on homes it has never seen.
//   node tools/guard-lab/judge.mjs --raw dir [--budget 0.25] [--test test|cities] [--errors 5,10,20]
import fs from 'node:fs';
import path from 'node:path';
import { ERRORS, EVERY, COLUMNS } from './make.mjs';
import { args, at, mean, pct } from './lib.mjs';

const W = COLUMNS.length, col = Object.fromEntries(COLUMNS.map((c, i) => [c, i])), WEEK = 10 * 3600, NEVER = 900, SAME = 600;

// → per setting a list of outings: { n, t, out60, …, seconds, left }
export function load(dir, set, part) {
  const out = ERRORS.flatMap(() => EVERY.map(() => []));
  for (const f of fs.readdirSync(dir).filter((g) => g.startsWith(`${set}-${part}-`) && g.endsWith('.f32'))) {
    const b = fs.readFileSync(path.join(dir, f)), rows = new Float32Array(b.buffer, b.byteOffset, b.length / 4), meta = JSON.parse(fs.readFileSync(path.join(dir, f.replace('.f32', '.json')))), n = rows.length / W;
    for (let from = 0; from < n;) { let to = from; const k = rows[from * W], s = rows[from * W + 1]; while (to < n && rows[to * W] === k && rows[to * W + 1] === s) to++; const o = { n: to - from, seconds: meta.outings[k].seconds, left: meta.outings[k].left }; COLUMNS.forEach((c, i) => { if (i > 1) { const v = (o[c] = new Float32Array(to - from)); for (let q = from; q < to; q++) v[q - from] = rows[q * W + i]; } }); out[s].push(o); from = to; }
  }
  return out;
}

// Every rule says for each position how far "over the line" it is; the alarm comes when that has lasted `wait` seconds.
const holds = (over, wait) => (o) => { let since = -1; return (k) => { if (!over(o, k)) { since = -1; return false; } if (since < 0) since = o.t[k]; return o.t[k] - since >= wait; }; };
export const counter = (h, clip = 6, half = 7, drift = 60) => (o) => {
  let s = 0, inn = 0, out = 0, t = -1;
  return (k) => {
    const sigma = Math.hypot((1.2 * o.accuracy[k]) / 1.515, 2), a = Math.max(0, o.out60[k] + half) / sigma, b = Math.max(0, half - o.out60[k]) / sigma, keep = t < 0 ? 0 : Math.exp(-(o.t[k] - t) / drift), v = 2 * (1 - keep * keep + 0.09);
    let say = ((a - keep * inn) ** 2 - (b - keep * out) ** 2) / v; if (o.out60[k] <= 0) say = Math.min(0, say);     // a position inside never speaks for being outside
    s = Math.max(0, s + Math.max(-clip, Math.min(clip, say))); inn = a; out = b; t = o.t[k];
    return s > h && o.out60[k] > 0;
  };
};
const BUFFERS = [0, 5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 130], WAITS = [0, 10, 20, 30, 45, 60, 90, 120, 180, 240, 360], grid = (f, a, b) => a.flatMap((x) => b.map((y) => ({ at: [x, y], make: f(x, y) })));
export const RULES = {
  'covering circle': { back: 'cover', tries: grid((b, w) => holds((o, k) => o.cover[k] > b, w), BUFFERS, WAITS) },
  'circle without a fast road': { back: 'small', tries: [{ at: [], make: holds((o, k) => o.small[k] > 0, 0) }] },
  'plain shape': { back: 'out25', tries: [{ at: [], make: holds((o, k) => o.out25[k] > 0, 0) }] },
  'shape + buffer': { back: 'out60', tries: grid((b) => holds((o, k) => o.out60[k] > b, 0), [...BUFFERS, 160, 200], [0]) },
  'shape + buffer + wait': { back: 'out60', tries: grid((b, w) => holds((o, k) => o.out60[k] > b, w), BUFFERS, WAITS) },
  'buffer by accuracy + wait': { back: 'out60', tries: grid((b, w) => holds((o, k) => o.out60[k] > b * o.accuracy[k], w), [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4], WAITS) },
  'evidence counter': { back: 'out60', tries: grid((h, c) => counter(h, c), [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40], [2, 4, 8]) },
  'street network filter': { back: 'out60', tries: grid((h, w) => holds((o, k) => o.smart[k] > h, w), [-2, 0, 1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 20], [0, 10, 20, 40, 60, 90]) },
};

// Indexes of the positions at which an alarm goes off. It is over once the position has been inside for a minute.
export function alarms(o, rule, back) {
  const says = rule(o), list = []; let on = false, home = -1;
  for (let k = 0; k < o.n; k++) { const yes = says(k); if (!on) { if (yes) { on = true; home = -1; list.push(k); } } else if (o[back][k] > 0) home = -1; else { if (home < 0) home = o.t[k]; if (o.t[k] - home >= 60) on = false; } }
  list.onAt = (time) => { let last = -1; for (const k of list) if (o.t[k] < time) last = k; if (last < 0) return false; let h = -1; for (let k = last; k < o.n && o.t[k] < time; k++) { if (o[back][k] > 0) h = -1; else { if (h < 0) h = o.t[k]; if (o.t[k] - h >= 60) return false; } } return true; };
  return list;
}
export function quiet(outings, rule, back) { let n = 0, s = 0; for (const o of outings) { s += o.seconds - 600; let last = -Infinity; for (const k of alarms(o, rule, back)) if (o.t[k] - last > SAME) { n++; last = o.t[k]; } } return { n, weeks: s / WEEK, rate: n / (s / WEEK) }; }
export function leaving(outings, rule, back) {
  const delay = [], walked = [], gone = []; let early = 0;
  for (const o of outings) { const list = alarms(o, rule, back), from = o.left.from; if (list.onAt(from)) { early++; continue; } const k = list.find((q) => o.t[q] >= from && (o.left.back === null || o.t[q] <= o.left.back + 180)); delay.push(k === undefined ? Infinity : o.t[k] - from); if (k !== undefined) { walked.push(o.walked[k]); gone.push(o.gone[k]); } }
  return { delay, walked, gone, early, noticed: mean(delay.map((d) => +(d < Infinity))), cost: mean(delay.map((d) => Math.min(d, NEVER))) };
}

export function tune(rule, quietOnes, leavers, budget) {
  let best = null; for (const t of rule.tries) { const q = quiet(quietOnes, t.make, rule.back); if (q.rate > budget && rule.tries.length > 1) continue; const l = leaving(leavers, t.make, rule.back); if (!best || l.cost < best.cost) best = { ...t, cost: l.cost, tuned: q.rate }; }
  return best;
}
const sec = (d) => (d === Infinity ? 'never' : Number.isNaN(d) ? '-' : `${Math.round(d)}s`);

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const a = args(), budget = a.budget ?? 0.25, errors = String(a.errors || '5,10,20').split(',').map(Number), set = a.test || 'test', T = { q: load(a.raw, 'tune', 'quiet'), on: load(a.raw, 'tune', 'on') }, S = { q: load(a.raw, set, 'quiet'), on: load(a.raw, set, 'on'), back: load(a.raw, set, 'back') };
  console.log(`tuned to at most ${budget} false alarms a week; tuning ${T.q[0].reduce((s, o) => s + o.seconds - 600, 0) / WEEK | 0} weeks, ${T.on[0].length} crossings; reported on ${set}: ${S.q[0].reduce((s, o) => s + o.seconds - 600, 0) / WEEK | 0} weeks, ${S.on[0].length} crossings, ${S.back[0].length} quick ones`);
  for (const error of errors) EVERY.forEach((every, v) => {
    const s = ERRORS.indexOf(error) * EVERY.length + v; console.log(`\nerror ${error} m, every ${every} s`);
    for (const [name, rule] of Object.entries(RULES)) {
      const b = tune(rule, T.q[s], T.on[s], budget); if (!b) { console.log(`  ${name.padEnd(28)} cannot be this quiet`); continue; }
      const q = quiet(S.q[s], b.make, rule.back), l = leaving(S.on[s], b.make, rule.back), c = leaving(S.back[s], b.make, rule.back);
      console.log(`  ${name.padEnd(28)}${String(b.at).padEnd(9)} false/week ${q.rate.toFixed(2).padStart(6)} (${q.n})  noticed ${pct(l.noticed).padStart(4)}  delay ${sec(at(l.delay, 0.5)).padStart(5)} / 9 of 10 ${sec(at(l.delay, 0.9)).padStart(5)}  walked ${Math.round(at(l.walked, 0.5))} m  within 10 s ${pct(mean(l.delay.map((d) => +(d <= 10))))}  quick noticed ${pct(c.noticed)} (before back ${pct(mean(c.delay.map((d, i) => +(d < Infinity && d <= 25))))} in 25 s)  already on ${l.early}`);
    }
  });
}
