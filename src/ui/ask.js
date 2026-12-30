// The question everything starts with: an address, "use my location", and the examples.
import { t } from '../i18n/index.js';
import { h, swap, announce } from './dom.js';
import { icon } from './icons.js';
import { searchAddress, reverse } from '../data/geocode.js';
import { ownCountries } from '../data/own.js';

// onHome({lat, lon, label, detail}) when an address was chosen, onBack() to close the form without choosing.
export function askView({ env, demos, onHome, onBack, near }) {
  const title = h('h1', { id: 'ask-title' }, t('app.ask.title')), lead = h('p', { class: 'lead' }, t('app.ask.lead'));
  const field = h('input', { id: 'ask-text', type: 'search', name: 'address', autocomplete: 'street-address', enterkeyhint: 'search', spellcheck: 'false', 'aria-describedby': 'ask-note' });
  const find = h('button', { class: 'sign sign-square', type: 'button', onclick: () => look(), 'aria-label': t('app.ask.find') }, icon('find'));
  // Not a real form: some windows, like a file preview inside another app, silently swallow forms, and then nothing happens at all.
  field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); look(); } });
  const form = h('div', { role: 'search', class: 'ask-form' },
    h('label', { for: 'ask-text' }, t('app.ask.label')), h('div', { class: 'ask-line' }, field, find));
  const here = h('button', { class: 'quiet', type: 'button', onclick: locate }, icon('here'), t('app.ask.here'));
  const note = h('p', { class: 'ask-note', id: 'ask-note', role: 'status' }), found = h('div', { class: 'ask-found' });
  const back = h('button', { class: 'quiet', type: 'button', onclick: onBack }, t('app.ask.back'));
  const links = demos.map((d) => h('a', { href: '#' + d.id, 'data-key': 'demo-' + d.id }, d.name));
  const examples = h('details', { class: 'examples', open: env.preview }, h('summary', {}, t('app.ask.examples')), h('ul', {}, links.map((a) => h('li', {}, a))));
  const quiet = h('p', { class: 'fine ask-private' }, t('app.ask.private'));
  if (!env.preview) ownCountries().then((c) => { if (c.length) quiet.textContent = t('app.ask.privateOwn', { countries: new Intl.ListFormat(document.documentElement.lang || 'en').format(c) }); }).catch(() => {});
  const el = h('section', { class: 'ask', 'aria-labelledby': 'ask-title' }, title, lead,
    env.preview ? h('p', { class: 'ask-preview' }, t('app.ask.examplesOnly')) : [form, quiet, note, found], h('div', { class: 'ask-more' }, !env.preview && env.locate && here, examples), back);
  // the note comes when somebody starts to type and then stays: if it went away again, the found places would jump from under the finger
  field.addEventListener('focus', () => el.classList.add('is-typing'));
  let turn = 0, stop = null;

  const say = (text, busy = false) => { note.textContent = text; note.classList.toggle('is-busy', busy); };
  function clear() { turn++; stop?.abort(); stop = null; say(''); swap(found); }

  async function look(everywhere = false) {
    const text = field.value.trim(); clear();
    if (text.length < 3) { say(t('app.ask.empty')); field.focus(); return; }
    const mine = turn; stop = new AbortController(); say(t('app.ask.searching'), true);
    try {
      const places = await searchAddress(text, { lang: document.documentElement.lang, near: near(), signal: stop.signal, everywhere });
      if (mine !== turn) return;
      if (!places.length) { say(t('app.ask.none', { text })); field.select(); return; }
      if (places.length === 1 && !places[0].doorless && (!places.own || places[0].sure)) { say(''); choose(places[0]); return; }
      offer(places);
    } catch (e) { if (mine === turn && e.name !== 'AbortError') fail(e); }
  }

  function offer(places) {
    say(places[0].doorless ? t('app.ask.noNumber') : ''); announce(t('app.ask.found', { n: places.length }));
    swap(found, h('p', {}, t('app.ask.which', { n: places.length })), h('ul', {}, places.map((p) => h('li', {}, h('button', { class: 'pick', type: 'button', onclick: () => choose(p) }, h('strong', {}, p.label), p.detail && h('span', {}, p.detail))))),
      places.own && h('button', { class: 'quiet', type: 'button', id: 'ask-world', onclick: () => look(true) }, icon('find'), t('app.ask.world')));
    found.scrollIntoView({ block: 'nearest' });
  }
  function choose(p) { clear(); field.blur(); onHome({ lat: p.lat, lon: p.lon, label: p.label, detail: p.detail || '' }); }
  function fail(e) { const code = e.code === 'offline' ? 'offline' : 'other'; if (env.boxed && e.code !== 'busy') { say(t('app.ask.boxed')); return; } say(code === 'offline' ? t('app.wrong.offline') + '. ' + t('app.wrong.offlineHelp') : t('app.ask.failed')); }

  function locate() {
    clear(); const mine = turn; say(t('app.ask.locating'), true);
    navigator.geolocation.getCurrentPosition(async (p) => {
      if (mine !== turn) return;
      const spot = { lat: p.coords.latitude, lon: p.coords.longitude, label: t('app.home.here'), detail: '' };
      // the name of the street is nice to have, but nobody should wait for it
      const name = await Promise.race([Promise.resolve().then(() => reverse({ ...spot, lang: document.documentElement.lang })).catch(() => null), new Promise((ok) => setTimeout(ok, 2500, null))]);
      if (mine === turn) choose({ ...spot, label: name?.label || spot.label });
    }, (e) => { if (mine === turn) { say(t(e.code === 1 ? 'app.ask.refused' : 'app.ask.lost')); field.focus(); } }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }

  return {
    el, clear, tell: (text) => say(text),
    focus: () => (env.preview ? links[0] : field).focus(),
    update({ mode, asking, spot }) {
      el.classList.toggle('is-asking', mode === 'example' || asking); back.hidden = mode === 'example';
      links.forEach((a, i) => { if (demos[i].id === spot?.demo) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      lead.hidden = mode !== 'example';
    },
  };
}
