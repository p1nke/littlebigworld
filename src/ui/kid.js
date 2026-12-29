// The child view: the whole screen is their map, with a few big pictures to tap. A little figure walks there from home.
// Hardly any words, and those that matter can be read aloud by the device.
import { t, lang } from '../i18n/index.js';
import { h, swap, announce, calm } from './dom.js';
import { icon, placeMark } from './icons.js';
import { num } from './words.js';
import { listPlaces } from './model.js';
import { kidWalk, lengths, spotAt } from './kidwalk.js';

const WAIT = 1600, ROOM = 10, TWINS = 2;      // no more than two of one kind: three trees in a row tell nobody anything

// The nearest of every kind first, so there is something of everything; then a few behind the fence, because children ask about those too.
export function kidPlaces(places, room = ROOM) {
  const few = (rows) => { const n = {}; return rows.filter((r) => (n[r.place.kind] = (n[r.place.kind] || 0) + 1) <= TWINS); }, inside = few(listPlaces(places, 'inside').filter((r) => r.place.kind !== 'toilets')), out = listPlaces(places, 'cut-off').filter((r) => /kindergarten|primary|playground|library|ice_cream/.test(r.place.kind)), one = (rows) => rows.filter((r, i) => rows.findIndex((q) => q.place.kind === r.place.kind) === i);
  const cut = one(out).slice(0, Math.max(2, room - inside.length)).slice(0, 4), first = one(inside), rest = inside.filter((r) => !first.includes(r));
  return [...[...first, ...rest].slice(0, room - cut.length).sort((a, b) => inside.indexOf(a) - inside.indexOf(b)), ...cut].map((r) => r.place);
}

export function kidView({ getMap, onOpen, onClose }) {
  const says = h('p', { class: 'kid-says', 'aria-live': 'polite' }), lamp = h('span', { class: 'kid-lamp', hidden: true, 'aria-hidden': 'true' }, h('i'), h('i')), row = h('div', { class: 'kid-row', role: 'group', 'aria-label': t('app.kid.where') });
  const canSpeak = 'speechSynthesis' in globalThis && 'SpeechSynthesisUtterance' in globalThis; let aloud = false;
  const voice = canSpeak && h('button', { class: 'kid-round', id: 'kid-voice', type: 'button', 'aria-pressed': 'false', 'aria-label': t('app.kid.voice'), onclick: () => { aloud = !aloud; voice.setAttribute('aria-pressed', String(aloud)); aloud ? speak(says.textContent) : speechSynthesis.cancel(); } }, icon('voice'));
  const leave = h('button', { class: 'kid-leave', id: 'kid-leave', type: 'button', onclick: () => close() }, icon('close'), t('app.kid.leave'));
  const el = h('div', { class: 'kid', hidden: true }, h('div', { class: 'kid-top' }, leave, voice), h('div', { class: 'kid-low' }, h('div', { class: 'kid-talk' }, lamp, says), row));
  let world = null, run = 0, pushed = false;

  function speak(text) { if (!aloud || !text) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = lang(); u.rate = 0.9; speechSynthesis.speak(u); } catch { /* no voice on this device */ } }
  function say(text, light = '') { says.textContent = text; lamp.hidden = !light; lamp.className = `kid-lamp is-${light}`; speak(text); }
  const nameOf = (p) => p.name || t(`places.one.${p.kind}`);

  function open(next) {
    world = next; el.hidden = false; document.body.classList.add('is-kid'); onOpen();
    const list = kidPlaces(world.places);
    swap(row, list.map((p) => h('button', { type: 'button', class: 'kid-place', 'data-id': p.id, 'aria-label': p.status === 'inside' ? nameOf(p) : t('app.kid.behind', { place: nameOf(p) }), onclick: () => go(p) }, placeMark(p.kind, p.status === 'inside'))));
    say(t(list.length ? 'app.kid.hello' : 'app.kid.nothing')); stand(world.home.x, world.home.y); leave.focus({ preventScroll: true });
    try { history.pushState({ kid: true }, ''); pushed = true; } catch { pushed = false; }
  }
  function close(back = true) {
    if (el.hidden) return; run++; if (canSpeak) speechSynthesis.cancel(); el.hidden = true; document.body.classList.remove('is-kid'); getMap().setWalker(null); getMap().setSelection(null);
    if (back && pushed) history.back(); pushed = false; onClose();
  }
  addEventListener('popstate', () => close(false)); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  const stand = (x, y, more) => getMap().setWalker({ x, y, still: true, ...more });

  async function go(p) {
    if (p.status === 'far') return; const mine = ++run, map = getMap(), walk = kidWalk(world, p, map.beside);
    for (const b of row.children) b.setAttribute('aria-pressed', String(b.dataset.id === p.id));
    if (!walk) { map.setSelection({ place: p }); say(t('app.kid.lost')); return; }
    stand(world.home.x, world.home.y); map.setSelection({ place: p, route: { line: walk.line, crosses: [] } }); say(nameOf(p));
    const at = lengths(walk.line), end = at.at(-1), quick = calm(); if (!quick) await pause(650); if (mine !== run) return;
    let d = 0; const speed = end / Math.max(2.4, Math.min(7, end / 90));      // metres a second on the screen: every walk takes a few seconds
    const upTo = (goal) => new Promise((done) => { let last = performance.now(); const tick = (now) => { if (mine !== run) return done(false); d = Math.min(goal, d + (speed * Math.min(60, now - last)) / 1000); last = now; const s = spotAt(walk.line, at, d); map.setWalker({ ...s, beat: now / 170, still: false }); if (d >= goal) return done(true); requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    if (!quick) for (const s of walk.stops) {
      if (!(await upTo(s.at))) return; map.setWalker({ ...spotAt(walk.line, at, d), still: true });
      say(t(`app.kid.wait.${s.control}`), s.control === 'signals' ? 'red' : 'look'); await pause(WAIT); if (mine !== run) return;
      if (s.control === 'signals') { say(t('app.kid.green'), 'green'); await pause(800); if (mine !== run) return; }
    }
    if (!quick && !(await upTo(end))) return;
    map.setWalker({ ...spotAt(walk.line, at, end), still: true });
    say(walk.blocked ? t('app.kid.blocked') : t('app.kid.there', { place: nameOf(p), n: num(walk.steps) }), walk.blocked ? 'red' : '');
    if (!walk.blocked) { const b = [...row.children].find((q) => q.dataset.id === p.id); b?.classList.remove('is-there'); void b?.offsetWidth; b?.classList.add('is-there'); }
  }
  return { el, open, close, go, road: () => { run++; say(t('app.kid.road'), 'red'); }, get isOpen() { return !el.hidden; } };
}
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

// The way in, right under the answer.
export function kidEntry(onOpen) {
  const el = h('section', { class: 'kid-entry' }, h('button', { class: 'plate', id: 'kid-open', type: 'button', onclick: onOpen }, icon('child'), t('app.kid.open')));
  return { el, update({ world }) { el.hidden = !world; } };
}
