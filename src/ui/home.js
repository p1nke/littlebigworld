// Whose world this is: the example with the age of its map, or the parent's own home with a way to change or forget it.
import { t } from '../i18n/index.js';
import { h, swap } from './dom.js';
import { icon } from './icons.js';

export function homeView({ onChange, onForget }) {
  const el = h('section', { class: 'home' });
  return {
    el,
    update({ spot, mode, asking, remembers }) {
      if (!spot) { swap(el); return; }
      if (mode === 'example') {
        swap(el, h('p', { class: 'home-name' }, t('app.home.example', { name: spot.name })), h('p', { class: 'fine' }, spot.mapDate ? t('app.home.oldMap', { date: spot.mapDate }) : t('app.home.oldMapNoDate')));
        return;
      }
      swap(el, h('p', { class: 'home-name' }, icon('house'), h('span', {}, h('strong', {}, spot.label), spot.detail && h('span', { class: 'home-detail' }, spot.detail))),
        h('p', { class: 'home-do' }, !asking && h('button', { class: 'quiet', type: 'button', 'data-key': 'change', onclick: onChange }, t('app.home.change')), h('button', { class: 'quiet', type: 'button', 'data-key': 'forget', onclick: onForget }, t('app.home.forget'))),
        !remembers && h('p', { class: 'fine' }, t('app.home.notKept')));
    },
  };
}
