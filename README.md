# Little Big World

How far can your child walk from home without crossing a fast road? Type an address, and this web page draws the answer like a play rug. Everything your child can reach is in colour. Everything beyond the fast roads is only a pale sketch.

![A child's world in Jyväskylä in colour, held in by fast roads](docs/img/hero.png)

The map can be wrong or out of date, and it knows nothing about drivers, weather or your child. Walk the way together before your child goes alone.

## What it does

- **Shows the size of the world** in football pitches, and which roads hold it in.
- **Shows what is in it:** kindergartens, primary schools, playgrounds, parks, libraries, ice cream and more. Also what is just out of reach, and which road is in the way.
- **Follows your rules:** how far your child may walk, where a fast road may be crossed, and what counts as fast.
- **Lets you correct the map** when you know a road or a crossing better.
- **Tries out one new crossing** and shows how much bigger the world would get.

And for doing together:

- **A view for your child:** tap a place, and a small figure walks there and stops at the roads.
- **Our deal:** mark together which streets are fine alone, with a friend, or only with you. Print it for the fridge.
- **A map to colour in,** with boxes to tick for places you have visited.

| The child's view | The map to colour in |
|---|---|
| <img src="docs/img/child.png" width="280" alt="A small figure walks to a kindergarten on the map"> | <img src="docs/img/sheet.png" width="380" alt="The same world as a line drawing to print"> |

It speaks English, Finnish, Croatian, Danish, German, Swedish, French and Spanish. A machine wrote all but the English, and no native speaker has checked them yet. Corrections are welcome.

## Where it works

| | Map and address search |
|---|---|
| **Finland and Croatia** | Part of the website itself. Quick, and your address is sent to nobody. Made again every month. |
| **Everywhere else** | Free public services: Photon for addresses (Nominatim when it is down), Private.coffee and dresel.systems for maps. They can be slow or busy. |

Close to a border, or when an address is not found, the free services help out in Finland and Croatia too. Adding a country is described in [docs/COUNTRY-FILES.md](docs/COUNTRY-FILES.md).

## Privacy

- No account, no cookies, no adverts.
- It counts visitors per day and country, and keeps nothing else about them ([how](api/count.mjs)). The numbers are open to all at [/visits](https://littlebigworld.vercel.app/visits).
- Your home, your rules and your corrections stay on your device. "Forget this home" deletes them.
- Outside Finland and Croatia, Photon gets the address you type, or Nominatim when Photon does not answer. A map service gets a square of about 300 metres that your home is in, never the address.
- Roadworks come from our own list, not from the offices that publish them. Construction sites you mark stay on your device.
- As with every website, the host and these services see the internet address of your device.

## Run it yourself

You need [Node](https://nodejs.org) 20 or newer.

```
npm run serve              open http://localhost:8080, nothing to install
npm run serve -- --phone   the same, for a phone in your Wi-Fi

npm install                once, for the lines below
npm run build              the website as a few small files, in dist/site
npm run bundle             the whole app as one file, dist/littlebigworld.html
```

These use the free services for every country. The files for Finland and Croatia are too big for this branch. A job on GitHub makes them once a month and puts the finished website on the branch `site`.

```
npm run check              words, links and translations
npm test                   everything except the browser
npm run test:browser       uses the app in Chrome on your computer
```

## More

[How it is put together](docs/ARCHITECTURE.md) · [How it is worked out](docs/METHOD.md) · [Where the maps come from](docs/DATA.md) · [Country files](docs/COUNTRY-FILES.md) · [Decisions, with reasons](docs/DECISIONS.md)

## Licence

Copyright © 2026 p1nke. The code is free software under the [GNU Affero General Public License](LICENSE), version 3 or later. You may use, change and share it. If you pass on a changed version, or let people use one on a website, you have to offer them its source under the same licence. It comes without any warranty.

The map data and the lettering have their own licences, see below.

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. The examples in the app use old maps from 2014 to 2022. Everything else that was borrowed is in [THIRD-PARTY.md](THIRD-PARTY.md).
