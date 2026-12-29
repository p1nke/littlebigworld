// Three buttons under the answer instead of one long page. The bar stays in reach under the map while a part is being read.
import { t } from '../i18n/index.js';
import { h, calm } from './dom.js';
import { icon } from './icons.js';

export function tabsView(list) {      // [{ id, icon, parts: [view] }]
  const buttons = list.map((d, i) => h('button', { type: 'button', role: 'tab', id: 'tab-' + d.id, 'aria-controls': 'page-' + d.id, onclick: () => pick(i, true), onkeydown: (e) => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!step) return; e.preventDefault(); const n = (i + step + list.length) % list.length; pick(n, true); buttons[n].focus({ preventScroll: true }); } }, icon(d.icon), h('span', {}, t(`app.tab.${d.id}`))));
  const pages = list.map((d) => h('div', { role: 'tabpanel', id: 'page-' + d.id, 'aria-labelledby': 'tab-' + d.id }, d.parts.map((p) => p.el)));
  const bar = h('div', { class: 'tabs', role: 'tablist', 'aria-label': t('app.tab.label') }, buttons), top = h('div', { class: 'tabs-top' }), el = h('div', { class: 'tabbed' }, top, bar, pages);
  function pick(i, jump = false) {
    buttons.forEach((b, k) => { b.setAttribute('aria-selected', String(k === i)); b.tabIndex = k === i ? 0 : -1; }); pages.forEach((p, k) => { p.hidden = k !== i; });
    if (jump && top.getBoundingClientRect().top < bar.getBoundingClientRect().top - 1) top.scrollIntoView({ block: 'start' });      // a new part starts at its beginning
  }
  pick(0);
  return {
    el, update({ world }) { el.hidden = !world; },
    // Brings a part into view, wherever it is kept.
    show(view) { const i = list.findIndex((d) => d.parts.includes(view)); if (i >= 0) pick(i); view.el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); },
  };
}
