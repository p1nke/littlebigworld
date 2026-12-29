// The front door of the engine. The app only needs these.
import { buildNetwork } from './network.js';
import { worldAt } from './world.js';
import { findPlaces, placesIn } from './places.js';
import { bestCrossings, whoElse } from './crossings.js';
import { findChecks } from './checks.js';
export { DEFAULTS } from './rules.js';
export { areaOf, toGeoJSON } from './area.js';
export { routeTo } from './route.js';
export { buildNetwork, worldAt, findPlaces, placesIn, bestCrossings, whoElse, findChecks };

// Everything about one home in one go.
export function explore(osm, home, options = {}) {
  const net = buildNetwork(osm, home, options), world = worldAt(net, home, options);
  if (!world.ok) return world;
  world.places = placesIn(world, findPlaces(osm, net));
  world.crossings = bestCrossings(world, world.places);
  world.checks = findChecks(world, osm);
  return world;
}
