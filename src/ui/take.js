// Ways out: a picture to send, a letter to the council, and the parent alarm. All of it stays in the page until the parent sends it.
import { t, lang } from '../i18n/index.js';
import { h, swap, announce } from './dom.js';
import { icon } from './icons.js';
import { num } from './words.js';
import { answerOf, worthTrying } from './model.js';

const canAsk = (c) => worthTrying(c) && (!c.control || c.control === 'none');      // no letter for lights that are already there
const parts = () => import('../share/index.js');      // only fetched when somebody wants it

export function takeView({ env, getMap }) {
  const desk = h('div', { class: 'desk', id: 'desk', tabindex: '-1', hidden: true });
  const picture = way('picture', 'app.take.picture', 'app.take.pictureHint', openPicture), letter = way('letter', 'app.take.letter', 'app.take.letterHint', () => openLetter());
  const none = h('p', { class: 'fine' }, t('app.take.letterNone'));
  const words = h('span', {}, h('strong', {}, t('app.take.alarm')), ' ', h('em', { class: 'tag-try' }, t('app.take.alarmTag')), h('span', { class: 'alarm-hint' }, t(env.links ? 'app.take.alarmSoon' : 'app.take.alarmPreview')));
  const alarm = h('div', { class: 'take-way is-off' }, icon('bell'), words);
  const el = h('section', { class: 'take', id: 'take', 'aria-labelledby': 'take-title' }, h('h2', { id: 'take-title' }, t('app.take.title')), picture, letter, none, desk, alarm);
  let state = null, turn = 0, address = '', ready = false, asked = false;

  function way(mark, title, hint, onclick) { return h('button', { class: 'take-way', type: 'button', onclick }, icon(mark), h('span', {}, h('strong', {}, t(title)), h('span', {}, t(hint)))); }
  // Buttons appear once what they need is known to be there, so none of them can turn out to be dead.
  async function lookForParts() {
    asked = true; ready = await parts().then(() => true, () => false); if (state) show();
    if (!env.links || !(await fetch('guard.html', { method: 'HEAD' }).then((r) => r.ok, () => false))) return;
    words.querySelector('.alarm-hint').textContent = t('app.take.alarmHint'); alarm.replaceWith(h('a', { class: 'take-way', href: 'guard.html' }, icon('bell'), words));
  }
  function show() {
    const can = state.base.crossings.some(canAsk);
    picture.hidden = !ready; letter.hidden = !ready || !can; none.hidden = !ready || can || state.looking;
  }
  function close() { turn++; if (address) URL.revokeObjectURL(address); address = ''; desk.hidden = true; swap(desk); }
  function open(...kids) { desk.hidden = false; swap(desk, h('button', { class: 'round', type: 'button', 'aria-label': t('app.take.close'), onclick: close }, icon('close')), kids); }
  const failed = (e) => { console.error(e); open(h('p', {}, t('app.take.failed'))); announce(t('app.take.failed')); };

  async function openPicture() {
    close(); const mine = turn; open(h('p', { class: 'is-busy' }, t('app.take.making'))); desk.focus();
    try {
      const { makeCard } = await parts(), made = await makeCard(state.world, { map: getMap(), lang: lang(), showStreets: false, showHome: false });
      const blob = made instanceof Blob ? made : await new Promise((ok) => made.toBlob(ok, 'image/png'));
      if (mine !== turn) return;
      address = URL.createObjectURL(blob);
      const file = new File([blob], 'my-little-world.png', { type: blob.type || 'image/png' });
      const send = env.sendsFiles() && h('button', { class: 'sign', type: 'button', onclick: () => navigator.share({ files: [file] }).catch(() => {}) }, t('app.take.send'));
      const save = env.save && h('a', { class: send ? 'plate' : 'sign', href: address, download: file.name }, t('app.take.save'));
      open(h('img', { src: address, alt: made.words?.alt || t('app.take.pictureAlt', { n: num(answerOf(state.world).now) }) }), made.words?.private && h('p', { class: 'fine' }, made.words.private), h('p', { class: 'fine' }, t('app.take.screenshot')), h('p', { class: 'desk-do' }, send, save), !save && h('p', { class: 'fine' }, t(env.touch ? 'app.take.hold' : 'app.take.rightClick')));
    } catch (e) { if (mine === turn) failed(e); }
  }

  async function openLetter(crossing = state.tried || state.base.crossings.find(canAsk)) {
    close(); if (!crossing || !ready) return; const mine = turn;
    try {
      const { makeLetter } = await parts(); if (mine !== turn) return;
      const name = h('input', { id: 'letter-name', type: 'text', autocomplete: 'name' }), town = h('input', { id: 'letter-town', type: 'text', autocomplete: 'address-level2' });
      const subject = h('input', { id: 'letter-subject', type: 'text' }), body = h('textarea', { id: 'letter-body', rows: '14' }), done = h('p', { class: 'fine', role: 'status' });
      const mail = h('a', { class: 'plate', href: 'mailto:' }, t('app.take.mail')); let touched = false;
      const fill = () => { if (touched) return; const l = makeLetter(state.base, crossing, { lang: lang(), senderName: name.value.trim() || undefined, city: town.value.trim() || undefined }); subject.value = l.subject; body.value = l.body; link(); };
      const link = () => mail.setAttribute('href', `mailto:?subject=${encodeURIComponent(subject.value)}&body=${encodeURIComponent(body.value)}`);
      for (const f of [name, town]) f.addEventListener('input', fill);
      for (const f of [subject, body]) f.addEventListener('input', () => { touched = true; link(); });      // their own words are never overwritten
      const copy = async () => {
        try { await navigator.clipboard.writeText(subject.value + '\n\n' + body.value); done.textContent = t('app.take.copied'); }
        catch { body.focus(); body.select(); done.textContent = t('app.take.copyFailed'); }
      };
      const line = (key, input) => h('p', { class: 'line' }, h('label', { for: input.id }, t(key)), input);
      fill(); open(line('app.take.yourName', name), line('app.take.town', town), line('app.take.subject', subject), line('app.take.body', body),
        h('p', { class: 'desk-do' }, h('button', { class: 'sign', type: 'button', onclick: copy }, t('app.take.copy')), env.mail && mail), done);
      desk.scrollIntoView({ block: 'start' }); desk.focus({ preventScroll: true });
    } catch (e) { if (mine === turn) failed(e); }
  }

  return {
    el, openLetter, get canWrite() { return ready; },
    update(next) {
      if (state && next.world !== state.world) close();          // a picture or letter about another world would be wrong
      state = next; el.hidden = !state.world; if (!state.world) return;
      show(); if (!asked) lookForParts();
    },
  };
}
