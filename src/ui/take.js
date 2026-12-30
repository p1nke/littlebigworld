// Something to take away: a map to print. It is made in the page and goes nowhere by itself.
import { t, lang } from '../i18n/index.js';
import { h, swap, announce } from './dom.js';
import { icon } from './icons.js';

const parts = () => import('../share/index.js');      // only fetched when somebody wants it

export function takeView({ env, getMap, getOsm }) {
  const desk = h('div', { class: 'desk', id: 'desk', tabindex: '-1', hidden: true });
  const play = way('pencil', 'app.take.play', 'app.take.playHint', openPlay);
  const el = h('section', { class: 'take', id: 'take', 'aria-labelledby': 'take-title' }, h('h2', { id: 'take-title' }, t('app.take.title')), play, desk);
  let state = null, turn = 0, address = '', ready = false, asked = false;

  function way(mark, title, hint, onclick) { return h('button', { class: 'take-way', id: 'take-' + title.split('.').pop(), type: 'button', onclick }, icon(mark), h('span', {}, h('strong', {}, t(title)), h('span', {}, t(hint)))); }
  // The button appears once what it needs is known to be there, so it cannot turn out to be dead.
  async function lookForParts() {
    asked = true; ready = await parts().then(() => true, () => false); if (state?.base) show();      // another place may be loading by now
  }
  const show = () => { play.hidden = !ready; };
  function bring(box) { box.scrollIntoView({ block: 'start' }); box.focus({ preventScroll: true }); }
  function close() { turn++; if (address) URL.revokeObjectURL(address); address = ''; desk.hidden = true; swap(desk); }
  function open(under, ...kids) { under.after(desk); desk.hidden = false; swap(desk, h('button', { class: 'round', type: 'button', 'aria-label': t('app.take.close'), onclick: close }, icon('close')), kids); }
  const failed = (e, under) => { console.error(e); open(under, h('p', {}, t('app.take.failed')), h('p', { class: 'fine' }, String(e?.message || e).slice(0, 160))); announce(t('app.take.failed')); };

  // The map to print. Printing from here needs a print window; without one the picture can still be kept and printed from the phone.
  async function openPlay() {
    close(); const mine = turn; open(play, h('p', { class: 'is-busy' }, t('app.take.making'))); bring(desk);
    try {
      const { makePlayMap, printPicture } = await parts(), made = await makePlayMap(state.world, { osm: getOsm(), lang: lang() }); if (!made) throw new Error('nothing to draw');
      const blob = await new Promise((ok) => made.toBlob(ok, 'image/png')); if (mine !== turn) return; if (!blob) throw new Error('no picture'); address = URL.createObjectURL(blob);
      const print = env.print && h('button', { class: 'sign', type: 'button', onclick: () => printPicture(made, made.words.alt) }, t('app.take.print')), save = env.save && h('a', { class: 'plate', href: address, download: 'littlebigworld-to-colour.png' }, t('app.take.save'));
      open(play, h('p', { class: 'desk-do' }, print, save), !save && h('p', { class: 'fine' }, t(env.touch ? 'app.take.hold' : 'app.take.rightClick')), h('img', { class: 'sheet', src: address, alt: made.words.alt }), h('p', {}, h('strong', {}, t('app.take.playPrivate')))); bring(desk);
    } catch (e) { if (mine === turn) failed(e, play); }
  }

  return {
    el,
    update(next) {
      if (state && next.world !== state.world) close();          // a picture of another world would be wrong
      state = { ...next }; el.hidden = !state.world;          // a copy: the page keeps changing the original if (!state.world) return;
      show(); if (!asked) lookForParts();
    },
  };
}
