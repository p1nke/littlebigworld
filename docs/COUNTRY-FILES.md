# Our own map and address files

For some countries the website brings the map and the address search itself, as small files. No server, no cost, and nobody else learns what a visitor types.

## How the app uses them

1. Somebody types an address. The app fetches the lists of streets that start with the same letters, and finds the address on the device.
2. The app fetches the map tiles that cover the walk, cuts out what it needs, and goes on exactly as with an answer from Overpass.
3. Not found, another country, close to a border, or a file that is missing: Photon and Overpass are asked, as before. The visitor can also press "Look in all countries".

The website's own host sees which files are fetched, so it could tell the part of a town and the first letters of a street. It never gets the address.

## Adding a country

1. Add one line to `COUNTRIES` in `src/data/countries.js`.
2. Add its code to the list at the top of the workflow.
3. Run the workflow.

## Making the files

`tools/fetch-country.sh` fetches (Geofabrik first, OpenStreetMap France if that fails) and `tools/country.py` does the work. By hand:

```
pip install osmium shapely numpy
bash tools/fetch-country.sh europe/croatia /tmp/hr
python3 tools/country.py hr /tmp/hr.pbf --poly /tmp/hr.poly --out maps
npm run build        # takes maps/ along into dist/site
```

`.github/workflows/country-files.yml` does this on GitHub once a month: it makes the files, builds the website and puts both on a branch called `site`, which Vercel can then show. The owner agreed to it on 29 December 2026. It writes to that branch and to nothing else. To run it at once: Actions, "Make the country files", "Run workflow".

## What we know about size

| Tried on | Map | Addresses |
|---|---|---|
| Utrecht and around | 1.6 MB | 1.0 MB, 170,000 house numbers |
| Leipzig and around | 2.2 MB | 0.5 MB, 42,000 house numbers |

One tile is at most about 340 kB there. A whole country has not been made yet. The size and the time it takes are in `maps/<code>/about.json` afterwards; look at them before going public.

## Was it checked?

- At 80 random spots in Utrecht and Leipzig, our files held everything the raw map held for the same area, apart from one unconnected point exactly on the edge. They also hold roads that pass through a corner of the area.
- `tests/data/own.test.mjs` reads files made from a made-up town. To make them again after changing the format:
  `python3 -I tools/country.py fi tests/data/country/town.osm --poly tests/data/country/border.poly --register tests/data/country/register.csv --credit "Register of buildings, CC BY 4.0" --out tests/data/country/maps`

## Weak spots

- An address is only as good as OpenStreetMap. Without a house number the street is offered, and the home can be moved on the map.
- A typo in the very first letter goes to Photon.
- Where a street name crosses a border of towns, the town may be the neighbour.
