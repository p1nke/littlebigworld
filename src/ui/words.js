// Pieces of text that several parts of the page need, put together the same way everywhere.
import { t, lang } from '../i18n/index.js';
import { h } from './dom.js';
import { minutes, tidyMetres } from './model.js';

export const num = (n) => new Intl.NumberFormat(lang()).format(n);
export const metresText = (m) => num(tidyMetres(m));
export const howFar = (m) => t('app.place.how', { metres: metresText(m), n: minutes(m) });
export const minutesText = (m) => t('app.place.minutes', { n: minutes(m) });
export const pitchText = (n) => t('app.answer.said', { n: num(n) });

export const roadName = (name) => name || t('app.walk.noName');
// A fast road wears tarmac wherever it is mentioned, as it does on the map.
export const roadSign = (name) => h('span', { class: name ? 'road' : 'road road-nameless' }, roadName(name));

// 'A and B', 'A, B and 2 more roads', in the way of each language, with every road as a small sign.
export function roadSigns(names, room = 2) {
  const shown = names.slice(0, room), rest = names.length - shown.length;
  const parts = rest ? [...shown, t('app.place.moreRoads', { n: rest })] : shown;
  let i = 0;
  return new Intl.ListFormat(lang(), { type: 'conjunction' }).formatToParts(parts).map((p) => (p.type === 'element' ? (i++ < shown.length ? roadSign(p.value) : p.value) : p.value));
}

export const placeName = (p) => p.name || t(`places.one.${p.kind}`);
