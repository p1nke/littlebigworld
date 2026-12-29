// A small panel for things tapped on the map. It never covers the map or blocks the page: tap elsewhere, press Escape or close it.
import { t } from '../i18n/index.js';
import { h, swap } from './dom.js';
import { icon } from './icons.js';

export function createPanel({ onClose }) {
  const title = h('h2', { id: 'panel-title' }), body = h('div', { class: 'panel-body' });
  const el = h('section', { class: 'panel', role: 'dialog', 'aria-labelledby': 'panel-title', tabindex: '-1', hidden: true },
    h('header', {}, title, h('button', { class: 'round', type: 'button', 'aria-label': t('app.take.close'), onclick: () => close() }, icon('close'))), body);
  let from = null;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  function close({ quietly = false } = {}) {
    if (el.hidden) return;
    const had = el.contains(document.activeElement);
    el.hidden = true; swap(body); if (had) from?.focus?.({ preventScroll: true }); from = null;
    if (!quietly) onClose?.();
  }
  return {
    el, close,
    get isOpen() { return !el.hidden; },
    // `again` = the same subject with fresh facts, so the keyboard stays where it is
    show(heading, content, { again = false } = {}) {
      if (again && el.hidden) return;                  // closed while the map was being worked out again
      swap(title, heading); swap(body, content);
      if (again && !el.hidden) { if (document.activeElement === document.body) el.focus({ preventScroll: true }); return; }   // the button used may be gone
      if (!el.contains(document.activeElement)) from = document.activeElement;
      el.hidden = false; el.focus({ preventScroll: true });
    },
  };
}
