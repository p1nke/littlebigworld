# Can a stranger find the home from a shared picture?

Tested on Leipzig: 73,614 house outlines, a stranger with the picture, the public map and our public program. Guesses were written down before measuring.

## What gives a home away

| Clue | Guess | Measured |
|---|---|---|
| Centre of the shape, neighbourhood known | 130 m off | 110 m off (middle case) |
| Outline laid on the known neighbourhood | under 10 m off | 17 m off, about the distance from house to street; 2 homes fit perfectly |
| **Outline alone, turned, somewhere in the whole city** | right area in 95%, 20 m off | right area in **99%, 21 m off** |
| The same, smoothed by 80 m | 75%, 70 m off | 98%, 21 m off |
| The same, smoothed by 150 m | 40%, 120 m off | 86%, 25 m off |
| Exact pitches and percent only | 60 homes in the city fit | 14 fit; only 2 when the neighbourhood is known |
| One road name | 80% exist once in the city | 87% |
| Distances to three places, to 10 m | 5 homes left or fewer | 5 left in the whole city |
| The suggested crossing | a quarter lie within 100 m of the door | 21% |

The guess about smoothing was wrong: **turning, smoothing and leaving out streets protect against a glance, not against a program.**

## What we do instead

- **The picture is drawn from a shared spot**, one per 250 m square and side of a road, never from the door. All homes that belong to a spot get the same picture, so there is nothing in it to tell them apart. If less than 750 m of lived-in street shares the spot, there is no real shape at all: the card shows rough numbers and a drawing that says it is only a drawing.
- By default no streets, no names and no home marker. Numbers are rounded.
- **Letter and before-and-after card** start at a street corner near the crossing. All lists and sizes are worked out from there.
- **The printed page** uses the shared spot and gives no distances.

Measured with this in place, middle case: 106 homes share a picture (worst tenth 45 or fewer, 2.8% of homes fewer than 20). 73% of homes have a spot, the others get the drawing. The shown shape overlaps the true one by 78%, its size is 9% off. With each home loading its own map as the app does, 203 of 205 homes got exactly their group's picture; the other two were given a neighbouring spot. About 112 homes would send a letter naming the same corner (ten letters, worst 8).

## What remains

- **The neighbourhood can be found** from the default picture by somebody who writes a program. With streets or names on, anybody can.
- A group is a few streets. Whoever already knows something else (a photo of the house, the surname) can narrow it down.
- Pictures made with different settings narrow it too: three crossing rules leave 76 homes in the middle case, 17 in the worst tenth.
- A crossing with no named street nearby stays where it is, so that letter can point closer to the home.
- The drawing's rough numbers do come from the real home. Rounding that hard left about 57 homes in a known neighbourhood.
- Homes were counted in one city. In the app only street length is known, so in thinly built places a group can be smaller.
- **A screenshot of the app shows the home.** We cannot prevent that.
- `showHome` shows everything. `showStreets` never marks the home, and gives the drawing when there is no shared spot.
