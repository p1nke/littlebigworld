// Countries the website carries its own map and address files for. Everywhere else the outside services are asked (overpass.js, geocode.js).
// Adding a country is one line here; then run the workflow "Make the country files" (docs/COUNTRY-FILES.md).
//
// tools/country.py reads COUNTRIES as JSON: keep it plain (double quotes, no comments inside).
//   extract: the file at download.geofabrik.de. town: the admin_level of its towns in OpenStreetMap. box: south, west, north, east, generous.
//   zone: its time zone, to guess where a visitor searches first. names: what people call the country. dull: words in street names nobody would search by.
export const COUNTRIES = {
  "fi": { "extract": "europe/finland", "town": 8, "zone": "Europe/Helsinki", "box": [59.4, 19.0, 70.2, 31.7], "names": "finland suomi finska finnland finlande finlandia", "dull": "" },
  "hr": { "extract": "europe/croatia", "town": 7, "zone": "Europe/Zagreb", "box": [42.3, 13.2, 46.6, 19.5], "names": "croatia hrvatska kroatia kroatien croatie croacia", "dull": "ulica ul put cesta trg setaliste prilaz odvojak naselje i od u na kod" }
};

// The same letters for everybody, so that "Hameentie" finds Hämeentie and "Gunduliceva" finds Gundulićeva. tools/country.py does the same.
const PLAIN = { đ: 'd', ð: 'd', ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', ł: 'l', þ: 'th', ı: 'i' };
export const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[đðøæœßłþı]/g, (c) => PLAIN[c]);
export const wordsOf = (s) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
