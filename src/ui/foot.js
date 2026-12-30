// The small print: how the size is worked out, whose map it is, and what stays on the device.
import { t, langs, lang } from '../i18n/index.js';
import { h, swap } from './dom.js';
import { ownCountries } from '../data/own.js';

export function footView({ env, onLanguage }) {
  const how = h('details', { class: 'more' }), own = h('p', { hidden: true });
  const privacy = h('details', { class: 'more', id: 'privacy' }, h('summary', {}, t('app.privacy.title')), h('p', {}, t('app.privacy.device')), h('p', {}, t('app.privacy.none')), own, h('p', {}, t('app.privacy.others')), h('p', {}, t('app.privacy.here')), h('p', {}, t('app.privacy.host')));
  if (!env.preview) ownCountries().then((c) => { if (!c.length) return; own.hidden = false; own.textContent = t('app.privacy.own', { countries: new Intl.ListFormat(lang()).format(c) }); }).catch(() => {});
  const led = (ms) => { if (location.hash === '#privacy') { privacy.open = true; setTimeout(() => privacy.scrollIntoView({ block: 'center' }), ms); } };      // a link can lead straight here
  led(1500); window.addEventListener('hashchange', () => led(0));
  const el = h('footer', { class: 'foot' }, how, privacy,
    h('p', {}, env.links ? h('a', { href: 'https://www.openstreetmap.org/copyright' }, t('app.about.credit')) : t('app.about.credit')),
    env.links && h('p', {}, h('a', { href: 'https://github.com/p1nke/littlebigworld' }, t('app.about.source'))),
    langs.length > 1 && h('p', { class: 'line' }, h('label', { for: 'language' }, t('app.about.language')),
      h('select', { id: 'language', onchange: (e) => onLanguage(e.target.value) }, langs.map((l) => h('option', { value: l, selected: l === lang() }, new Intl.DisplayNames([l], { type: 'language' }).of(l))))));
  let drawn = null;
  return {
    el,
    update({ options }) {
      if (drawn === options.fastFrom) return;
      drawn = options.fastFrom;
      swap(how, h('summary', {}, t('app.about.title')), h('p', {}, t('app.about.walk')), h('p', {}, t('app.about.size')), h('p', {}, t('app.about.fast', { main: options.fastFrom, small: options.fastFrom + 10 })));
    },
  };
}
