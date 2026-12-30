# How it is put together

Plain web files: no server of ours, no packages while running. The source runs as it is; `npm run build` only packs it into fewer files. The parts talk to each other the way [CONTRACT.md](CONTRACT.md) says.

```mermaid
flowchart LR
  person([Parent]) --> app[src/app.js and src/ui<br>the page]
  app --> data[src/data<br>gets the map]
  data --> own[(maps/<br>our files for Finland and Croatia)]
  data -->|address, elsewhere| photon[(Photon)]
  data -->|a square around the home, elsewhere| overpass[(Overpass)]
  data --> demo[(demo/<br>sample places)]
  app --> engine[src/engine<br>works out the world]
  engine --> map[src/map<br>draws it]
  engine --> share[src/share<br>sheets to print]
  words[src/i18n<br>all words] --> app
  offline[src/offline.js, sw.js<br>opens without internet] -.-> app
```

**What happens.** The data part delivers raw map data. The engine turns it into a walking network that knows which side of a fast road you are on, walks outward from the door, and stops where the child may not cross. The map draws the result, and the page puts it into words.

## Where to change what

| You want to change | Look in |
|---|---|
| What counts as a fast road, or as a crossing | `src/engine/rules.js` |
| Which places count (school, playground, …) | `src/engine/places.js`, `src/engine/schools.js` |
| Any words | `src/i18n/en/` |
| Colours | `styles/tokens.css`, then `npm run icons` |
| The page itself | `src/ui/`, joined together in `src/app.js` |
| The map services | `src/data/`, plus `HOSTS` in `tools/check.mjs` and "Privacy" in `README.md` |
| The sample places | [demo/README.md](../demo/README.md) |

## New versions and offline use

After the first visit the app opens from a copy on the phone. Each time it opens, `sw.js` quietly compares every file with the server. A changed app is used from the next opening, or at once when somebody presses reload. There is no version number and no file list to keep up to date. To switch this off for good, replace the content of `sw.js` with:

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const n of await caches.keys()) if (n.startsWith('littlebigworld')) await caches.delete(n); await self.registration.unregister(); })()));
```

## Tools

| Command | What it does |
|---|---|
| `npm run check` | finds missing words, unknown outside hosts, promises of safety, a home that could end up in a link |
| `npm test` | all tests except the browser |
| `npm run test:browser` | uses the app in the installed Chrome, as website, single file and preview |
| `npm run bundle` | makes `dist/littlebigworld.html` and `dist/preview/` |
| `npm run icons` | draws the app icon in all sizes |

A line that `check` complains about although it is right can end with `// check-ok:` and the reason.
