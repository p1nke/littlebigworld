// Words for people. English is the source; other languages fall back to it key by key.
import app from './en/app.js';
import map from './en/map.js';
import places from './en/places.js';
import share from './en/share.js';

export const flat = (part, words) => Object.fromEntries(Object.entries(words).map(([k, v]) => [`${part}.${k}`, v]));
export const en = { ...flat('app', app), ...flat('map', map), ...flat('places', places), ...flat('share', share) };
const tables = { en };
export const langs = ['en', 'fi', 'hr', 'da', 'de', 'sv', 'fr', 'es'];
// Fetched only by people who read them. Every file has the same parts and keys as the English ones; `npm run check` compares them.
const LOAD = { fi: () => import('./fi.js'), hr: () => import('./hr.js'), da: () => import('./da.js'), de: () => import('./de.js'), sv: () => import('./sv.js'), fr: () => import('./fr.js'), es: () => import('./es.js') };
let current = 'en';

export function addLang(code, words) { tables[code] = words; if (!langs.includes(code)) langs.push(code); }
// → the language that is ready now. English when the other one cannot be fetched
export async function loadLang(code) {
  if (tables[code] || !LOAD[code]) return tables[code] ? code : 'en';
  try { const parts = (await LOAD[code]()).default; addLang(code, Object.assign({}, ...Object.entries(parts).map(([part, words]) => flat(part, words)))); return code; } catch (e) { console.error(e); return 'en'; }
}
export function setLang(code) { current = tables[code] ? code : 'en'; return current; }
export const lang = () => current;

// t('places.count', { n: 3 }) – {n} is filled in; a value may be { one, other } and is picked by vars.n
export function t(key, vars = {}, code = current) {
  let v = tables[code]?.[key] ?? en[key];
  if (v === undefined) return key;
  if (typeof v === 'object') v = v[new Intl.PluralRules(code).select(vars.n ?? 0)] ?? v.other;
  return v.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}
