# Contract between the parts

Everyone builds against this page. Adding to it is fine. Breaking it is not: if something here is wrong, say so instead of quietly changing it.

## Ground rules

- Plain JavaScript modules, no build step, no runtime dependencies, no trackers, no accounts, no server of ours. Works as static files.
- The engine (`src/engine`) never touches the page, the network or the clock. It runs the same in Node and in the browser.
- Coordinates inside the engine are metres east/north of the home (`x` right, `y` up). Screens flip `y`.
- Words for people go through `t('key')` (see Languages). Short, plain, no jargon, and **never a promise that something is safe**.
- The exact home stays on the device. It goes to the free map services only as far as needed to fetch the map, and never into a link, a picture or a letter unless the parent chooses that.
- Every number shown must come from the engine. No made-up examples presented as real.

## Files and owners

| Folder | What |
|---|---|
| `src/engine/{geo,grid,rules,network,reach}.js` | roads, speeds, crossings, the walk outward |
| `src/engine/{world,places,crossings,area,route,checks}.js` | the child's world and what is in it |
| `src/data/{overpass,geocode,demo,cache}.js` | getting the map |
| `src/map/*` | drawing the map |
| `index.html`, `src/app.js`, `src/ui/*`, `styles/*` | the app |
| `src/share/*` | picture and letter |
| `src/guard/*`, `tools/guard-lab/*` | parent alarm |
| `src/i18n/*` | words |
| `tools/*`, `docs/*`, `tests/<part>/*.test.mjs` | tools, notes, tests (`npm test`) |

## Map data

The shape the Overpass API returns: `{ elements: [ {type:'node',id,lat,lon,tags?}, {type:'way',id,nodes,tags}, {type:'relation',id,members,tags} ] }`.
Packed neighbourhoods in `demo/*.json` add `{ name, mapDate, centre, radius, home:{lat,lon}, attribution }`.

## Engine (`src/engine/index.js`)

```js
const world = explore(osm, home, options)      // everything in one go
// or step by step, to change an option without rebuilding the map:
const net   = buildNetwork(osm, home, options) // rebuild only when fastFrom, unsureIs or overrides change
const world = worldAt(net, home, options)      // cheap: limitM and cross can change freely
const all   = findPlaces(osm, net)             // once per map
world.places    = placesIn(world, all)
world.crossings = bestCrossings(world, world.places)
```

`home` is `{lat, lon}`. Options, with their defaults:

```js
{ limitM: 800,            // longest walk from home, metres
  cross: 'signals',       // 'none' | 'signals' (traffic lights) | 'marked' (also zebra crossings) | 'anywhere'
  fastFrom: 40,           // km/h
  unsureIs: 'auto',       // 'auto' | 'fast' | 'slow'
  overrides: { ways: { [wayId]: 'slow'|'fast' }, crossings: { [nodeId]: 'signals'|'marked'|'none' } } }
```

`world`:

```js
{ ok: true,                       // or { ok:false, reason:'no-street-near', home, options, net }
  home: {lat,lon,x,y}, options, net,
  door: {x,y,point,metres,scrap,onFastRoad},   // where they step out; scrap = the map has a gap here
  hectares, possible, share,                   // size now, size if every road were safe to cross, hectares/possible (0..1)
  squares: [[i,j,metres]],                     // 50 m squares reached
  streets: [{ax,ay,bx,by,da,db,side,way}],     // reached stretches; da/db = metres walked from home (use for the growing animation)
  walls: [{name,metres,speed,speedKnown,nearest,lines:[[ax,ay,bx,by,side]]}],   // fast roads that hold them in, longest first; side 1 = they are on the left of a→b
  places: [Place], crossings: [Crossing], checks: [Check],
  dist, order, distIfSafe, orderIfSafe }       // raw arrays, indexed by network point
```

`net.ways`: `[{id,name,highway,cls,speed,speedKnown,unsure,path,line:[[x,y]]}]` with `cls` = `slow | fast | motorway | rail`. `net.proj.toXY(lat,lon)` / `.toLatLon(x,y)`.

