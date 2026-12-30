// The language menu in the top corner: a flag, and the list behind it. The look comes from Soonhome.
// A flag is a country and not a language, so the name of the language always stands beside it in the list.
import { t, langs, lang } from '../i18n/index.js';
import { h, s } from './dom.js';
import { FLAGS } from './flags.js';

const flag = (code) => { const el = s('svg', { viewBox: '0 0 60 40', class: 'flag', 'aria-hidden': 'true' }); el.innerHTML = FLAGS[code] || ''; return el; };      // our own drawings, nothing from outside
const nameOf = (code) => { const n = new Intl.DisplayNames([code], { type: 'language' }).of(code); return n[0].toLocaleUpperCase(code) + n.slice(1); };

export function languageView({ onLanguage }) {
  const summary = h('summary', { 'aria-label': `${t('app.about.language')}: ${nameOf(lang())}` }, flag(lang()));
  const el = h('details', { class: 'lang', id: 'language' }, summary, h('div', {}, langs.map((l) => h('button', { type: 'button', value: l, lang: l, 'aria-current': l === lang() ? 'true' : null, onclick: () => (l === lang() ? close() : onLanguage(l)) }, flag(l), nameOf(l)))));
  const close = () => { el.open = false; summary.focus(); };
  document.addEventListener('click', (e) => { if (el.open && !el.contains(e.target)) el.open = false; });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el.open) { e.stopPropagation(); close(); } });
  return { el };
}
