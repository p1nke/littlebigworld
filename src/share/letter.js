// A short letter to the council about one crossing. It names a street corner, never the home, and nothing in it was measured from the home.
import { t, lang as current } from '../i18n/index.js';
import { cornerOf, gainOf } from './corner.js';
import { opensList } from '../ui/model.js';

const MOST = 6, TELLING = new Set(['kindergarten', 'primary', 'playground', 'school', 'library', 'park', 'pitch', 'water_play']);      // a council does not build crossings for ice cream
const clean = (s, most = 80) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, most);

// options: { lang, senderName, city, wide } – wide: see gainOf in corner.js
export function makeLetter(world, crossing, { lang = current(), senderName = '', city = '', wide = null } = {}) {
  const s = cornerOf(world, crossing); if (!s) return null;
  const w = (key, vars) => t(`letter.${key}`, vars, lang), num = (n) => new Intl.NumberFormat(lang).format(n), road = clean(s.name), corner = clean(s.corner);
  const lat = s.lat.toFixed(5), lon = s.lon.toFixed(5), metres = num(world.options.limitM), gain = gainOf(world, s, wide);
  const rows = opensList(s.opens.filter((p) => TELLING.has(p.kind))), shown = rows.length > MOST + 1 ? rows.slice(0, MOST) : rows, rest = rows.length - shown.length;
  const line = (r) => '- ' + (r.name ? `${clean(r.name)} (${t(`places.one.${r.kind}`, {}, lang)})` : t(`places.count.${r.kind}`, { n: r.n }, lang));
  const body = [
    [city && w('helloCity', { city: clean(city) }), w('hello')],
    [w('intro')],
    [road && w('road', { road }), corner && w('corner', { corner }), w('spot', { lat, lon }), w('link', { url: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}` })],      // check-ok: the crossing, not the home
    [w(`there.${s.control}`, { speed: num(s.speed) })],
    rows.length ? [w('opens', { n: rows.length, metres }), ...shown.map(line), rest > 0 && '- ' + w('more', { n: rest })] : [w('opensNone')],
    gain?.km >= 0.1 && [w('gain', { km: num(gain.km) })],
    [w(`ask.${s.control}`)],
    [w('how')],
    [w('bye'), clean(senderName)],
  ];
  return { subject: road ? w(`subject.${s.control}`, { road }) : w('subjectNoRoad'), body: body.filter(Boolean).map((p) => p.filter(Boolean).join('\n')).join('\n\n') };
}
