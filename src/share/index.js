// What people take away with them. The two sheets are for the family's own wall and show the home; the letter never does.
//
//   await makePlayMap(world, { osm, lang })                        → canvas: one A4 sheet to colour in
//   await makeDealSheet(world, deal, { map, lang })                → canvas: one A4 sheet for the fridge
//   await printPicture(canvas, alt)                                → opens the print window with that sheet
//   makeLetter(world, crossing, { lang, senderName, city, wide })  → { subject, body }
export { makeLetter } from './letter.js';
export { cornerOf, gainOf } from './corner.js';
export { printPicture } from './print.js';
export { makePlayMap, playPlaces } from './playmap.js';
export { makeDealSheet } from './deal.js';
