// Runs the engine for one map and one home. Works in small steps so a slow phone can keep drawing in between,
// and only redoes what a change really needs.
import { buildNetwork, worldAt, findPlaces, placesIn, bestCrossings, findChecks, routeTo } from '../engine/index.js';
import { roadPointAt } from './corrections.js';

const breathe = () => new Promise((ok) => setTimeout(ok));

export function createExplorer(osm, home, pause = breathe) {
  let net = null, all = [], builtFor = '', routes = new Map();
  const recipe = (o) => JSON.stringify([o.fastFrom, o.unsureIs, o.overrides]);

  return {
    osm, home,
    get net() { return net; },
    isReadyFor: (options) => recipe(options) === builtFor,

    // The slow part: needed for a new map, another "fast from" speed or a correction.
    async build(options) {
      if (recipe(options) === builtFor) return;
      await pause();
      const next = buildNetwork(osm, home, options);
      await pause();
      // places remember which points of the network are at their gate, so they belong to one network
      all = findPlaces(osm, next); net = next; builtFor = recipe(options); routes = new Map();
    },

    // The quick part: walking distance, what may be crossed, and an extra crossing to try out.
    world(options, extra = null) {
      const road = extra ? roadPointAt(net, extra.x, extra.y) : -1;
      const world = worldAt(net, home, { ...options, extra: road < 0 ? null : new Set([road]) });
      if (world.ok) { world.places = placesIn(world, all); world.crossings = []; world.checks = []; }
      return world;
    },

    // The parts of the story that may come a moment later.
    async finish(world) {
      await pause();
      world.crossings = bestCrossings(world, world.places);
      await pause();
      world.checks = findChecks(world, osm);
      return world;
    },

    // The walk to a place. It does not depend on the rules, only on the map and on a crossing being tried out.
    route(world, place, extra = null) {
      const key = place.id + (extra ? '+' + extra.x + ',' + extra.y : '');
      if (!routes.has(key)) routes.set(key, routeTo(extra ? withCrossing(world, extra) : world, place));
      return routes.get(key);
    },
  };
}

// The shortest walk if every road were easy to cross, read back from the distances the engine already has.
// For a place that is cut off, this is the walk a child would want to take, so the road on it is the one in the way.
// With the child's own distances (`world.dist`) it is the shortest walk their rules allow.
export function straightWay(world, place, far = world.distIfSafe) {
  const { net } = world;
  let p = -1;
  for (const g of place.gates || []) if (far[g] < Infinity && (p < 0 || far[g] < far[p])) p = g;
  if (p < 0) return null;
  const metres = Math.round(far[p]), crosses = [], line = [[net.x[p], net.y[p]]], points = [p];
  while (far[p] > 0) {
    let next = -1;
    for (let e = net.head[p]; e < net.head[p + 1]; e++) if (Math.abs(far[net.to[e]] + net.len[e] - far[p]) < 0.02) { next = net.to[e]; break; }
    if (next < 0) {                                  // no street leads back, so the walk came from across the road
      const r = net.roadAt[p]; if (r < 0) return null;
      const R = net.roads[r];
      for (let c = net.first[r]; c < net.first[r] + R.arms.length; c++) if (far[c] < far[p] && (next < 0 || far[c] < far[next])) next = c;
      if (next < 0) return null;
      crosses.push({ x: R.x, y: R.y, names: [...R.names], speed: R.speed, control: R.control });
    } else line.push([net.x[next], net.y[next]]);
    p = next; points.push(p);
  }
  return { metres, line: line.reverse(), crosses: crosses.reverse(), points: points.reverse() };      // points = the same walk as numbers in the network
}

// The same world, but with traffic lights where the new crossing would be, so the walk uses it.
function withCrossing(world, at) {
  const i = roadPointAt(world.net, at.x, at.y);
  if (i < 0) return world;
  const roads = world.net.roads.slice(); for (const r of at.roads || [i]) roads[r] = { ...roads[r], control: 'signals' };      // a wide road has two halves
  return { ...world, net: { ...world.net, roads } };
}
