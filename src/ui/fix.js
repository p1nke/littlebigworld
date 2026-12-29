// Correcting the map. A list of the roads that matter, a way to reach any other street without the map, and what was corrected so far.
import { t } from '../i18n/index.js';
import { h, swap } from './dom.js';
import { icon } from './icons.js';
import { num, roadName, roadSign } from './words.js';
import { findCorrection } from './corrections.js';

const ROOM = 4;

export function fixView({ onRoad, onUndo }) {
  const el = h('section', { class: 'fix', 'aria-labelledby': 'fix-title' });

  // one line for each fast road that holds them in, the longest stretch first
  function wall(w, net) {
    const way = net.ways.find((x) => x.cls === 'fast' && x.name === w.name);
    return way && h('li', {}, h('button', { type: 'button', class: 'pick pick-road', 'data-key': 'wall-' + way.id, onclick: () => onRoad(way) }, roadSign(w.name),
      h('span', {}, w.speedKnown ? t('app.fix.mapSays', { speed: num(w.speed) }) : t('app.fix.mapSilent'))));
  }
  // every other street with a name, for those who cannot or do not want to tap the map
  function others(net) {
    const names = [...new Set(net.ways.filter((w) => !w.path && w.name && (w.cls === 'slow' || w.cls === 'fast')).map((w) => w.name))].sort((a, b) => a.localeCompare(b));
    const select = h('select', { id: 'fix-street', 'data-key': 'fix-street', onchange: () => { const way = net.ways.find((w) => !w.path && w.name === select.value && (w.cls === 'slow' || w.cls === 'fast')); if (way) onRoad(way); select.value = ''; } },
      h('option', { value: '' }, t('app.fix.choose')), names.map((n) => h('option', { value: n }, n)));
    return names.length > 0 && h('p', { class: 'fix-other' }, h('label', { for: 'fix-street' }, t('app.fix.other')), select);
  }
  const mine = (list, lasts) => list.length > 0 && h('div', { class: 'fix-mine' }, h('h3', {}, t('app.fix.yours')),
    h('ul', {}, list.map((c, i) => h('li', {}, h('span', {}, t(`app.fix.said.${c.says}`, { road: roadName(c.name) })), h('button', { class: 'quiet', type: 'button', 'data-key': 'undo-' + i, 'aria-label': `${t('app.fix.undo')}: ${t(`app.fix.said.${c.says}`, { road: roadName(c.name) })}`, onclick: () => onUndo(c) }, icon('back'), t('app.fix.undo'))))),
    h('p', { class: 'fine' }, t(lasts ? 'app.fix.kept' : 'app.fix.notKept')));

  let drawnFor = null;
  return {
    el,
    update({ base, corrections, remembers }) {
      el.hidden = !base; if (!base) return;
      if (drawnFor && drawnFor[0] === base && drawnFor[1] === corrections) return;       // a long list of streets: only when something changed
      drawnFor = [base, corrections];
      const walls = base.walls.slice(0, ROOM);
      swap(el, h('h2', { id: 'fix-title' }, t('app.fix.title')), h('p', {}, t(walls.length ? 'app.fix.lead' : 'app.fix.leadNoWalls')),
        walls.length > 0 && h('ul', { class: 'picks' }, walls.map((w) => wall(w, base.net))), others(base.net), mine(corrections, remembers));
    },
  };
}

// What the panel says about a road that was tapped, with the two answers drawn as they will look on the map.
export function roadPanel(way, corrections, { onSay, onUndo, onCrossing }) {
  if (way.path) return [h('p', {}, t('app.fix.path'))];
  if (way.cls === 'motorway' || way.cls === 'rail') return [h('p', {}, t(`app.fix.${way.cls}`))];
  const said = findCorrection(corrections, 'way', way.id), is = said ? said.says : way.cls;
  const ask = way.speedKnown && way.speed ? t('app.fix.askSpeed', { speed: num(way.speed) }) : t((said ? said.was : way.cls) === 'fast' ? 'app.fix.askFast' : 'app.fix.askSlow');
  return [h('p', {}, ask), h('div', { class: 'answers', role: 'group' }, ['slow', 'fast'].map((v) => answer(v, is === v, h('span', { class: `answer-street answer-${v}` }), t(`app.fix.${v}`), t(`app.fix.${v}Hint`), onSay))),
    said && undoLine(said, onUndo), onCrossing && is === 'fast' && h('p', {}, h('button', { class: 'quiet', type: 'button', onclick: onCrossing }, t('app.cross.exists')))];
}

export function crossingPanel(spot, corrections, { onSay, onUndo }) {
  const said = findCorrection(corrections, 'crossing', spot.id), was = said ? said.was : spot.control, is = said ? said.says : spot.control;
  return [h('p', {}, t(`app.fix.ask.${was}`)), h('div', { class: 'answers answers-three', role: 'group' }, ['signals', 'marked', 'none'].map((v) => answer(v, is === v, h('span', { class: `answer-street answer-${v}` }), t(`app.fix.is.${v}`), '', onSay))),
    said && undoLine(said, onUndo)];
}

const answer = (v, on, drawing, word, hint, onSay) => h('button', { class: on ? 'answer-pick is-on' : 'answer-pick', type: 'button', 'data-key': 'say-' + v, 'aria-pressed': String(on), onclick: () => onSay(v) }, drawing, h('strong', {}, word), hint && h('span', {}, hint));
const undoLine = (said, onUndo) => h('p', { class: 'said' }, t(`app.fix.said.${said.says}`, { road: roadName(said.name) }), ' ', h('button', { class: 'quiet', type: 'button', 'data-key': 'panel-undo', onclick: () => onUndo(said) }, icon('back'), t('app.fix.undo')));
