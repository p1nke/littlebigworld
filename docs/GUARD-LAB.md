# Can the parent alarm work?

## Verdict

**Do not build it as an alarm for crossing a fast road.** In the simulation it came about 4 minutes after the child stepped into the road, when the child had walked about 230 m. It never came within 10 seconds, and a crossing takes about 12.

Two of the three "do not build this" lines, written down before anything was measured, were crossed:

| Line | Result (10 m error, a position every 15 s) | |
|---|---|---|
| K1: no crossing alarm if the middle delay is over 30 s | 243 s | **crossed: do not build** |
| K2: not even "your child has left" if more than 1 in 10 are missed, 1 in 10 take over 5 minutes, or it cannot hold 1 false alarm a week | 7% missed, 0.26 false alarms a week, but 1 in 10 take 576 s or more | **crossed, on the slow cases only** |
| K3: our shape is not worth it if a simple circle does about as well | the circle notices 20% of crossings, our shape 93% | passed |

What is left: a late, honest **"they have been outside for a while"**. It must never be sold as protection. For a parent these may be worth more, and none of them needs to know the side of the road: "arrived at the playground", "home again", "not home by six", "where was the phone last seen". They were not tested here.

Everything below is simulated. No phone and no child took part.

## What a parent can expect

`createMonitor`, one setting for everything, on 16 Leipzig homes it was not tuned on: 66 weeks of children who never leave (10 hours out a week), 320 children who cross and walk on, 240 who cross and come straight back.

| How good are the positions? | New position every | False alarm about once in | Of 100 who walk on, noticed | Usual delay | 1 in 10 takes at least | Walked by then | Quick crossing and back noticed |
|---|---|---|---|---|---|---|---|
| Open street (5 m) | 15 s | 4 weeks | 96 | 3 min | 6 min | 180 m | 1 of 100 |
| | 60 s | 5 weeks | 93 | 4 min | 7 min | 230 m | 0 |
| | 3 min | 5 weeks | 90 | 6 min | 15 min | 340 m | 0 |
| Normal street (10 m) | 15 s | 4 weeks | 93 | 4 min | 10 min | 230 m | 2 of 100 |
| | 60 s | 5 weeks | 90 | 6 min | not noticed | 300 m | 0 |
| | 3 min | 5 weeks | 76 | 9 min | not noticed | 400 m | 0 |
| Tall buildings (20 m) | 15 s | 3 weeks | 86 | 5 min | not noticed | 270 m | 1 of 100 |
| | 60 s | 5 weeks | 73 | 7 min | not noticed | 340 m | 0 |
| | 3 min | 5 weeks | 62 | 11 min | not noticed | 440 m | 0 |

"5 m" means two of three positions are within 5 m, the number a phone shows as its accuracy. "Noticed" means within the 15 minutes or so that each simulated child stayed outside. Add the time a message needs to reach the parent.

- **Other cities** (Utrecht, Heidelberg, Helsinki, 2 homes each): the same picture, a little worse. 83 of 100 noticed at 10 m and 15 s.
- **Walking too far without crossing** is easier: 99 of 100 noticed, usual delay 158 s.
- **False alarms went slightly over the goal** of one in 4 weeks: up to 0.40 a week at 20 m error.

**Can it be faster?** Only by crying wolf. Rules tuned to one false alarm a week got the usual delay down to about 100 s at 10 m, and on new homes they then gave 1.1 to 1.5 false alarms a week. The bare shape without any patience reacts in about 16 s, and gives 25 false alarms a week.

## Is our shape better than a circle? Yes

149 Leipzig homes, the middle home. The first number allows crossing at traffic lights, the second never allows crossing.

