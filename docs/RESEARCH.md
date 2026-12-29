# Research

Looked up on 29 December 2026. **(title only)** means it came up in a search but was not opened.

## What this changes for the project

1. **The name is risky for a public launch.** It is already on an iPhone app, a trade brand and a children's book sold in Finland.
2. **We found no tool that does the same thing.** The nearest ones judge a route to school, not the area around a home.
3. **40 km/h is a fair line for main roads.** But the engine counts a *residential* street at 40 as slow, and the evidence does not support treating that differently.
4. **Allowing traffic lights by default does not mean a child can judge traffic.** In one study, children got across every time only from age 14.
5. **Hosting:** the repo can stay private and the site can still be free, on Cloudflare.
6. **Map licence:** the credit goes on the map and on every shared picture. City results need the data or the method published too.
7. **School level is rarely in the map.** Show "school" when the level is unknown.

## 1. Is the idea right?

**Yes, with one limit: studies measure what children are allowed to do, not how many metres they roam.** A comparison in metres across generations: not found.

- **Finland came first of 16 countries**, then Germany, Norway, Sweden and Japan. England was seventh. The Netherlands was not included. About 18,000 children aged 7 to 15 answered between 2010 and 2012, so this is not "today", and the authors warn that samples differed ([Policy Studies Institute, 2015](https://www.nuffieldfoundation.org/sites/default/files/files/7350_PSI_Report_CIM_final.pdf)).
- **Most Finnish children could cross main roads alone at 8.** In the other countries that point came by 11 (same report).
- **England shrank fast.** In 1971, 80% of children aged 7 and 8 went to school without an adult. In 1990 it was 9% (same report).
- **Traffic** looked like the strongest influence on what parents allow, ahead of fear of strangers. But national road deaths matched the country ranking poorly (same report).
- **Speed and harm.** Pooled studies put the risk of death for a person on foot at 5% when hit at 30 km/h, 13% at 40, 29% at 50 and 50% at 59 ([Hussain and others, 2019](https://documentserver.uhasselt.be/bitstream/1942/28369/2/Peer%20reviewed%20final%20version.pdf)). These are speeds at impact, not speed limits. They cover mixed ages, with no separate figure for children.
- **Seeing a fast car.** When a car's image also moved sideways, children aged 6 to 11 noticed its approach reliably only below about 25 mph (40 km/h). Adults managed nearly 40 mph. This was a screen test, not a street ([Wann and others, 2011](https://orca.cardiff.ac.uk/115041/2/0956797611400917.pdf)).
- **Judging gaps.** In a simulator with cars at 25 mph, 6-year-olds were hit in 8% of crossings, 10-year-olds in 5% and 12-year-olds in 2%. From 14 there were no hits ([University of Iowa, 2017](https://now.uiowa.edu/node/46856)).

## 2. Is 40 km/h a fair default?

**Yes for main roads, counting 40 itself as fast. 30 zones are rightly slow.**

- The pooled study supports limits of 30 to 40 km/h where many people walk ([Hussain, 2019](https://documentserver.uhasselt.be/bitstream/1942/28369/2/Peer%20reviewed%20final%20version.pdf)). The looming study argues for 20 mph (about 30 km/h) near homes and schools ([Wann, 2011](https://orca.cardiff.ac.uk/115041/2/0956797611400917.pdf)).
- So 30 is the cautious line and 40 the upper end.
- **Weak spot:** residential streets become fast only at 50. Either use 40 there too, or say so in the app.
- Official positions of the WHO, UN and EU: **not checked**. The Dutch road-safety institute's page could not be read automatically.

## 3. Does it already exist?

**Not that we found, in six searches across five languages, plus GitHub. That is not proof.** The parts exist separately:

| Nearest | What it does | How it differs |
|---|---|---|
| [Koululiitu](https://static.traficom.fi/sites/default/files/media/file/Hankemuistio_Koululiitu_tien_ylitt%C3%A4minen.pdf) (Finland) | Risk score for roads on the way to school, on a map. Used by almost 150 municipalities (2018) | For officials. Routes, not an area. No play places |
| [Can they walk to it?](https://github.com/dihyiing/auckland-walk-to-school) (Auckland, 2026) | Walks to school, busy roads crossed, and the worst crossing points | One city, school only. **The closest in method** |
| [Pacewalker](https://github.com/wilsonlowsg-beep/pacewalker) (Singapore) | Compares the fastest and the lowest-risk walk to school | Routes only, one country. |
| [Bicycle Network Analysis](https://github.com/azavea/pfb-network-connectivity/blob/HEAD/src/analysis/connectivity/reachable_roads_low_stress_calc.sql) (US) | What can be reached using only low-stress streets | Same idea, for bicycles and whole towns |
| [SafeStreets](https://github.com/Poseidon-t/walkability-methodology) | Walkability score for any address | A score, not a child's area |
| [SpeelScan](https://windesheim.nl/getmedia/c18f172b-cd28-4099-9317-f4ca6bc51ef6/SpeelScan-Bakker-2014.pdf) (Netherlands) | Checklist for judging play spots. Uses 400 m for ages 5 to 12 | Fixed circles, roads not treated as barriers |

- **German:** playground-access studies turned up, such as [IW Köln 2026](https://www.iwkoeln.de/fileadmin/user_upload/Studien/Kurzberichte/PDF/2026/IW-Kurzbericht_2026-Erreichbarkeit-Spielpl%C3%A4tze.pdf) (title only), but no tool for parents.
- **Swedish:** planning guides, such as [Boverket 2020](https://www.boverket.se/globalassets/publikationer/dokument/2020/barnkonsekvensanalyser-i-stadsplaneringen.pdf) (title only).

What seems new is the combination: any home, the whole area, the road that holds the child in, and the crossing that would open the most.

## 4. The name

**Fine for a private project. Risky for a public launch. This is not legal advice, and no trademark register was searched.**

"My Little World" is a common phrase in exactly this field (all title only):

- an iPhone app called [MyLittleWorld](https://apps.apple.com/ie/app/mylittleworld/id1223609457)
- [My Little World Limited](https://www.ankorstore.com/brand/my-little-world-limited-19996), a brand on a European wholesale site
- a book, [Space: My Little World](https://www.suomalainen.com/products/space-my-little-world-1.oembed), at the Finnish bookshop Suomalainen

None appears to be a map app. The main problems: hard to find, hard to own. "Minun pieni maailmani": no exact use found in one search. Web addresses such as mylittleworld.com or .fi: **not checked**.

Alternatives, one web search each at most, plus GitHub and npm:

| Name | Result |
|---|---|
| **As Far As the Big Road** | No use found. **Our pick** |
| **How Big Is Their World** | No exact use found besides this project. Close to the picture book [How Big Is the World?](https://booksforkeeps.co.uk/review/how-big-is-the-world/) |
| Roamling | **Rejected:** already a [walking game](https://github.com/bigdevwhale/roamling) |

Check a trademark register (EUIPO, PRH) and the web address before launch.

## 5. Map licence

**Free to use, also publicly. Give credit, and share the data behind published results.** Based on the [licence text](https://github.com/spdx/license-list-data/blob/main/text/ODbL-1.0.txt). Not legal advice.

- **Our own map drawing** (4.3): show "© OpenStreetMap contributors", linked, and say the data is under the ODbL.
- **Shared pictures** (4.3): the credit must travel with the picture, so draw it into the image. The picture itself need not be under the ODbL (4.5b).
- **City results** (4.4, 4.6): if they come from a reworked copy of the map data, offer that data under the ODbL, or the method that made it. Publishing our code and settings should cover the second option.
- **Sample files and exported areas:** treat them as map data, and keep the credit and licence inside the file.

OpenStreetMap's detailed credit rules for pictures: [guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) (not opened). Rules of the map servers are in `DATA.md`.

## 6. Free hosting with a private repo

**Use Cloudflare.** The simplest option we could confirm.

| Host | Private repo, free? | Limits |
|---|---|---|
| GitHub Pages | **No.** Needs a public repo or [a paid plan](https://github.com/github/docs/blob/main/data/reusables/gated-features/pages.md) | [1 GB site, about 100 GB a month](https://github.com/github/docs/blob/main/content/pages/getting-started-with-github-pages/github-pages-limits.md) |
| Cloudflare Pages | [**Yes**](https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/partials/pages/get-started-git-connect-pages.mdx) | [500 builds a month, 20,000 files, 25 MB each](https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/docs/pages/platform/limits.mdx). [Visits to plain files are unlimited](https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/docs/pages/functions/pricing.mdx) |
| Netlify | Not confirmed | 300 credits a month, about 30 GB, says [a community list](https://github.com/ripienaar/free-for-dev) |

Cloudflare now [points new projects to Workers](https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/partials/pages/workers-for-new-projects.mdx) rather than Pages. Its file limits are the same, with [3,000 build minutes a month](https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/docs/workers/ci-cd/builds/limits-and-pricing.mdx).

## 7. Kindergartens and primary schools

**Expect most to have a name, but not a school level. How complete they are in Finland: no study found, and we did not search for one specifically.**

- **Our own count**, in seven old map extracts (2013 to about 2017, two Finnish ones from 2019): 5 of 439 schools had any level tag. 199 of 260 kindergartens had a name. Only 4 of the schools were Finnish, too few to judge Finland.
- **Finnish schools:** Statistics Finland publishes [Educational institutions](https://stat.fi/en/services/statistical-data-services/geographic-data/educational-institutions) as map data (title only). Its statistics are reported to be [CC BY 4.0](https://github.com/markusl/statfin-mcp). Confirm both before use.
- **Finnish kindergartens:** the education agency runs a register, [Varda](https://github.com/Opetushallitus/varda). Open locations with a licence: not found.
