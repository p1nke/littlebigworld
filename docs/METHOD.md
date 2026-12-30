# How the measuring works

**The question.** Starting at your door, how far can a child walk without crossing a fast road?

**The answer is a walk, not a circle.** The app takes the free OpenStreetMap map, walks outward from your door along every street and path, up to 800 metres, and turns back wherever it would have to cross a fast road. Then it lays squares of 50 by 50 metres over the ground and counts those the child got to. Each square is a quarter of a hectare. "Possible" is the same walk if every road could be crossed.

## The rules

**What is a fast road?**

| Kind of road | Fast from | When the map gives no speed |
|---|---|---|
| Through roads (trunk to tertiary) | 40 km/h (25 mph) | fast |
| Streets of houses, service roads | 50 km/h (above 30 mph) | slow |
| Small `unclassified` roads | 50 km/h | slow in a town, fast in the countryside, always marked unsure |
| Busways | 40 km/h | fast |
| Slip roads and roads for motor vehicles only | always | fast |

So a British street of houses at 30 mph is slow and a British main road at 30 mph is fast. If a road has several limits, the highest counts: the other direction, another lane, another hour. A limit that holds only in school hours does not make a road slow.

**You know better.** You can call any road fast or slow, and that beats every rule here. Only motorways and railways stay as they are.

**A fast road has two sides.** A child may walk along the pavement on their own side and turn corners. Getting to the other side means crossing. If the map does not mention a pavement, we assume there is one, except on roads of 70 km/h and more and in tunnels longer than 100 metres.

**Where may they cross?** You choose: never, at traffic lights (the starting choice), also at zebra crossings, or anywhere. Lights that are only for a fire station, buses or trams do not count. An island alone does not count.

**Motorways and railways are never crossed on the ground**, not even at a level crossing. Bridges and underpasses over or under them are fine. Trams are not walls.

**Not walked on:** private ways, ways closed to people on foot, indoor passages, garage ramps in tunnels, building sites. Car park lanes and open driveways are walked on.

## When the map is careless

Maps are drawn by people. A wrong "you can get there" is worse than a wrong "you cannot", so doubt counts against the child.

- **Lines that cross without being joined** are taken to meet on the ground, unless the map says one is on a bridge, in a tunnel, covered or on another level. In the Leipzig file this happens 24 times with fast roads and motorways and 46 times with railways. Before this rule, a child could walk straight over a main road there.
- **A path or square drawn on top of a fast road** is not a way across it.
- **Loose ends:** a fast road that stops within 3 metres of another one is joined to it.
- **Where the road stops:** if it stops inside the area we downloaded, it really ends, and a child can walk around the end. If it stops outside, the map was cut there and the road goes on. If we do not know how large the area is, only an end with a street or path going on, or one marked as a dead end, is believed.
- **A stretch without a speed** (up to 300 metres), in the middle of a street that is fast on both sides of it, is fast too. So is a stretch under 50 metres with a lower limit.
- **The strip in the middle** of a wide road, and the inside of a roundabout, is a place to wait, not to stroll. From a crossing, a child can go on to the next crossing or path within about 30 metres. So crossing in two steps works.
- **Missing points:** a fast road is taken to go on across the gap, a path is not.

## Checks

**Two engines.** The first version was written separately, in Python. Both ran on the same 3,000 Leipzig homes, with an 800 metre walk and unsure roads counted as slow. Sizes are in hectares: smallest tenth / middle home / largest tenth.

| | Never cross | At lights | Anywhere | No playground in reach (never / at lights) |
|---|---|---|---|---|
| JavaScript before the fixes on this page | 17.5 / 37.75 / 63.5 | 22.5 / 50 / 79.5 | 31.5 / 68.5 / 95.5 | 14.9% / 7.6% |
| JavaScript now | 16.75 / 37.25 / 63 | 22.5 / 49.75 / 79 | 31.5 / 68.25 / 96 | 15.9% / 7.7% |

"No playground" counts only homes that have one within an 800 metre walk if every road could be crossed. The typical home hardly moved. Single homes did: with "never cross", 71 of 2,984 changed by more than 5 hectares, and 67 of those got smaller. We followed the largest losses to their cause. They were squares drawn on top of a main road, and stretches without a speed in a 50 street. The two engines still differ by 2.4 hectares on average with "never cross". The first version had no railways and counted most tertiary roads as slow.

**Paint test.** On made-up tangles of streets and on real maps, paint is poured out at the door and stops at every fast road. Everything the child reaches without a bridge or tunnel must be painted. It passed on 5,000 tangles and from 30 random spots on each of four real maps (spots right on a road were skipped). The engine before these fixes fails it.

**Town or countryside?** An unclassified road without a speed counts as in town if there are at least 400 metres of house streets, lanes and footpaths within 150 metres of its middle. We tested this on 1,654 Leipzig roads whose signs give the answer: 17% of the country roads were taken for town roads, and 17% of the town roads for country roads. The rule before it got 20% and 24% wrong. It is still a guess, and that is why these roads are marked unsure.

**Middle strips.** The app recognises the two halves of a wide road by their shape and name. Compared with maps that also say which way traffic runs, that finds 97% of the strips. About 2% of what it finds is something else.

**Every step, 600 random homes.** On 30 December 2026 a separate checker, written from this page, went through every step of the walk for 300 random addresses in Finland and 300 in Croatia. 531 gave an answer. Of 500,248 steps, one home had a wrong spot: a child in Pula could slip from a pavement into a road tunnel drawn exactly under the street. That is closed now. The checker caught 1,438 of 1,440 mistakes planted on purpose. It uses the same map, so it cannot see mistakes in the map.

**Why does the walk end?** The same test found 33 homes, mostly in the Finnish countryside, where the page said that fast roads take little or nothing away, although the only way on was a fast road without a pavement. The page now says that the walk stops there. It does so when walking along such roads would give at least a third more ground.

## What it cannot know

- Whether the map is right or up to date. Some of the sample maps are about ten years old.
- Whether there really is a pavement, how wide it is, or whether parked cars, bins or snow block it.
- How fast people really drive, and how many of them there are.
- Whether traffic lights have a green phase for people on foot. Some junctions only have lights for cars.
- Slow streets can be busy too. The app lets a child cross them anywhere.
- Water, dogs, dark corners, strangers, building sites.
- Private roads: a home on one is measured from the nearest public street.
- Level crossings: they count as walls. Letting children over them would make the world of 87 of the 2,984 Leipzig homes more than 5 hectares larger.
- Your child: their age, their eyes and ears, what they do when a ball rolls into the road.

So this is never a promise that a place is safe. It says what the map shows: no fast road in the way. **Walk it together first.**
