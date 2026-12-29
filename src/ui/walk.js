// The walk to one place in words: how long, and every fast road on it, with or without lights. The map shows the same line.
import { t } from '../i18n/index.js';
import { h, rich } from './dom.js';
import { howFar, metresText, roadSigns } from './words.js';

export function walkText(place, route, { tried }, onFixCrossing) {
  if (!route) return h('p', {}, t('app.walk.noWay'));
  const isNew = (c) => tried && Math.hypot(tried.x - c.x, tried.y - c.y) < 4;
  // two halves of one wide road right after each other are one crossing for a person, but two for the map
  const spots = route.crosses.filter((c, i, all) => !(i && all[i - 1].control === c.control && all[i - 1].names.join() === c.names.join() && Math.hypot(all[i - 1].x - c.x, all[i - 1].y - c.y) < 30));
  if (!spots.length) return h('p', {}, t('app.walk.clear'));
  const detour = place.status === 'cut-off' && route.metres > place.metres + 20;
  return [detour && h('p', {}, t('app.walk.straight', { metres: metresText(place.metres) }) + ' ' + t('app.walk.around', { metres: metresText(route.metres) })), !detour && h('p', {}, t('app.walk.crosses')),
    h('ul', { class: 'crosses' }, spots.map((c) => h('li', { class: 'cross-' + (isNew(c) ? 'new' : c.control) }, h('span', {}, roadSigns(c.names.length ? c.names : [''], 2)), ' ',
      h('span', { class: 'cross-how' }, isNew(c) ? t('app.walk.new') : t(`app.walk.${c.control}`)), ' ',
      !isNew(c) && c.control === 'none' && h('button', { class: 'quiet', type: 'button', onclick: () => onFixCrossing(c) }, t('app.walk.fixCrossing')))))];
}
export { howFar, rich };
