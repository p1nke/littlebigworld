# What others made

The code of Little Big World itself is under the [AGPL](LICENSE). The things below keep their own licences.

## Map data

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). This covers the sample maps in `demo/` and every map the app fetches. Whoever passes the sample maps on, also in changed form, has to name the source and keep this licence.

The samples are small cut-outs of files that open projects use for their own tests:

| In `demo/` | Cut from | Age of the map |
|---|---|---|
| `leipzig-suedvorstadt`, `leipzig-south`, `leipzig-loessnig` | [GraphHopper](https://github.com/graphhopper/graphhopper), `map-matching/files/leipzig_germany.osm.pbf` | about November 2014 * |
| `utrecht` | [Valhalla](https://github.com/valhalla/valhalla), `test/data/utrecht_netherlands.osm.pbf` | October 2015 |
| `heidelberg` | [openrouteservice](https://github.com/GIScience/openrouteservice), `ors-api/src/test/files/heidelberg.test.pbf` | about July 2017 * |
| `helsinki-kallio` | [r5py sample data](https://github.com/r5py/r5py.sampledata.helsinki), `data/kantakaupunki.osm.pbf` | March 2022 |

\* These two files carry no dates of their edits. OpenStreetMap numbers its points in order, so the highest number in a file tells roughly when it was made; the Utrecht and Helsinki files show which number belongs to which month. The Heidelberg file says September 2024 in its header, but a map from 2024 would hold far higher numbers.

## Lettering

[Andika](https://software.sil.org/andika/), © 2004–2022 SIL International, under the SIL Open Font License 1.1. The full licence is in `assets/fonts/ANDIKA-LICENSE.txt`.

## Tools for developers

[esbuild](https://github.com/evanw/esbuild) (MIT) and [Playwright](https://github.com/microsoft/playwright) (Apache 2.0). Visitors never load them.
