// Construction sites: the ones a parent has marked (nobody walks past those) and the ones a city has published (only signs).
import { t, lang } from '../i18n/index.js';
import { h } from './dom.js';
import { spotOf } from './corrections.js';

const NEAR = 25;         // metres: a published work counts for this child when it is this near to where they walk
export const dayText = (d) => { const at = new Date(d + 'T12:00:00'); return Number.isNaN(+at) ? '' : new Intl.DateTimeFormat(lang(), { day: 'numeric', month: 'long', year: 'numeric' }).format(at); };

// Published works on the child's ground or right at its edge. A sign the parent has put at the same spot replaces them.
export function worksHere(works, world, mine) {
  if (!world?.ok || !works.length) return [];
  const { proj } = world.net, own = mine.map((c) => proj.toXY(...spotOf(c)));
  return works.map((w) => { const [x, y] = proj.toXY(w.lat, w.lon); return { ...w, x, y }; }).filter(({ x, y }) => !own.some(([a, b]) => Math.hypot(a - x, b - y) < NEAR) && world.streets.some((s) => {
    const dx = s.bx - s.ax, dy = s.by - s.ay, k = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(s.ax + k * dx - x, s.ay + k * dy - y) < NEAR; }));
}
// One long work has several signs. This tells how many works there really are.
export const howMany = (list) => new Set(list.map((w) => w.source + '|' + w.name + '|' + w.until)).size;
export const mySites = (corrections, net) => corrections.filter((c) => c.kind === 'site').map((c) => { const [x, y] = net.proj.toXY(...spotOf(c)); return { x, y, mine: true, item: c }; });

export const siteButton = (onSite) => h('p', { class: 'site-line' }, h('button', { type: 'button', class: 'plate site-mark', 'data-key': 'mark-site', onclick: onSite }, hat(), t('app.site.mark')));
export const minePanel = (item, onUndo) => [h('p', {}, item.since ? t('app.site.yours', { date: dayText(item.since) }) : t('app.site.yoursPlain')), h('p', {}, h('button', { class: 'plate', type: 'button', 'data-key': 'site-gone', onclick: () => onUndo(item) }, t('app.site.gone')))];
export const publicPanel = (w, onSite) => [h('p', {}, t('app.site.from', { source: w.source, date: dayText(w.until) })), h('p', {}, t('app.site.ask')), siteButton(onSite)];

export const hat = () => h('span', { class: 'hat', 'aria-hidden': 'true' }, '👷');