| | Lights allowed | Never cross |
|---|---|---|
| Radius of the circle that covers the child's world | 751 m | 736 m |
| Share of that circle that is the child's world | 26% | 21% |
| Share where a fast road is in the way | 17% | 26% |
| Share of its street ground that is off limits (behind a road or too far) | 55% | 64% |
| Homes where a child can step over the nearest fast road and still be in the circle | 100% | 100% |
| Children who cross, walk on 150 to 500 m and **never** leave the circle, even with perfect positions | 73% | 78% |
| Radius of the biggest circle round the home without a fast road | 107 m | 107 m |
| Share of the child's world it covers | 6% | 10% |

So a circle is either blind to most crossings or too small to live in. The small one went off about 12 times a week. If the parent also moves the middle of the small circle as cleverly as possible, it covers 37% and 49%.

**But our shape has a blind spot too.** With traffic lights allowed, about half of the fast road beside a Leipzig child's world (51%, 149 homes, measured on an earlier version of the engine) has the child's world on *both* sides. Crossing there between the lights does not leave the shape, so no area alarm can notice it. With "never cross" it is 9%. The table above counts only crossings that do leave the shape.

## Which rule is best?

Each rule tuned on 10 homes in western Leipzig, separately for every setting, then run on the 16 eastern ones. Here 10 m and 15 s:

| Rule | False alarms a week | Noticed | Usual delay | 1 in 10 at least |
|---|---|---|---|---|
| Covering circle | 0.44 | 20% | never | never |
| Bare shape | 25 | 100% | 16 s | 80 s |
| Shape and a buffer (80 m) | 0.21 | 54% | 520 s | never |
| Buffer and waiting time | 0.32 | 83% | 353 s | never |
| Buffer that follows the accuracy, and waiting time | 0.49 | 91% | 211 s | 876 s |
| Evidence counter | 0.58 | 93% | 163 s | 417 s |
| Particle filter on the street network | 0.55 | 94% | 211 s | 658 s |

The delays are not fully comparable, because most rules became noisier on new homes than on the homes they were tuned on. No rule comes near 30 s. The street network filter was not better than the small counter, so `createMonitor` uses the counter, with one stricter setting that stayed quiet in all 15 settings on the tuning homes. That is why it is slower than the 163 s here. It is possible that a better filter exists; this one was not polished further.

**Most false alarms are not the phone's fault.** One of the 16 homes caused 12 of the 17 false alarms at 10 m and 15 s. A child there spends 20% of their playing time on ground they may use but that lies outside the drawn shape, over 60 m from any mapped street. The same happened at one of the 6 homes in other cities. Letting a parent add a meadow to the shape would probably help more than a cleverer rule. Not tested.

## A warning before the crossing, on the child's own device

No. 8 homes, a position every 5 s, 10 m error, at most one warning per 10 minutes:

| Warn when the position is | Warnings a week | Real crossings warned in the minute before |
|---|---|---|
| within 10 m of the middle of the road | 17 | 20% |
| over the middle | 11 | 13% |
| 40 m past the middle | 1 | 0% |

Within 10 m it goes off on nearly every walk along a road that holds them in. The child is allowed to walk there, so it would learn to ignore it. Better positions do not help: a child about to cross stands where a child walking home walks.

## The guesses

Written before measuring, unchanged in [`guesses.md`](../tools/guard-lab/results/guesses.md).

| | Guess | Result |
|---|---|---|
| G1 | 55% of the covering circle is beyond a fast road | **failed**: 17% (26% with "never cross"). Most of it is yards, fields and streets too far away |
| G2 | the nearest fast road can be crossed inside the circle in 95% of homes | held: 100% |
| G3 | circle without a fast road: about 130 m, under 15% of the world | held: 107 m, 6% |
| G4 | bare shape: over 10 false alarms a week | held: 25 |
| G5 | usual delay 75 s, at most 150 s (10 m, 15 s) | **failed**: 243 s as built, 163 s for the best rule tuned to this setting |
| G6 | 30 s at 5 m every 5 s; about 3 min, at most 6, at 20 m | **first half failed**: 170 s as built, 97 s at best. Second half held: 307 s |
| G7 | under 5% noticed within 10 s | held: 0% as built |
| G8 | over 95% noticed at 5 and 10 m, 85 to 90% at 20 m | **half failed**: 96%, 93%, 86% |
| G9 | quick crossings: under 15% noticed | held: 2% |
| G10 | the network filter is a third faster than buffer and waiting | **failed**: 211 s against 211 s for the better of the two buffer rules |
| G11 | the covering circle notices under 20% | borderline: 20% |
| G12 | warning before: on 80% of walks along the road, and useless when quiet | held |

