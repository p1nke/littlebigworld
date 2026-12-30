# Where the map comes from

**First our own files** (`src/data/own.js`, [COUNTRY-FILES.md](COUNTRY-FILES.md)), for the countries in `src/data/countries.js`. This page is about everywhere else.

**Tried once for real,** by the owner in Chrome on 29 December 2026. Everything else was tested with made-up answers, because the services could not be reached while this was built.

## Who is asked, and why them

Their rules were read on 29 December 2026.

| Service | For | Its rules, in short | Us |
|---|---|---|---|
| [Private.coffee](https://overpass.private.coffee/) (association in Austria) | map, first choice | Any project, also commercial. No fixed limit. Tell them before going over 10 requests a second. Prefers POST. | one request per search |
| [dresel.systems](https://ovp.dresel.systems/) (one private person) | map, second choice, Europe only | No key. At most 4 at once per visitor. Sends 429 when overloaded. | only when the first fails, one request |
| [Photon](https://photon.komoot.io) by komoot | addresses | Fine for projects with "very occasional searches". No promise that it stays up. | only when somebody presses search |
| [Nominatim](https://nominatim.openstreetmap.org) by OpenStreetMap | addresses, only when Photon gives no answer | [Its rules](https://operations.osmfoundation.org/policies/nominatim/): one request a second for **all visitors of a site together**, never while somebody types, answers kept instead of asked again, credit to OpenStreetMap, and off at once when they ask. | one request per press of the button, kept for the visit; switch: `NOMINATIM = null` in `src/data/geocode.js` |

**Roadworks** come from the offices that publish them, every second night, into two small files on the branch `works` (`tools/works.mjs`, `.github/workflows/works.yml`). Vercel passes them on under our own address, so nothing is published again and none of the offices sees a visitor.

| Source | What it holds | Licence |
|---|---|---|
| [City of Helsinki](https://hri.fi/data/en/dataset/3fe3e476-0f14-48e5-aa1e-e0d7b70d58b3) | permits to dig, with the area and the day the street has to be fit for use again | CC BY 4.0 |
| [Fintraffic](https://www.digitraffic.fi/en/road-traffic/) | works on national roads; we keep those that close the road, or narrow or close the footpath | CC BY 4.0 |
| [City of Zagreb](https://data.zagreb.hr/dataset/prometnice) | streets closed for construction | Otvorena dozvola |

None of them says for certain whether one can walk past, and some areas in Helsinki cover streets people use every day. So they are signs on the map and never change the child's world. Only the parent's own mark does. Not used: Turku (its own page speaks of limited use), Tampere (street permits are not public), Croatian state roads (need an account that the road office grants).

Left out on purpose:

- **overpass-api.de**, the best-known map server. It is now [for the OpenStreetMap community only](https://wiki.openstreetmap.org/wiki/Overpass_API) and discourages websites that only use the data.
- **VK Maps** (free, Russia): we did not want to send visitors' neighbourhoods there. Others need a secret key, which a page without a server cannot keep.

**If the page gets popular:** write to support@private.coffee first, and replace Photon with an own or paid server. Both addresses are in one line each: `SERVERS` in `src/data/overpass.js`, `PHOTON` in `src/data/geocode.js`. New hosts also go into `tools/check.mjs`.

## Manners

- Never two requests at once to one service, at least a second between them, nothing is repeated by itself.
- After "too many requests" a service is left alone for at least 60 seconds, or as long as it says (up to an hour). After a refusal, 10 minutes.
- Maps stay on the device for 30 days, so coming back asks nobody.
- At most 2.5 km around a home, and an answer over 30 MB is cut off.

## What the services learn

**The map service never gets the home.** We divide the world into squares of about 300 by 300 metres and ask for the map around the middle of the square the home is in, 155 m wider on each side so nothing is missing. Everybody in a square sends exactly the same request. In a town that is hundreds of people. In the countryside a square may hold a single house, and then it says nearly as much as the address.

- Every service sees the visitor's internet address and our web address, as with any web page. No cookies are sent, and nothing from the page's own address after the host name.
- Private.coffee says it keeps shortened internet addresses for up to 48 hours, and not the question itself. We found no such statement for the requests to the other two.
- **The address search gets what the visitor types.** That cannot be avoided. Street and town are enough: the house can be picked on the map.
- "Use my location" sends only the square, so it gives back the part of town, not the street.
- Typed addresses are never written to the device. Saved maps are listed by square. `forgetEverything()` removes them all.

## Functions

| | |
|---|---|
| `loadArea({ lat, lon, radiusM, signal, onStatus, fresh })` | `fresh: true` skips the saved map. Adds `cached`, `mapDate`, `centre` (of the square) and `radius`. `onStatus({ step: 'saved'\|'asking'\|'receiving'\|'sorting', server, bytes })` |
| `forgetEverything()` in `overpass.js` | empties the saved maps and searches. `true` when nothing is left |
| `searchAddress`, `reverse` | `reverse` gives `null` when it knows nothing |
| `listDemos()`, `loadDemo(id)` | a translation may bring its own sentence as `data.demo.<id>` |
| `parseUpload(file)` in `upload.js` | Overpass JSON or `.osm`. Nothing is sent. `home` is the middle of the map, a first guess |

Errors: the six codes in the contract, plus `bad-file` (upload) and `cancelled` (its `name` is `AbortError`; show nothing). `busy` may carry `retryAfterS`. An answer that is not a map counts as `busy`. "Empty" from dresel.systems also counts as `busy`, because it may simply not have that country.

What is kept of the map is one list, `LISTS` in `src/data/keep.js`, used by the download, the samples and `tools/extract.py`. The engine must be able to read any tag it needs from there. Coastlines are fetched, but no part uses them yet.

## Sample places

Cut with `python3 -I tools/extract.py <file.osm.pbf> <lat> <lon> <metres> demo/<id>.json --name … --date …`. The start is the centre, on a street.

| id | lat, lon, metres | Source | Map from |
|---|---|---|---|
| leipzig-suedvorstadt | 51.31569 12.37751 1300 | GraphHopper test file | about 2014 |
| leipzig-south | 51.28064 12.36296 1300 | same | about 2014 |
| leipzig-loessnig | 51.29782 12.38790 1300 | same | about 2014 |
| utrecht | 52.09521 5.12865 1300 | Valhalla test file | October 2015 |
| heidelberg | 49.40568 8.68295 1300 | openrouteservice test file | about 2017, estimated from its newest object numbers |
| helsinki-kallio | 60.18706 24.94653 1100 | r5py sample data | March 2022, streets only |

Map data © OpenStreetMap contributors, ODbL.

## Try it by hand

Short request, to paste into a browser. It should give a few streets as JSON:

    https://overpass.private.coffee/api/interpreter?data=[out:json][timeout:20];way[highway~"^(residential|footway)$"](52.0945,5.1280,52.0955,5.1295)->.b;(.b;node(w.b););out body qt;

The full question for central Utrecht, 1100 m. Paste it into https://turbo.overpass.private.coffee:

```
[out:json][timeout:20][maxsize:134217728];
(way[highway~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|service|road|pedestrian|footway|path|track|cycleway|steps|bridleway|corridor|platform|busway|bus_guideway|raceway)$"](52.08453,5.11190,52.10723,5.14860);
rel[highway~"^(pedestrian|footway)$"](52.08453,5.11190,52.10723,5.14860);
way[railway~"^(rail|light_rail|narrow_gauge|subway|preserved|funicular|tram)$"](52.08453,5.11190,52.10723,5.14860);
nwr[leisure~"^(playground|park|pitch|garden|common|recreation_ground|nature_reserve|dog_park|swimming_area|bathing_place)$"](52.08453,5.11190,52.10723,5.14860);
nwr[amenity~"^(school|kindergarten|childcare|library|toy_library|ice_cream|toilets)$"](52.08453,5.11190,52.10723,5.14860);
nwr[shop~"^(kiosk|convenience|supermarket|bakery|confectionery|pastry|ice_cream)$"](52.08453,5.11190,52.10723,5.14860);
nwr[landuse~"^(grass|meadow|forest|recreation_ground|village_green|allotments|cemetery|basin|reservoir)$"](52.08453,5.11190,52.10723,5.14860);
nwr[natural~"^(water|wood|scrub|grassland|heath|wetland|beach|sand|shingle|bay|coastline)$"](52.08453,5.11190,52.10723,5.14860);
nwr[waterway~"^(river|canal|stream|riverbank|dock)$"](52.08453,5.11190,52.10723,5.14860);
nwr[place~"^(square)$"](52.08453,5.11190,52.10723,5.14860);
)->.a;
(.a;
way(r.a)(52.08453,5.11190,52.10723,5.14860);
)->.b;
(.b;node(w.b);
);
out body qt;
```

Address search: `https://photon.komoot.io/api?q=Kapelstraat+Utrecht&limit=8&layer=street`
