// Small drawings, one line thickness, cut from the same shapes a child would use. They follow the text colour.
import { s } from './dom.js';

const DRAW = {
  // on the page
  house: 'M4 11.2 12 4l8 7.2V20h-5.4v-5.6H9.4V20H4z',
  find: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3 20.5 20.5',
  here: 'M12 18.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M12 12h.01',
  close: 'M6 6l12 12M18 6 6 18',
  open: 'm6 9.5 6 6 6-6',
  back: 'M9 6 4.5 10.5 9 15M5 10.5h9a5 5 0 0 1 0 10h-3',
  picture: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9h.01',
  letter: 'M3.5 6h17v12h-17zM4 6.5l8 6.5 8-6.5',
  bell: 'M12 4a5.5 5.5 0 0 0-5.5 5.5c0 5-2 6.5-2 7.5h15c0-1-2-2.5-2-7.5A5.5 5.5 0 0 0 12 4zM10 20.5h4',
  // places
  kindergarten: 'M4 13h7v7H4zM13 13h7v7h-7zM8.5 4h7v7h-7z',
  primary: 'M4 20v-8.5L12 6l8 5.5V20zM12 6V2.5h4M10 20v-4.5h4V20M8 13h.01M16 13h.01',
  school: 'M4 20v-8.5L12 6l8 5.5V20zM12 6V2.5h4M10 20v-4.5h4V20M8 13h.01M16 13h.01',
  playground: 'M3.5 20 7 5h10l3.5 15M9.5 5v10M14.5 5v10M8.5 15h7',
  park: 'M12 21v-9M12 15.5a5.75 5.75 0 1 0 0-11.5 5.75 5.75 0 0 0 0 11.5zM12 15l3-3',
  library: 'M12 7c-2-1.7-5-2-8.5-2v13c3.5 0 6.5.3 8.5 2 2-1.7 5-2 8.5-2V5C17 5 14 5.3 12 7zM12 7v13',
  pitch: 'M3.5 6h17v12h-17zM12 6v12M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  ice_cream: 'M7.5 11 12 21.5 16.5 11M6.5 11h11M7.5 11a4.5 4.5 0 1 1 9 0',
  shop: 'M5.5 8.5h13L19.5 20h-15zM9 11V7a3 3 0 0 1 6 0v4',
  water_play: 'M3 10c1.5-2 3-2 4.5 0s3 2 4.5 0 3-2 4.5 0 3 2 4.5 0M3 16c1.5-2 3-2 4.5 0s3 2 4.5 0 3-2 4.5 0 3 2 4.5 0',
  toilets: 'M3 8.5 5 16l2.25-6L9.5 16l2-7.5M20.5 10a3.25 3.25 0 1 0 0 4.5',
  // things to check
  water: 'M3 8c1.5-2 3-2 4.5 0s3 2 4.5 0 3-2 4.5 0 3 2 4.5 0M3 15c1.5-2 3-2 4.5 0s3 2 4.5 0 3-2 4.5 0 3 2 4.5 0',
  rail: 'M8 3 5 21M16 3l3 18M7.2 8h9.6M6.5 13h11M5.7 18h12.6',
  tram: 'M7 6h10v11H7zM7 12h10M9.5 17 7 21M14.5 17l2.5 4M9 3h6M12 3v3',
  ask: 'M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.3M12 18.5h.01',
  gap: 'M3 12h5M16 12h5M10.5 7.5l3 9',
};

export const icon = (name, props = {}) => s('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true', ...props }, s('path', { d: DRAW[name] || DRAW.ask }));

// A place on a round mark. In colour when the child can go there, only a pencil outline when not: the same rule as on the map.
export const placeMark = (kind, inside) => { const m = document.createElement('span'); m.className = `mark ${inside ? 'mark-in' : 'mark-out'} kind-${kind}`; m.append(icon(DRAW[kind] ? kind : 'ask')); return m; };
