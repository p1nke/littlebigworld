// Makes the raw material: walks, noisy positions, and what each position looks like to the rules. One file per home.
//   node tools/guard-lab/make.mjs --set tune|test|cities --part quiet|on|back|far --from 0 --to 4 --out dir [--map leipzig_all.json --homes homes29.json]
// `tune` and `test` are homes in the west and in the east of Leipzig and need the big map. `cities` uses the demo maps in this repo.
import fs from 'node:fs';
import path from 'node:path';
import { areaOf } from '../../src/engine/index.js';
import { groundOf, quietOuting, leavingOuting } from '../../src/guard/walks.js';
import { random, skyOver, positions } from '../../src/guard/noise.js';
import { distanceOut } from '../../src/guard/monitor.js';
import { barriersOf } from '../../src/engine/network.js';
import { roomFrom } from '../../src/guard/walks.js';
import { createFilter } from './filter.mjs';
import { args, readJson, openMap, homesOnDemo, seedOf, REPO, DEMOS } from './lib.mjs';

export const ERRORS = [5, 10, 20], EVERY = [5, 15, 30, 60, 180];
export const COLUMNS = ['outing', 'setting', 't', 'out60', 'out25', 'cover', 'small', 'accuracy', 'doing', 'walked', 'gone', 'smart'];
export const SIZES = { tune: 16, test: 32, cities: 15 }, PLAN = { quiet: 40 /* hours per home */, on: 30, back: 20, far: 10 /* leavings per home */ };

// Homes with a fast road close by that holds them in: at least 200 m of it, first metres within 500 m on foot, at least 5 places to step over.
const usable = (world) => { if (!world.ok || world.hectares < 8 || world.walls.reduce((s, w) => s + w.metres, 0) < 200) return null; const ground = groundOf(world); return ground.spots.length >= 5 && Math.min(...ground.spots.map((s) => s.metres)) < 500 ? ground : null; };

// → a function that gives home number i of a set: { world, ground, name }
export function homesOf(set, a, options = {}) {
  if (set === 'cities') { const each = SIZES.cities / DEMOS.length, open = {}; return (i) => { const d = DEMOS[Math.floor(i / each)], map = (open[d] ||= openMap(path.join(REPO, 'demo', `${d}.json`), options)); let k = 0; for (const h of (map.homes ||= homesOnDemo(map, 60, 5))) { const world = map.worldOf(h, options), ground = usable(world); if (ground && k++ === i % each) return { world, ground, name: d }; } return null; }; }
  const map = openMap(a.map, options), { sample } = readJson(a.homes), r = random(29), west = set === 'tune', order = sample.map((h) => [r(), h]).sort((p, q) => p[0] - q[0]).map((p) => p[1]).filter(([, lon]) => (west ? lon < 12.36 : lon > 12.385)), found = []; let at = 0;
  return (i) => {
    while (found.length <= i && at < order.length) { const [lat, lon] = order[at++], [x, y] = map.net.proj.toXY(lat, lon); if (found.some((f) => Math.hypot(f.x - x, f.y - y) < 700)) continue; const world = map.worldOf({ lat, lon }, options), ground = usable(world); if (ground) found.push({ x, y, world, ground, name: `${lat},${lon}` }); }
    return found[i] || null;
  };
}

export function walksOf(home, set, i, part, plan = PLAN) {
  const out = []; let hours = 0;
  for (let k = 0; part === 'quiet' ? hours < plan.quiet : k < plan[part]; k++) {
    const r = random(seedOf(set, i, part, k)), walk = part === 'quiet' ? quietOuting(home.ground, r) : leavingOuting(home.ground, r, part); if (!walk) { if (k > 200) break; continue; }
    walk.sky = skyOver(walk, r); hours += walk.x.length / 3600 - 1 / 6; out.push(walk);
  }
  return out;
}

function make(set, i, home, part, options) {
  const { world, ground } = home, area = areaOf(world, { pad: 60 }), out60 = distanceOut(area), out25 = distanceOut(areaOf(world)), H = world.home, guess = groundOf(world, { half: 7 });
  const cover = Math.max(...area.rings.flatMap((q) => q.map(([x, y]) => (out25(x, y) < 40 ? Math.hypot(x - H.x, y - H.y) : 0)))) - 35, small = Math.min(cover, nearestRoad(world));
  const rows = [], outings = []; let smartMs = 0;
  walksOf(home, set, i, part).forEach((walk, k) => {
    const from = walk.left ? walk.left.from : Infinity, walked = new Float32Array(walk.x.length); for (let t = 1; t < walked.length; t++) walked[t] = t <= from ? 0 : walked[t - 1] + Math.hypot(walk.x[t] - walk.x[t - 1], walk.y[t] - walk.y[t - 1]);
    outings.push({ seconds: walk.x.length, left: walk.left });
    ERRORS.forEach((error, e) => EVERY.forEach((every, v) => {
      const smart = createFilter(guess, out60, { seed: seedOf(set, i, part, k, e, v), ...options }), t0 = performance.now();
      for (const p of positions(walk, walk.sky, { error, every })) { const far = Math.hypot(p.x - H.x, p.y - H.y); rows.push(k, e * EVERY.length + v, p.time, out60(p.x, p.y), out25(p.x, p.y), far - cover, far - small, p.accuracy, walk.doing[p.time], walked[p.time], walk.left ? Math.hypot(walk.x[p.time] - walk.left.x, walk.y[p.time] - walk.left.y) : 0, smart.feed(p)); }
      smartMs += performance.now() - t0;
    }));
  });
  return { rows: Float32Array.from(rows), outings, smartMs, cover, small };
}
const nearestRoad = (world) => roomFrom(barriersOf(world.net), world.home.x, world.home.y, 1200);

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const a = args(), get = homesOf(a.set, a); fs.mkdirSync(a.out, { recursive: true });
  for (let i = a.from || 0; i < (a.to ?? SIZES[a.set]); i++) {
    const home = get(i); if (!home) { console.log('no home', i); continue; }
    const t = performance.now(), m = make(a.set, i, home, a.part, {}), file = path.join(a.out, `${a.set}-${a.part}-${i}`);
    fs.writeFileSync(`${file}.f32`, Buffer.from(m.rows.buffer)); fs.writeFileSync(`${file}.json`, JSON.stringify({ home: { lat: home.world.home.lat, lon: home.world.home.lon, name: home.name, hectares: home.world.hectares }, cover: m.cover, small: m.small, outings: m.outings }));
    console.log(a.set, a.part, i, home.name, 'ha', home.world.hectares, 'spots', home.ground.spots.length, 'outings', m.outings.length, 'positions', m.rows.length / COLUMNS.length, Math.round(performance.now() - t), 'ms, of which smart', Math.round(m.smartMs));
  }
}
