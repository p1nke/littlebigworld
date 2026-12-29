// The small print: how the size is worked out, whose map it is, and what stays on the device.
import { t, langs, lang } from '../i18n/index.js';
import { h, swap } from './dom.js';

export function footView({ env, onLanguage }) {
  const how = h('details', { class: 'more' }), el = h('footer', { class: 'foot' }, how,
    h('p', {}, env.links ? h('a', { href: 'https://www.openstreetmap.org/copyright' }, t('app.about.credit')) : t('app.about.credit')), h('p', {}, t('app.about.keep')),
    langs.length > 1 && h('p', { class: 'line' }, h('label', { for: 'language' }, t('app.about.language')),
      h('select', { id: 'language', onchange: (e) => onLanguage(e.target.value) }, langs.map((l) => h('option', { value: l, selected: l === lang() }, new Intl.DisplayNames([l], { type: 'language' }).of(l))))));
  let drawn = null;
  return {
    el,
    update({ options }) {
      if (drawn === options.fastFrom) return;
      drawn = options.fastFrom;
      swap(how, h('summary', {}, t('app.about.title')), h('p', {}, t('app.about.walk')), h('p', {}, t('app.about.size')), h('p', {}, t('app.about.fast', { main: options.fastFrom, small: options.fastFrom + 10 })), h('p', {}, t('app.about.map')));
    },
  };
}
