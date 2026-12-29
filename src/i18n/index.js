// Words for people. English is the source; other languages fall back to it key by key.
import app from './en/app.js';
import map from './en/map.js';
import places from './en/places.js';
import share from './en/share.js';
import letter from './en/letter.js';
import guard from './en/guard.js';

const flat = (part, words) => Object.fromEntries(Object.entries(words).map(([k, v]) => [`${part}.${k}`, v]));
export const en = { ...flat('app', app), ...flat('map', map), ...flat('places', places), ...flat('share', share), ...flat('letter', letter), ...flat('guard', guard) };
const tables = { en };
export const langs = ['en'];
let current = 'en';

export function addLang(code, words) { tables[code] = words; if (!langs.includes(code)) langs.push(code); }
export function setLang(code) { current = tables[code] ? code : 'en'; return current; }
export const lang = () => current;

// t('places.count', { n: 3 }) – {n} is filled in; a value may be { one, other } and is picked by vars.n
export function t(key, vars = {}, code = current) {
  let v = tables[code]?.[key] ?? en[key];
  if (v === undefined) return key;
  if (typeof v === 'object') v = v[new Intl.PluralRules(code).select(vars.n ?? 0)] ?? v.other;
  return v.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}
