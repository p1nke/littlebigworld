// Small drawings, one line thickness, cut from the same shapes a child would use. They follow the text colour.
import { h, s } from './dom.js';
import { placeSVG, readPalette } from '../map/index.js';

const DRAW = {
  // on the page
  house: 'M4 11.2 12 4l8 7.2V20h-5.4v-5.6H9.4V20H4z',
  find: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3 20.5 20.5',
  here: 'M12 18.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M12 12h.01',
  close: 'M6 6l12 12M18 6 6 18',
  open: 'm6 9.5 6 6 6-6',
  back: 'M9 6 4.5 10.5 9 15M5 10.5h9a5 5 0 0 1 0 10h-3',
  picture: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9h.01',
  pencil: 'M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19zM14 6.5l3.5 3.5',
  child: 'M12 9.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM7 14.5c2-2.5 8-2.5 10 0M12 12.7v4.3M12 17l-3 4.5M12 17l3 4.5',
  voice: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  place: 'M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11zM12 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  rules: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  letter: 'M3.5 6h17v12h-17zM4 6.5l8 6.5 8-6.5',
  bell: 'M12 4a5.5 5.5 0 0 0-5.5 5.5c0 5-2 6.5-2 7.5h15c0-1-2-2.5-2-7.5A5.5 5.5 0 0 0 12 4zM10 20.5h4',
  // things to check
  water: 'M3 8c1.5-2 3-2 4.5 0s3 2 4.5 0 3-2 4.5 0 3 2 4.5 0M3 15c1.5-2 3-2 4.5 0s3 2 4.5 0 3-2 4.5 0 3 2 4.5 0',
  rail: 'M8 3 5 21M16 3l3 18M7.2 8h9.6M6.5 13h11M5.7 18h12.6',
  tram: 'M7 6h10v11H7zM7 12h10M9.5 17 7 21M14.5 17l2.5 4M9 3h6M12 3v3',
  ask: 'M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.3M12 18.5h.01',
  site: 'M4.5 15.5a7.5 7.5 0 0 1 15 0M2.5 15.5h19v3h-19zM10 8.2V5.5h4v2.7',
  gap: 'M3 12h5M16 12h5M10.5 7.5l3 9',
};

export const icon = (name, props = {}) => s('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true', ...props }, s('path', { d: DRAW[name] || DRAW.ask }));

// A place, with the very drawing it has on the map: in colour when the child can go there, pale and behind a fence when not.
let colours = null;
export const freshColours = () => { colours = null; };      // day has turned to night
export function placeMark(kind, inside) {
  colours ||= readPalette(document.documentElement);
  const drawing = new DOMParser().parseFromString(placeSVG(kind, colours, !inside).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 'image/svg+xml').documentElement;
  return h('span', { class: 'mark' }, document.importNode(drawing, true));
}
