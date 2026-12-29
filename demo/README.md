# Sample places

Small cut-outs of OpenStreetMap, © OpenStreetMap contributors, ODbL. They let the app work without any map service. They are old maps: good for trying things out, not for deciding anything about a real street. Where each one comes from and how old it is: [THIRD-PARTY.md](../THIRD-PARTY.md).

The home in each file is just a spot on the map that shows something interesting. It is nobody's address that we know of.

**Adding one.** `python3 -I tools/extract.py city.osm.pbf LAT LON RADIUS demo/name.json --name "Name" --date 2026-01`, then add it to the list in `src/data/demo.js`. `npm run check` stops when the date or the source is missing.
