// The small print: how the size is worked out, whose map it is, and what stays on the device.
import { t, lang } from '../i18n/index.js';
import { h, swap } from './dom.js';
import { ownCountries } from '../data/own.js';

export function footView({ env, onForget }) {
  const how = h('details', { class: 'more' }), own = h('p', { hidden: true }), forget = h('button', { class: 'quiet', type: 'button', id: 'forget-home', hidden: true, onclick: onForget }, t('app.home.forget'));
  const privacy = h('details', { class: 'more', id: 'privacy' }, h('summary', {}, t('app.privacy.title')), h('p', {}, t('app.privacy.device')), forget, h('p', {}, t('app.privacy.none')), h('p', {}, t('app.privacy.count')), own, h('p', {}, t('app.privacy.others')), h('p', {}, t('app.privacy.here')), h('p', {}, t('app.privacy.host')));
  if (!env.preview) ownCountries().then((c) => { if (!c.length) return; own.hidden = false; own.textContent = t('app.privacy.own', { countries: new Intl.ListFormat(lang()).format(c) }); }).catch(() => {});
  const led = (ms) => { if (location.hash === '#privacy') { privacy.open = true; setTimeout(() => privacy.scrollIntoView({ block: 'center' }), ms); } };      // a link can lead straight here
  led(1500); window.addEventListener('hashchange', () => led(0));
  const el = h('footer', { class: 'foot' }, how, privacy,
    h('p', { class: 'foot-links' }, env.links ? h('a', { href: 'https://www.openstreetmap.org/copyright' }, t('app.about.credit')) : t('app.about.credit'),
      env.links && h('a', { href: 'https://github.com/p1nke/littlebigworld' }, t('app.about.source'))));
  let drawn = null;
  return {
    el,
    update({ options, mode }) {
      forget.hidden = mode !== 'home';
      if (drawn === options.fastFrom) return;
      drawn = options.fastFrom;
      swap(how, h('summary', {}, t('app.about.title')), h('p', {}, t('app.about.walk')), h('p', {}, t('app.about.size')), h('p', {}, t('app.about.fast', { main: options.fastFrom, small: options.fastFrom + 10 })), !env.preview && h('p', {}, t('app.site.credit')));
    },
  };
}