`Place`: `{ id, kind, name, x, y, lat, lon, ring|null, status, metres, gates }`
- `kind`: `playground park pitch kindergarten primary school library ice_cream shop water_play toilets`. `primary` = primary school. `school` = a school whose level the map does not say, or an older one.
- `status`: `inside` (they can walk there), `cut-off` (near enough, but a fast road is in the way), `far`.

`Crossing` (a spot where one new safe crossing would help): `{ road, x, y, lat, lon, names:[...], speed, gain /* ha */, opens:[Place], metres }`

`Check` (things a map cannot vouch for, inside the world): `{ kind:'water'|'rail'|'tram'|'unsure-speed'|'no-pavement'|'map-gap'|…, name, metres, x, y, wayIds? }`

Also: `place.level` (`'unknown'` when the map does not say), `crossing.roads` (both halves of a dual carriageway), `crossing.control` (`'signals'` or `'marked'` when lights or stripes are already there and the chosen rule forbids using them), and `whoElse(net, crossing, places, options)` → street kilometres and names that would gain a walk. For `whoElse`, load the map around the crossing (about 1,600 m), not around the home.

**Trying out a new crossing:** `worldAt(net, home, { ...options, extra: new Set([crossing.road]) })` is the world if that crossing existed.

`areaOf(world, {pad, step})` → `{ rings:[[[x,y]]], hectares, contains(x,y), … }`, `toGeoJSON(world, area)`: the world as a shape on the ground.

`routeTo(world, place)` → `{ metres, line:[[x,y]], crosses:[{x,y,names,speed,control}] }` or `null`: the walk with the fewest and best-protected crossings.

## Data (`src/data`)

```js
await loadArea({ lat, lon, radiusM = 1100, signal, onStatus })  // → map data as above, plus { fetchedAt, source }
await searchAddress(text, { lang, near, signal })               // → [{ label, detail, lat, lon }]
await reverse({ lat, lon })                                     // → { label } , optional
listDemos()  // → [{ id, name, note, mapDate }]      await loadDemo(id)
```
Errors are thrown as `{ code: 'offline'|'busy'|'timeout'|'too-big'|'empty'|'blocked', message }` so the app can say something useful.

## Map (`src/map/index.js`)

```js
const map = createMap(element, { onTapWay(way), onTapPlace(place), onTapCrossing(crossing), onPick({lat,lon}), reducedMotion })
map.setWorld(world, { osm, animate: true })   // draws it; resolves when the growing animation ends
map.setSelection({ place, route, crossing } | null)
map.setTheme('light' | 'dark')
map.fit('world' | 'possible'), map.resize(), map.destroy()
map.toCanvas({ width, height, labels, home, theme })  // a still picture for sharing
```
Colours come from CSS variables in `styles/tokens.css`.

## Share (`src/share`)

```js
await makeCard(world, { map, lang, showStreets: false, showHome: false }) // → canvas/Blob, private by default
makeLetter(world, crossing, { lang, senderName?, city? })                  // → { subject, body } plain text
```

## Parent alarm (`src/guard`)

`createMonitor(area, options)` → `monitor.feed({ x, y, accuracy, time })` → `{ state:'inside'|'edge'|'outside'|'lost', event?:'left'|'back'|'lost'|'found', since }`. Pure logic, no phone features, so it can be tested with made-up walks.

## Languages (`src/i18n`)

`t(key, vars)`, `setLang(code)`, `langs`. One file per language, `en.js` is the source. Keys are grouped by part: `app.*`, `map.*`, `places.*`, `share.*`, `letter.*`, `guard.*`. Put your part's English words in `src/i18n/en/<part>.js`; they are merged in `src/i18n/index.js`.

## Look

A play rug. Everybody knows the carpet with roads on it. **Colour means "I can go there"**: the child's world is in full rug colours, everything beyond is a pale pencil sketch. Fast roads are heavy tarmac that stops the colour. At night the world is lit like a neighbourhood seen from the air, and the rest is dark.
