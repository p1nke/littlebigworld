# Decisions to review

Made by Claude while you were away. Each one says why, and how to undo it. **Needs you** marks the ones only you can make.

## Needs you

1. **The name is Little Big World** (the owner's choice, 29 December 2026), `littlebigworld` in addresses and file names. Before that it was How Big Is Their World and then My Little World. The child's own sheet says "My little big world". A quick web search found no other map or children's app with exactly this name. Sony's game series LittleBigPlanet is close in sound. No trademark register was checked.
2. **Going public.** Nothing is public. GitHub Pages needs a public repo or a paid plan. Cloudflare Pages hosts from a private repo for free, so that is the suggested route. Before any publicity, the free map and address services should be asked: they allow light use only.
3. **The old name was given up** because an app, a brand and a children's book already use "My Little World" (see [RESEARCH.md](RESEARCH.md)).
4. **The parent alarm.** Dropped by the owner on 29 December 2026 and removed from the app. The tests stay in the repo as a record. In simulation the message came about 4 minutes (middle case) after the child crossed, some 230 m further on, and never within 10 seconds. Our shape is far better than the circles other apps use (93% of crossings noticed against 20%), so a slower "has been outside for a while" message is possible. It would need an Android app, and following a child is a family choice. See GUARD-LAB.md and GUARDIAN.md.
5. **A licence.** None chosen. Until then nobody else may reuse the code.

## The idea

6. **What "how big" means.** 50 m squares a child can reach on foot, times 0.25 hectares. Chosen because it is easy to explain and to check. The alternative, a smooth shape, looks nicer but its size depends on how thick you draw it.
7. **Fast road = 40 km/h and up** for through roads, 50 and up for local streets. A parent can change it, and can tap any road to say it is fast or slow, because they know their street better than the map.
8. **A child may walk along a fast road on their own side, turn corners, and cross only where you allow it:** never, at traffic lights (default), also at zebra crossings, or anywhere. The first version of the test ignored pavements and made homes on main roads look like prisons. That was wrong and was fixed.
9. **When the map gives no speed:** through roads count as fast, local streets as slow. Small unclassified roads count as slow in towns and fast in the countryside. All of these are shown as unsure.
10. **Never a safety promise.** The map may be old or wrong. The app says "walk it together first" and lists what it cannot vouch for (water, railways, unknown speeds).

## How it is built

11. **No server, no account, no tracking, no cost.** Plain web files. The visitor's own browser asks free map services for their neighbourhood.
12. **Own map drawing instead of map tiles.** Tiles cost money or have strict limits, and the whole point is a map drawn from the child's side.
13. **One engine, checked two ways.** The engine was written first in Python and then again in JavaScript. On the same 3,000 Leipzig homes they agree closely: middle home 37.25 against 38.2 hectares, and 15.9% against 14.7% cannot reach a playground nearby without crossing a fast road. The gap comes mostly from closing leaks the first version had.

## Added during the build

14. **When in doubt, a wall.** A path drawn over a fast road with no bridge or tunnel on the map counts as meeting it. Telling a parent there is no fast road in the way when there is one is the worst mistake.
15. **Railways are walls,** even at level crossings.
16. **A 40 km/h residential street counts as slow, a 40 km/h main road as fast.** My judgement, because main roads carry more traffic. The studies we found do not support the difference, so a parent can change it.
17. **Kindergartens and primary schools come first,** with a pink teddy and a violet satchel. Most maps do not say what level a school is. Then it says "school" and never guesses.
18. **The home is asked for only as a 300 m square.** The map service never learns the exact address. The address search does see what you type.
19. **The shared picture is gone** (the owner's decision, 29 December). The map to print replaces it. Worth knowing if it ever returns: the outline alone gave away the right area for 99% of Leipzig homes.
20. **The letter to the council is gone** (the owner's decision, 29 December). Before, it started at a street corner, never at the home.
21. **Traffic lights are the default, not a claim about children.** One study found children only cross as reliably as adults at about 14.
22. **Sample cities are old maps** (2014 to 2022), and say so. The live app would use today's map.
23. **Eight languages.** English, Finnish, Croatian, Danish, German, Swedish, French and Spanish. The seven were written by a machine and nobody who speaks them has checked them.

## Usability round (29 December 2026)

- **Printed play map.** Black outlines to colour in, a tick box for up to nine places, STOP signs along fast roads and stripes where crossing is allowed. It shows the home, and says so.
- **Child view.** At most two places of a kind. A figure walks there, on the pavement, and is on a fast road only at crossings the parent allows. Reading aloud is off until the speaker is tapped.
- **Our deal.** Three kinds of line: alone, with a friend, only with us. Tapping a place marks only the walk there. Kept on the device and deleted with the home.
- **Shorter page.** Three buttons: Places, Rules, Do together. The new crossing sits under Places, because it opens the way to them. The longest page on a phone went from 6,368 to 4,180 px.
- **Not tested** with a real parent or child, on paper from a real printer, or with a phone's reading voice.

## Getting ready for the internet (29 December 2026)

- **A few packed files** (`npm run build`). A first visit asked for 194 files; now about 30. A return visit asks for 3.
- **Own map and address files, country by country,** Finland and Croatia first (the owner's choice). Photon and the Overpass services stay as the backup for the rest of the world. How it works: [COUNTRY-FILES.md](COUNTRY-FILES.md).
- **Why not our own Photon:** it needs a server that is always on. Files cost nothing and nothing has to be kept running. If many countries join, look at it again.
- **OpenStreetMap addresses only, to begin with.** Finland's official register of buildings is open (CC BY 4.0) and the tool can read it, but mixing its licence with OpenStreetMap's needs a careful look first. Croatia's register page speaks of access limits.
- **"Fast road" is not translated word for word** where that means something else. Croatian says "prometna cesta" (a "brza cesta" is an expressway) and Finnish "vilkas tie". Both mean a road with much traffic, while the app goes by the speed limit. People who speak the languages should decide.
- **The map can be wrong** stands under every answer for a real home, and the privacy text is one tap away at the bottom, or at `#privacy`.

## Known weak spots

- Never tried on a real phone, in Safari or with a screen reader.
- The owner tried the live address search and map in Chrome on 29 December, and both worked. Nobody has tried them under many visitors.
- The files for Finland and Croatia have not been made yet. The tool was tried on Helsinki's centre, Utrecht and Leipzig.
- Panning is not smooth on slow phones in our slowed-down test (33–50 ms a frame).
- In Utrecht some traffic lights are drawn so that they do not join their street, which makes worlds too small.
- Nothing was checked on the street.