## What was assumed

Nothing about phones was looked up or measured; it comes from general knowledge. All numbers stand at the top of `src/guard/noise.js` and `src/guard/walks.js`.

- **Positions:** the error keeps its direction for 30 to 120 s. A big jump of 30 to 120 m comes about every half hour. 4% of positions never arrive. Indoors most are missing and the rest are 40 m off.
- **Accuracy:** the phone claims 70 to 120% of its real error.
- **Streets:** the pavement lies 4.5 to 10 m from the middle of the carriageway. The middle crossing is 15 m and 12 s.
- **Children:** 40% of what they do is going to places, 25% yards, 15% walking along the fast road, 10% standing at it, 10% visiting friends. A child who lives right on a main road would do worse.

Two flaws in the rules were found on the tuning homes and fixed before the test homes were judged: the counter treated coming back as evidence for leaving, and the filter called streets inside the drawn shape "outside". The warning test ran on some of the test homes and nothing was tuned with it.

## What a simulation cannot show

- **Real phone errors.** Beside tall buildings they can sit on the wrong side of the street for many minutes. That would be worse than here.
- **Whether the phone sends every 15 s** in a pocket with the screen off, and what that does to the battery.
- **Where children really go,** and whether the phone is with them. A phone on a bench looks like a child on a bench; `still` only says how long it has not moved.
- **What parents do** with a late alarm, or after the third false one.
- **Whether the map is right.**

## The cheapest real test: one afternoon, one phone

Two adults, no child.

1. Pick a fast road with houses and a pavement on both sides. Install any free app that records a GPS track, and set it to one point every 5 s or as often as it can.
2. Phone in a trouser pocket, screen off. Walk 10 minutes up and down the near pavement. Cross at the lights. Walk 10 minutes up and down the far pavement. Note the clock time of every change of side.
3. Do it three times, once beside the tallest buildings you can find. Then leave the phone on a bench for 20 minutes.
4. Lay the tracks over the map. For each point ask one thing: is it on the right side of the road?

**What it decides:** if more than 1 point in 10 is on the wrong side, or wrong points come in runs of a minute or longer, the simulation was kind and the crossing alarm is dead. If nearly every point is on the right side even beside tall buildings, the assumptions here were too harsh and it is worth running the lab again with the real errors. Look at the times too: gaps of minutes with the screen off end the idea whatever the accuracy.

## Using the monitor

```js
const monitor = createMonitor(areaOf(world, { pad: 60 }));     // pad 60, not the default: yards count as inside
monitor.feed({ x, y, accuracy, time });                         // time in SECONDS
monitor.at(time);                                               // call this every minute when nothing arrives
```

It says `lost` after 10 minutes without a usable position, ignores late and repeated ones, and never raises the alarm on a single position. `edge` means it is too close to tell the side. Show it like that.

## Repeat it

Fixed seeds. The big map is made with `tools/extract.py` and is not in this repo, nor is the list of homes; `cities` and the circle script without arguments work with the demo maps alone. The runs used a frozen copy of the engine from 29 December 2026, so a later engine will move the numbers a little.

```
node tools/guard-lab/circle.mjs
node tools/guard-lab/make.mjs --set cities --part quiet --out raw      (then --part on, --part back)
node tools/guard-lab/final.mjs --raw raw --test cities
node tools/guard-lab/judge.mjs --raw raw                               (needs the tune and test sets, so the big map)
```

Full tables: `tools/guard-lab/results/`.
