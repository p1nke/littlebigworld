// A warning on the child's own device BEFORE the crossing: "you are close to the fast road". How often does it nag, and does it come in time?
//   node tools/guard-lab/nag.mjs --set test --map … --homes … --homesCount 8 [--every 5]
import { areaOf } from '../../src/engine/index.js';
import { segmentGrid } from '../../src/engine/grid.js';
import { positions } from '../../src/guard/noise.js';
import { DOING, roomFrom } from '../../src/guard/walks.js';
import { distanceOut } from '../../src/guard/monitor.js';
import { homesOf, walksOf } from './make.mjs';
import { args, pct, mean } from './lib.mjs';

const a = args(), get = homesOf(a.set || 'cities', a), LINES = [-25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 30, 40], PAUSE = 600, ALONG = DOING.indexOf('along the fast road');
const sum = {}, add = (key, field, v) => { ((sum[key] ||= {})[field] ||= []).push(v); };
for (let i = 0; i < (a.homesCount || 6); i++) {
  const home = get(i); if (!home) continue;
  const out = distanceOut(areaOf(home.world, { pad: 60 })), walls = segmentGrid(home.world.walls.flatMap((w) => w.lines));
  const sets = { quiet: walksOf(home, a.set || 'cities', i, 'quiet', { quiet: 20 }), on: walksOf(home, a.set || 'cities', i, 'on', { on: 20 }) };
  for (const error of [0, 5, 10, 20]) for (const [kind, walks] of Object.entries(sets)) for (const w of walks) {
    const near = positions(w, error ? w.sky : { ...w.sky, map: [0, 0], jx: w.sky.jx.map(() => 0), jy: w.sky.jy.map(() => 0) }, { error, every: a.every || 5 }).map((p) => ({ t: p.time, d: roomFrom(walls, p.x, p.y, 80) < 80 ? out(p.x, p.y) : -99 }));
    for (const line of LINES) {
      const key = `${error}|${line}`, rings = []; let last = -Infinity; for (const p of near) if (p.d > line && p.t - last > PAUSE) { rings.push(p.t); last = p.t; }
      if (kind === 'on') { const t0 = w.left.from, hit = rings.filter((t) => t < t0); add(key, 'minute', +hit.some((t) => t0 - t <= 60)); add(key, 'after', +rings.some((t) => t >= t0 && t <= t0 + 15)); continue; }
      add(key, 'nags', rings.length); add(key, 'hours', w.x.length / 3600 - 1 / 6);
      for (let t = 0; t < w.x.length;) { if (w.doing[t] !== ALONG) { t++; continue; } let e = t; while (e < w.x.length && w.doing[e] === ALONG) e++; if (e - t >= 60) add(key, 'walks', +near.some((p) => p.t >= t && p.t < e && p.d > line)); t = e; }
    }
  }
}
console.log(`warning when the position is past this line (metres from the middle of the road, minus = still on their side), every ${a.every || 5} s`);
for (const [key, s] of Object.entries(sum)) { const [error, line] = key.split('|'); console.log(`error ${error.padStart(2)} m, line ${line.padStart(3)} m: ${(s.nags.reduce((x, y) => x + y, 0) / (s.hours.reduce((x, y) => x + y, 0) / 10)).toFixed(1).padStart(5)} nags a week, on ${pct(mean(s.walks)).padStart(4)} of ${s.walks.length} walks along the road; real crossings warned in the minute before: ${pct(mean(s.minute)).padStart(4)}, only in the 15 s after the first step: ${pct(mean(s.after.map((v, i) => +(v && !s.minute[i]))))}`); }
