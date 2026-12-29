// What people take away with them. Nothing here shows the home unless `showHome` is set. Why and how well: docs/PRIVACY-SHARING.md
//
//   await makeCard(world, { lang, theme, square, showStreets, showHome, map })   → canvas, with canvas.words = { alt, note, private }
//   await makeChangeCard(world, crossing, { lang, theme, square, wide })         → canvas: today / with one crossing. Starts at the corner, not at the home; null when the crossing adds nothing there
//   makeLetter(world, crossing, { lang, senderName, city, wide })                → { subject, body }
//   await makeDealSheet(world, deal, { map, lang })                              → canvas: one A4 sheet for the fridge. Shows the home
//   await shareCard(canvas, { blocked })                                         → 'sent' | 'saved' | 'shown' | 'cancelled'   (call it straight from a tap)
//   await copyLetter(letter, { field })                                          → 'copied' | 'select'      mailto(letter, to) → link
//   printPage(world, { osm })                                                    → opens the print window with one A4 page
export { cardFacts } from './facts.js';
export { makeCard, makeChangeCard } from './card.js';
export { makeLetter } from './letter.js';
export { cornerOf, gainOf } from './corner.js';
export { shareCard, copyLetter, mailto } from './send.js';
export { printPage, printSheet } from './print.js';
export { makePlayMap, playPlaces } from './playmap.js';
export { printPicture } from './print.js';
export { makeDealSheet } from './deal.js';
