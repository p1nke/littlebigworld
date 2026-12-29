# The whole city at once

The app answers "how big is my child's world?" for one home. This does it for every home in Leipzig and Utrecht. The page is `city/index.html`, the results are `city/leipzig.json` and `city/utrecht.json`.

**The maps are old: Leipzig from about November 2014 (judged by its highest object numbers, the file has no date), Utrecht from October 2015.** Some of these crossings may exist by now. Nothing here was checked on the street.

## What came out

| Homes with one nearby that cannot walk to any | Leipzig | Utrecht |
|---|---|---|
| Kindergarten, only traffic lights allowed | 14.7% | 9.8% |
| Primary school, only traffic lights allowed | 19.0% | 19.2% |
| Playground, only traffic lights allowed | 9.0% | 6.5% |
| Kindergarten, no crossing at all | 34.4% | 23.8% |
| Primary school, no crossing at all | 45.8% | 32.0% |
| Playground, no crossing at all | 20.6% | 11.3% |
| Homes counted | 60,657 buildings | 140,095 front doors |

"Nearby" is a walk of 800 m or less if every fast road could be crossed. 10,828 Leipzig homes (17.9%) and 26,585 in Utrecht (19.0%) are cut off from at least one of the three, with lights.

**Cut off often means a detour.** For half of the Leipzig homes cut off from a primary school, the way round by the lights is 1,142 m or less, and 12.0% have no way within 3 km. In Utrecht it is 1,485 m and 37.0%. The high Utrecht figure is partly the map: up to 7,651 of its 26,585 cut-off homes may only look cut off, because lights within 30 m do not join up with their street (Leipzig: 1,481 of 10,828).

**Islands** (fewer than half of at least 50 homes nearby can walk there, with lights): Leipzig 23 kindergartens, 3 primary schools, 46 playgrounds. Utrecht 5, 16 and 62. All are listed in the result files, each with the one crossing that would help it most.

## Where one crossing would help most

Homes that get their first kindergarten, primary school or playground within 800 m. Picked one after another, so each counts only what is left.

| | Leipzig | Homes | Utrecht | Front doors (buildings) |
|---|---|---|---|---|
| 1 | Bornaische Straße, by Ecksteinstraße | 504 | Beneluxlaan, by Socratesbrug (**doubtful, see below**) | 2,005 (12) |
| 2 | Städtelner Straße, by Am Krähenfeld | 435 | Simplonbaan, by Jura | 1,244 (710) |
| 3 | Rathausstraße, by Karl-Liebknecht-Straße | 404 | Laan van Chartroise, by Anton Geesinkstraat | 1,182 (759) |
| 4 | Friedrichshafner Straße, by Gontardweg | 261 | Croeselaan, by Heycopstraat | 1,004 (639) |
| 5 | Theklaer Straße, by Lazarusstraße | 219 | Furkabaan, by Provence | 900 (401) |

Counting every gap closed (a home can have up to three), the best ten close 25% of them in Leipzig and 37% in Utrecht. Closing half takes 34 crossings in Leipzig and 21 in Utrecht.

## Or slow a road to 30

| Leipzig | Homes | Utrecht | Front doors |
|---|---|---|---|
| Städtelner Straße, 2.1 km | 750 | Europalaan, 2.5 km | 2,140 |
| Bornaische Straße, southern part, 3.2 km | 643 | Beneluxlaan, 2.8 km | 2,011 |
| Bornaische Straße, northern part, 1.5 km | 561 | Simplonbaan, 1.0 km | 1,691 |

Each road was rebuilt as a slow street and all homes around it counted again. A child then crosses anywhere on it, which is generous for a wide road with trams.

## Checked by hand

Everything within 250 m of each spot in the raw file:

- **Bornaische Straße:** no lights or crossing on this road. The nearest crossing, 180 m away, is on a side street.
- **Städtelner Straße:** five crossing points within 150 m, all over side streets and drives. None crosses the road itself.
- **Rathausstraße:** lights 97 m along the road. They work, but the way round makes the middle walk to a kindergarten 1,116 m. So this spot shortens a detour.
- **Utrecht, Beneluxlaan:** 12 large buildings beside a big junction with lights at 99 m and an underpass, with no walk out at all on the map. More likely a gap in the map than a missing crossing. **Do not use this one without a visit.**
- The first version also named Catharijnesingel in Utrecht, with lights 5 m away. Spots within 30 m of lights on the same road are now left out.

## A mistake in the first version

The engine first counted both sides of a fast road as the gate of a place beside it. A kindergarten on a main road then looked easy to reach from across it. In a first sample of 3,000 Leipzig homes, correcting it moved the share cut off like this:

| | No crossing | With lights |
|---|---|---|
| Kindergarten | 29.3% → 37.7% | 12.4% → 16.0% |
| Primary school | 36.5% → 45.8% | 17.5% → 21.2% |
| Playground | 15.8% → 19.5% | 8.1% → 9.0% |

