# Decisions to review

Made by Claude while you were away. Each one says why, and how to undo it. **Needs you** marks the ones only you can make.

## Needs you

1. **Repo name.** The project is now My Little World, but this session is not allowed to rename a repository. On GitHub: Settings → General → Repository name → `my-little-world`. The old address keeps working.
2. **Going public.** The repo is private. Free hosting on GitHub Pages needs a public repo (or a paid plan). Nothing has been made public.

## The idea

3. **What "how big" means.** 50 m squares a child can reach on foot, times 0.25 hectares. Chosen because it is easy to explain and to check. The alternative, a smooth shape, looks nicer but its size depends on how thick you draw it.
4. **Fast road = 40 km/h and up** for through roads, 50 and up for local streets. A parent can change it, and can tap any road to say it is fast or slow, because they know their street better than the map.
5. **A child may walk along a fast road on their own side, turn corners, and cross only where you allow it:** never, at traffic lights (default), also at zebra crossings, or anywhere. The first version of the test ignored pavements and made homes on main roads look like prisons. That was wrong and was fixed.
6. **When the map gives no speed:** through roads count as fast, local streets as slow. Small unclassified roads count as slow in towns and fast in the countryside. All of these are shown as unsure.
7. **Never a safety promise.** The map may be old or wrong. The app says "walk it together first" and lists what it cannot vouch for (water, railways, unknown speeds).

## How it is built

8. **No server, no account, no tracking, no cost.** Plain web files. The visitor's own browser asks free map services for their neighbourhood.
9. **Own map drawing instead of map tiles.** Tiles cost money or have strict limits, and the whole point is a map drawn from the child's side.
10. **One engine, checked two ways.** The engine was written first in Python and then again in JavaScript. On the same 3,000 Leipzig homes they agree: middle home 37.75 against 38.2 hectares, and 14.9% against 14.7% cannot reach a playground nearby without crossing a fast road.
