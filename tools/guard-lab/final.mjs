// Runs the real createMonitor, one setting for everything, on the raw material of make.mjs.
//   node tools/guard-lab/final.mjs --raw dir --test tune --sweep      which `alarmAt` stays quiet enough in all settings (tuning homes only)
//   node tools/guard-lab/final.mjs --raw dir --test test|cities       the table
import { createMonitor, MONITOR } from '../../src/guard/monitor.js';
import { DOING } from '../../src/guard/walks.js';
import { ERRORS, EVERY } from './make.mjs';
import { load, quiet, leaving, alarms } from './judge.mjs';
import { args, at, mean, pct } from './lib.mjs';

const a = args(), set = a.test || 'test', data = {}; for (const p of ['quiet', 'on', 'back', ...(set === 'test' ? ['far'] : [])]) data[p] = load(a.raw, set, p);
// the raw material holds the distance to the shape, so hand that over instead of a spot on the map
const rule = (options) => (o) => { const m = createMonitor(null, { ...options, distance: (x) => x }); return (k) => m.feed({ x: o.out60[k], y: 0, accuracy: o.accuracy[k], time: o.t[k] }).event === 'left'; };
const t = (d) => (d === Infinity ? 'never' : `${Math.round(d)}`);
for (const alarmAt of a.sweep ? [3, 4, 5, 6, 7, 8, 10, 12] : [a.alarmAt || MONITOR.alarmAt]) {
  let worst = 0, cost = 0; const lines = [], doing = {};
  ERRORS.forEach((error, e) => EVERY.forEach((every, v) => {
    const s = e * EVERY.length + v, r = rule({ alarmAt }), q = quiet(data.quiet[s], r, 'out60'), l = leaving(data.on[s], r, 'out60'); worst = Math.max(worst, q.rate); cost += l.cost / 15; if (a.sweep) return;
    for (const o of data.quiet[s]) for (const k of alarms(o, r, 'out60')) { const d = DOING[o.doing[k]]; doing[d] = (doing[d] || 0) + 1; }
    const c = leaving(data.back[s], r, 'out60'), f = data.far && leaving(data.far[s], r, 'out60'), all = l.delay, w = l.walked, away = l.gone;
    lines.push(`| ${error} m | ${every} s | ${q.rate.toFixed(2)} (${q.n}) | ${pct(l.noticed)} | ${t(at(all, 0.5))} s | ${t(at(all, 0.9))} s | ${Math.round(at(w, 0.5))} m / ${Math.round(at(away, 0.5))} m | ${pct(mean(all.map((d) => +(d <= 10))))} | ${pct(mean(all.map((d) => +(d <= 60))))} | ${pct(c.noticed)} |${f ? ` ${pct(f.noticed)}, ${t(at(f.delay, 0.5))} s |` : ''}`);
  }));
  if (a.sweep) console.log(`alarmAt ${alarmAt}: worst setting ${worst.toFixed(2)} false alarms a week, average wait ${Math.round(cost)} s`);
  else console.log(`${set}, alarmAt ${alarmAt}: ${(data.quiet[0].reduce((x, o) => x + o.seconds - 600, 0) / 36000).toFixed(0)} quiet weeks, ${data.on[0].length} crossings, ${data.back[0].length} quick ones\n| error | every | false alarms a week | noticed | middle delay | 9 of 10 within | walked / away by then | in 10 s | in 60 s | quick noticed |\n${lines.join('\n')}\nfalse alarms while: ${JSON.stringify(doing)}`);
}
