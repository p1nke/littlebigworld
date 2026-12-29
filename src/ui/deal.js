// The deal on the page: a way into the map to mark streets together, what was marked, the promises, and a sheet for the fridge.
import { t, lang } from '../i18n/index.js';
import { h, s, swap, announce } from './dom.js';
import { icon } from './icons.js';
import { num } from './words.js';
import { LEVELS, PROMISES, markStreet, markWalk, markLines, dealLists, isMarked } from './dealmodel.js';

const SHOWN = 6, parts = () => import('../share/index.js');
const stamp = (level) => s('svg', { viewBox: '0 0 48 14', class: `stamp stamp-${level}`, 'aria-hidden': 'true' }, s('path', { d: 'M5 7H43' }));
export const promiseText = (p, cross) => t(p === 'cross' ? `app.deal.promise.cross.${cross}` : `app.deal.promise.${p}`);
export const listText = ({ names, nameless }, most = SHOWN) => { const some = names.slice(0, most), rest = names.length - some.length; return [some.join(', ') + (rest ? ' ' + t('app.deal.more', { n: num(rest) }) : ''), nameless && t('app.deal.paths', { n: num(nameless) })].filter(Boolean).join(', '); };

export function dealView({ env, getMap, getOsm, onOpen, onClose, onChange }) {
  const el = h('section', { class: 'deal', id: 'deal', 'aria-labelledby': 'deal-title' });
  const says = h('p', { class: 'kid-says deal-says', role: 'status' }), pens = LEVELS.map((l) => h('label', { class: 'choice' }, h('input', { type: 'radio', name: 'deal-level', value: l, checked: l === 'alone', onchange: () => { level = l; say('app.deal.how'); } }), stamp(l), h('span', {}, t(`app.deal.${l}`))));
  const undo = h('button', { class: 'plate plate-small', type: 'button', id: 'deal-undo', disabled: true, onclick: () => { const m = past.pop(); undo.disabled = !past.length; if (m) set({ marks: m }); } }, icon('back'), t('app.fix.undo'));
  const done = h('button', { class: 'sign', id: 'deal-done', type: 'button', onclick: () => close() }, t('app.fix.done'));
  const over = h('div', { class: 'kid deal-over', hidden: true }, h('div', { class: 'kid-top' }, h('strong', { class: 'kid-leave' }, t('app.deal.title'))), h('div', { class: 'kid-low' }, h('div', { class: 'kid-talk' }, says), h('div', { class: 'choices', role: 'radiogroup', 'aria-label': t('app.deal.stamps') }, pens), h('p', { class: 'deal-do' }, undo, done)));
  let world = null, deal = null, level = 'alone', past = [], address = '', turn = 0, state = null;
  const say = (k, v) => { says.textContent = t(k, v); };

  function set(change) { deal = { ...deal, ...change }; onChange(deal); if (!over.hidden) getMap().setMarks(markLines(world, deal.marks)); }
  function open() { world = state.base; past = []; undo.disabled = true; over.hidden = false; document.body.classList.add('is-kid'); onOpen(over.querySelector('.kid-low')); getMap().setMarks(markLines(world, deal.marks)); say('app.deal.how'); pens[0].querySelector('input:checked')?.focus({ preventScroll: true }); }
  function close() { if (over.hidden) return; over.hidden = true; document.body.classList.remove('is-kid'); onClose(); draw(); document.getElementById('deal-open')?.focus({ preventScroll: true }); }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  function put(next, name) { if (!next) return false; past.push(deal.marks); undo.disabled = false; set({ marks: next }); says.textContent = name; return true; }

  function fold() { turn++; if (address) URL.revokeObjectURL(address); address = ''; }
  async function sheet(box) {
    fold(); const mine = turn; swap(box, h('p', { class: 'is-busy' }, t('app.take.making')));
    try {
      const { makeDealSheet, printPicture } = await parts(), made = await makeDealSheet(state.base, deal, { map: getMap(), osm: getOsm(), lang: lang() }), blob = await new Promise((ok) => made.toBlob(ok, 'image/png')); if (mine !== turn) return; address = URL.createObjectURL(blob);
      const save = env.save && h('a', { class: 'plate', href: address, download: 'our-deal.png' }, t('app.take.save'));
      swap(box, h('div', { class: 'desk' }, h('p', { class: 'desk-do' }, env.print && h('button', { class: 'sign', type: 'button', onclick: () => printPicture(made, made.words.alt) }, t('app.take.print')), save), !save && h('p', { class: 'fine' }, t(env.touch ? 'app.take.hold' : 'app.take.rightClick')), h('img', { class: 'sheet', src: address, alt: made.words.alt }), h('p', {}, h('strong', {}, t('app.take.playPrivate'))))); box.scrollIntoView({ block: 'start' }); announce(made.words.alt);
    } catch (e) { console.error(e); if (mine === turn) swap(box, h('p', {}, t('app.take.failed'))); }
  }

  function draw() {
    if (!state?.world) { el.hidden = true; return; } el.hidden = false; fold();
    const w = state.base, some = isMarked(w, deal), lists = some && dealLists(w, deal.marks), box = h('div', { id: 'deal-sheet' });
    const later = (change) => { deal = { ...deal, ...change }; onChange(deal); fold(); swap(box); };      // typing must not rebuild the field somebody is in
    const tick = (p) => h('li', {}, h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: !deal.off.includes(p), onchange: (e) => later({ off: e.target.checked ? deal.off.filter((x) => x !== p) : [...deal.off, p] }) }), h('span', {}, promiseText(p, state.options.cross))));
    swap(el, h('h2', { id: 'deal-title' }, t('app.deal.title')), h('p', {}, t('app.deal.lead')),
      some && h('ul', { class: 'deal-lists' }, LEVELS.filter((l) => lists[l].names.length || lists[l].nameless).map((l) => h('li', {}, stamp(l), h('span', {}, h('strong', {}, t(`app.deal.${l}`)), h('span', {}, listText(lists[l])))))),
      h('p', { class: 'cross-do' }, h('button', { class: some ? 'plate' : 'sign', type: 'button', id: 'deal-open', 'data-key': 'deal-open', onclick: open }, t(some ? 'app.deal.change' : 'app.deal.open')), some && h('button', { class: 'quiet', type: 'button', 'data-key': 'deal-clear', onclick: () => { set({ marks: {} }); draw(); } }, t('app.deal.clear'))),
      some && [h('h3', {}, t('app.deal.promises')), h('ul', { class: 'ticks' }, PROMISES.map(tick)),
        h('p', { class: 'line' }, h('label', { for: 'deal-own' }, t('app.deal.own')), h('input', { type: 'text', id: 'deal-own', maxlength: 90, value: deal.own, oninput: (e) => later({ own: e.target.value }) })),
        h('p', { class: 'line' }, h('label', { for: 'deal-by' }, t('app.deal.by')), h('input', { type: 'time', id: 'deal-by', value: deal.by, oninput: (e) => later({ by: e.target.value }) })),
        h('p', { class: 'cross-do' }, h('button', { class: 'sign', type: 'button', id: 'deal-make', onclick: () => sheet(box) }, t('app.deal.make'))), box]);
  }
  return {
    el, over, close, get isOpen() { return !over.hidden; },
    street(way) { if (!put(markStreet(world, deal.marks, way, level), way.name || t('app.deal.path'))) say(way.cls === 'slow' ? 'app.deal.far' : 'app.deal.fast'); },
    place(p) { const name = p.name || t(`places.one.${p.kind}`); if (!put(markWalk(world, deal.marks, p, level), t('app.deal.walk', { place: name }))) say('app.deal.cut'); },
    update(next) { const same = state && state.base === next.base && deal === next.deal && state.options.cross === next.options.cross; state = { ...next }; if (!over.hidden) { deal = next.deal; return; } if (same) return; deal = next.deal; draw(); },
  };
}