On the finished engine, with all Leipzig homes, putting the mistake back (`--far-side-gates`) gives 27.4% instead of 34.4% for kindergartens without crossing, and 11.1% instead of 14.7% with lights. It hid 1,035 of 10,828 cut-off homes.

## Compared with the earlier Python study

It said 6.3% of homes are cut off from a playground, with lights. This says 7.1%. On that study's own homes:

| | Cut off |
|---|---|
| Python study (a sample of 15,000) | 6.3% |
| Our first engine | 6.2% |
| Finished engine with the gate mistake put back | 6.7% |
| Finished engine | 7.1% |

So the two methods agree, and the difference comes from later corrections. All four of its best spots return within 40 m. Three stay in the playground top three here. The fourth, Hauptstraße, falls from 284 homes to 102 with our homes: of 369 candidate buildings around it, 139 are under 50 m² and are now taken for sheds.

## My guesses, written down first

| Guess | Result | |
|---|---|---|
| Leipzig kindergarten, of all homes: 70% near, 56% without crossing, 63% with lights | 59%, 39%, 50% | Missed, too high |
| Leipzig primary school: 45%, 29%, 37% | 34%, 18%, 27% | Missed, too high |
| Cut off, kindergarten: 20% without, 10% with lights | 34%, 15% | Missed, too low |
| Cut off, primary school: 35% without, 18% with lights | 46%, 19% | First missed, second close |
| Nearest one out of reach, kindergarten: 33%, 18% | 42%, 20% | First missed, second close |
| Nearest one out of reach, primary school: 40%, 22% | 48%, 20% | First missed, second close |
| Utrecht kindergarten: 50%, 35%, 43% | 38%, 29%, 34% | Missed, too high |
| Utrecht primary school: 80%, 55%, 68% | 80%, 54%, 64% | Close |
| Utrecht less cut off than Leipzig, with lights | Kindergartens and playgrounds yes, primary schools no, 19.0% against 17.9% overall | Missed |
| Best crossing solves 3%, best ten 20%, half needs more than 40 | 3.7%, 25%, 34 | First two close, last missed |
| Slowing the best road helps at least twice as many as the best crossing | 750 against 504, 1.5 times | Missed |
| Playgrounds 6.3% give or take 1, three of four old spots return | 7.1%, all four | Held |
| At least one of three spots has uncounted help within 100 m | Städtelner Straße has crossings, but not over the road; Rathausstraße's lights were counted | Missed |
| Leipzig in under two minutes | About 21 seconds | Held |

## How far to trust it

- **Buildings are not families.** Leipzig counts a block of flats once. Utrecht has a house number for every home, so it counts front doors. Counting buildings there gives 15.9% instead of 19.2% for primary schools, and Beneluxlaan drops out of the top ten.
- **Which buildings are homes** is a judgement: 11,319 of the 61,323 in Leipzig say so on the map, the other 50,004 just look like one. The rules are at the top of `tools/homes.py`.
- **Primary schools have catchment areas**, and many children do not go to the nearest one.
- **The map often does not say which schools are primary schools.** Leipzig counts only those that do (54). If all 86 unclear ones count too, 12.6% are cut off instead of 19.0%. In Utrecht nearly every named school is counted, and a few were sorted from general knowledge (`city/utrecht.about.json`). With the unclear ones it is 17.2% instead of 19.2%.
- **Utrecht's map hardly shows zebra crossings** (14 points on fast roads), so spots named there may well have one.
- Homes within 800 m of the edge of the map are left out.
- "No fast road in the way" is not a promise that a walk is safe.

## What to do with it

- **A parents' group** can look up its kindergarten or school, see how many homes nearby cannot walk there, and take one spot to the city. Go there first, at school time.
- **A city** can put in its own list of schools and today's map, and compare a crossing with a slower road before deciding.

## Run it again

Needs Node, and Python with `osmium`. `X.osm.pbf` is the city's map file.

```sh
python3 -I tools/extract.py X.osm.pbf 51.34 12.38 16000 map.json --name Leipzig
python3 -I tools/homes.py X.osm.pbf homes.json --name Leipzig
node tools/city.mjs map.json homes.json --about city/leipzig.about.json --curve 60 --out city/leipzig.json
```

For Utrecht: `52.094 5.08925 6500`, its own `--about` file, and `--count door`. The summary it prints holds the tables above. `--unclear-counts` counts the unclear schools, `--far-side-gates` puts the old mistake back. Tests: `node --test tests/city/city.test.mjs`.

The first sample, the raw-map checks, the Python comparison and the walks through single spots came from scratch scripts that are not in the repo (`/home/claude/work/cityreport/scripts`: `gatefix`, `raw`, `who`, `play`, `first2`, `haupt`, `detour`). `gatefix` needs the first engine.

Map data © OpenStreetMap contributors, ODbL.
