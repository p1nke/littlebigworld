// What people take away with them. The two sheets are for the family's own wall and show the home.
//
//   await makePlayMap(world, { osm, lang })                        → canvas: one A4 sheet to colour in
//   await makeDealSheet(world, deal, { map, lang })                → canvas: one A4 sheet for the fridge
//   await printPicture(canvas, alt)                                → opens the print window with that sheet
export { printPicture } from './print.js';
export { makePlayMap, playPlaces } from './playmap.js';
export { makeDealSheet } from './deal.js';
