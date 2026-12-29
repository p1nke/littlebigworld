# Guesses, written before anything was measured
Written: 2026-12-29T15:43:55+02:00

Words used
- "typical error E": two out of three positions lie within E metres of the truth. That is the number phones call `accuracy`.
- child is out 10 hours a week. "Quiet enough" = at most 1 false alarm in 4 weeks (40 hours outside).
- "walks on": crosses a fast road at a random spot where it is not allowed, walks on 150-500 m, stays a while.
- "quick": over the road, 10-60 s on the far side, straight back.
- delay is counted from the first step off the child's own pavement.

Shape against circle
 G1  Circle round the home that covers the whole child's world: in the middle home 55% of it lies beyond a fast road [45-65]. Sure that it is over 40%: 75%.
 G2  In at least 95% of homes the child can cross the nearest fast road and still be inside that circle. 90% sure.
 G3  Biggest circle round the home without any fast road: middle radius 130 m [90-200], covers under 15% of the child's world in the middle home. 75% sure.
Alarm
 G4  Plain "outside the shape", E=10 m, every 15 s: more than 10 false alarms a week. 80% sure.
 G5  Best rule, quiet enough, E=10 m, every 15 s: middle delay 75 s [45-150], child has walked about 80 m by then. 65% sure of the range.
 G6  E=5 m every 5 s: middle delay 30 s [15-45]. 60% sure. E=20 m every 15 s: about 3 min [2-6]. 60% sure.
 G7  Alarm while the child is still on the road (within 10 s of stepping off): under 5% of crossings in every setting. 90% sure.
 G8  "Walks on" noticed at all: over 95% at E=5 and 10 m, 85-90% at 20 m. 70% sure.
 G9  "Quick" noticed: under 15% at E=10 m. 85% sure.
 G10 Smart rule (street network, particle filter) against the best buffer + waiting time, both equally quiet: middle delay a third shorter. 55% sure; at least 10% shorter: 75% sure.
 G11 The covering circle notices under 20% of "walks on" crossings at all. 70% sure.
Warning before the crossing, on the child's own device
 G12 A warning near the road goes off on at least 80% of walks home along that road. 85% sure.
     Tuned to nag at most once a week it comes before the first step into the road in under 10% of real crossings. 75% sure.

What would make me say "do not build this"
 K1  Not as "warns when the child crosses the fast road" if, at E=10 m, every 15 s and quiet enough, the middle delay is over 30 s.
     A crossing takes about 10 s, so a later alarm cannot stop anything. I expect this to happen: 85% sure.
 K2  Not even as "tells you that the child has left" if, at E=10 m, every 15 s, the best rule misses more than 1 in 10 children who
     walk on, or the slow cases (1 in 10) take longer than 5 minutes, or it cannot hold 1 false alarm a week.
     I expect it to pass at 10 m (70% sure) and to fail at 20 m (55% sure).
 K3  The shape is not worth it if a simple circle, equally quiet, notices crossings about as fast (within 20%).
     I expect the shape to win clearly: 85% sure.
