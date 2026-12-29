# My Little World

How far can your child walk from home without crossing a fast road? This web page draws the answer as a play rug: everything they can reach is in colour, everything beyond the fast roads is only a pale sketch. It also shows what is in that world, which road holds them in, and which one new crossing would open the most.

![A child's world in colour, held in by fast roads](docs/img/hero.png)

The map can be old or wrong, and it knows nothing about drivers, weather or your child. Use it to talk about limits, then walk the way together first.

## Try it

**On a computer.** You need [Node](https://nodejs.org) 20 or newer.

```
npm run serve
```

Open http://localhost:8080. There is nothing to install.

**On a phone in the same Wi-Fi.** Run `npm run serve -- --phone` and type the address it prints into the phone.

**As one file.** Run `npm install` once, then `npm run bundle`. Send `dist/my-little-world.html` (about 3 MB) to an Android phone and open it with Chrome. It works on a computer too. iPhones usually only preview such files, so use the Wi-Fi way there.

**As an app on the home screen, also without internet.** That needs a real web address. The app is ready for it, but it is not published.

## What works, and what does not yet

Works: the sample places, your own rules for distance and crossings, schools, kindergartens and playgrounds, trying out a new crossing, correcting a road the map has wrong, and opening without internet after the first visit.

Not yet, or not certain:

- **Your own address** uses free map services. They can be slow or busy, and one of the two covers only Europe.
- **Real phones.** Tested in Chrome on a computer that pretends to be a phone, not on a real Android phone or iPhone.
- **Parent alarm.** Tested by simulation and dropped: it could not tell in time. The record is in [docs/GUARD-LAB.md](docs/GUARD-LAB.md).

## Where the maps come from

All map data is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. For your own address the page fetches today's map. The sample places are old: Leipzig from about November 2014, Utrecht from October 2015, Heidelberg from about July 2017, Helsinki from March 2022. Details are in [THIRD-PARTY.md](THIRD-PARTY.md).

## Privacy

1. No account, no tracking, no adverts, no server of ours.
2. Your home and your rules stay on your device. "Forget this home" removes the home and its map.
3. In the countries this website has its own files for, your address is looked up on your device and sent to nobody. Elsewhere, or when it is not found, the search service Photon (photon.komoot.io) receives what you typed.
4. In the same countries the streets come from this website too. Elsewhere a map service (overpass.private.coffee or ovp.dresel.systems) is asked for a wide area around your home. It learns which 300 m square the home is in, never the address or the exact spot.
5. The sheets to print show your home and go nowhere by themselves. Sample places ask nobody anything.

## Tests

```
npm run check           words, hosts and links that should not be there
npm test                everything except the browser
npm install             once, for the next line
npm run test:browser    uses the app in the Chrome on your computer
```

## More

[How it is put together](docs/ARCHITECTURE.md) · [Decisions, with reasons](docs/DECISIONS.md) · [Contract between the parts](docs/CONTRACT.md) · [Parent alarm](docs/GUARDIAN.md)

There is no licence for the code yet. The owner decides; until then, all rights stay with the owner.
