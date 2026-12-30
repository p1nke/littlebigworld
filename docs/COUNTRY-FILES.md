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

| **Croatia**, 30 December 2026 | 84 MB in 812 files | 5 MB in 1,581 files, 258,000 house numbers |
| **Finland**, 30 December 2026 | 415 MB in 3,911 files | 15 MB in 3,658 files, 847,000 house numbers |

Both together with the website: 528 MB, 9,999 files, made in about 23 minutes. A home needs 150 to 400 kB of it. The numbers of each run are in `maps/<code>/about.json`.

Limits to keep in mind: Vercel's free plan keeps 10 GB of all versions together, so about 19 versions of this size. Its 100 MB and 15,000-file limits are for uploads from the command line. For a site read from GitHub it names none, and we have not tried it with this much.

## Was it checked?

- With the finished files, eight homes in Zagreb, Split, Rijeka, Tampere, Helsinki, Jyväskylä, Joensuu and Rovaniemi were opened in Chrome: found and drawn in one to two seconds, and nobody outside was asked.
- At 80 random spots in Utrecht and Leipzig, our files held everything the raw map held for the same area, apart from one unconnected point exactly on the edge. They also hold roads that pass through a corner of the area.
- `tests/data/own.test.mjs` reads files made from a made-up town. To make them again after changing the format:
  `python3 -I tools/country.py fi tests/data/country/town.osm --poly tests/data/country/border.poly --register tests/data/country/register.csv --credit "Register of buildings, CC BY 4.0" --out tests/data/country/maps`

## Weak spots

- An address is only as good as OpenStreetMap. Without a house number the street is offered, and the home can be moved on the map.
- A typo in the very first letter goes to Photon.
- Where a street name crosses a border of towns, the town may be the neighbour.

## On Vercel

- Production branch: `site`. `npm run build` writes a `vercel.json` into the finished website that says there is nothing to build. `main` is never put online.
- The repository has to be public: on Vercel's free plan a private one only deploys commits by the owner, and the job writes the branch `site`.
- After a change to the app, run the workflow again. Nothing reaches the website before that.
