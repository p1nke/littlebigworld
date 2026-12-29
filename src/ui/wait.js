// What stands on the map while there is no world to show: waiting, or something that went wrong and what to do about it.
import { t } from '../i18n/index.js';
import { h, swap, announce } from './dom.js';
import { icon } from './icons.js';

const LONG = 5000, LONGER = 20000;

export function waitView({ onStop, onExample }) {
  const el = h('div', { class: 'wait', hidden: true }); let timers = [], words = null;
  const quiet = () => { timers.forEach(clearTimeout); timers = []; };
  const say = (text) => { if (words) { words.textContent = text; announce(text); } };

  return {
    el,
    // The words change while the time passes, so a long wait never looks like a broken page.
    waiting(example) {
      quiet(); el.hidden = false; el.className = 'wait is-waiting'; words = h('p', {});
      swap(el, icon('house', { class: 'icon wait-house' }), h('div', { class: 'wait-road', 'aria-hidden': 'true' }), words, !example && h('button', { class: 'plate plate-small', type: 'button', onclick: onStop }, t('app.wait.stop')));
      say(t(example ? 'app.wait.example' : 'app.wait.map'));
      if (!example) timers = [setTimeout(() => say(t('app.wait.long')), LONG), setTimeout(() => say(t('app.wait.longer')), LONGER)];
    },
    drawing() { quiet(); say(t('app.wait.draw')); },
    wrong(code, again) {
      quiet(); el.hidden = false; el.className = 'wait is-wrong'; words = null;
      const title = t(`app.wrong.${code}`), help = t(`app.wrong.${code}Help`);
      swap(el, h('h2', {}, title), h('p', {}, help), h('p', { class: 'wait-do' }, again && h('button', { class: 'sign', type: 'button', onclick: again }, t('app.wrong.again')), h('button', { class: again ? 'plate' : 'sign', type: 'button', onclick: onExample }, t('app.wrong.example'))));
      announce(title + '. ' + help);
    },
    done() { quiet(); words = null; el.hidden = true; swap(el); },
  };
}
export const WRONG = ['offline', 'busy', 'timeout', 'blocked', 'empty', 'too-big', 'nowhere'];
