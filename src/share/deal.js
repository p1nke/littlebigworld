// The deal as one A4 sheet for the fridge: the marked map, who may go where, the promises, and room for two names.
import { t, lang as current } from '../i18n/index.js';
import { LEVELS, PROMISES, dealLists, markLines } from '../ui/dealmodel.js';
import { listText, promiseText } from '../ui/deal.js';
import { MARKS } from '../map/marks.js';
import { wrapped } from './playmap.js';

const W = 1654, H = 2338, EDGE = 84, FONT = 'Andika, system-ui, sans-serif';

export async function makeDealSheet(world, deal, { map, lang = current() } = {}) {
  await Promise.all([document.fonts?.load('700 20px Andika'), document.fonts?.load('400 20px Andika')]).catch(() => {});
  const el = document.createElement('canvas'); el.width = W; el.height = H; const g = el.getContext('2d', { alpha: false }), say = (k, v) => t('share.deal.' + k, v, lang), lists = dealLists(world, deal.marks), wide = W - 2 * EDGE;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.fillStyle = '#1c222b'; g.textBaseline = 'alphabetic'; g.font = `700 92px ${FONT}`; g.fillText(say('title'), EDGE, 150);
  g.font = `400 30px ${FONT}`; g.textAlign = 'right'; g.fillText(say('date'), W - EDGE - 330, 146); dotted(g, W - EDGE - 312, 150, W - EDGE); g.textAlign = 'left';

  const cross = world.options.cross, mine = PROMISES.filter((p) => !deal.off.includes(p)).map((p) => promiseText(p, cross)); if (deal.by) mine.push(say('by', { time: deal.by })); if (deal.own.trim()) mine.push(deal.own.trim());
  const top = 196, rowsOf = (l) => { g.font = `400 27px ${FONT}`; return wrapped(g, listText(lists[l], 9) || '–', (wide - 80) / 3, 6).length; }, tall = 1340 - 36 * Math.max(0, Math.max(...LEVELS.map(rowsOf)) - 1) - (mine.length > 6 ? 76 : 0), art = map.toCanvas({ width: wide, height: tall, labels: true, home: true, theme: 'light', marks: markLines(world, deal.marks), credit: true }); g.save(); g.beginPath(); g.roundRect(EDGE, top, wide, tall, 36); g.clip(); g.drawImage(art, EDGE, top); g.restore(); g.strokeStyle = '#1c222b'; g.lineWidth = 5; g.beginPath(); g.roundRect(EDGE, top, wide, tall, 36); g.stroke();

  let y = top + tall + 62; const col = (wide - 2 * 40) / 3; let low = y;
  LEVELS.forEach((l, i) => {
    const x = EDGE + i * (col + 40), m = MARKS[l]; g.strokeStyle = m.colour; g.lineWidth = 15; g.lineCap = m.cap; g.setLineDash(m.dash.map((d) => d * 2.4)); g.beginPath(); g.moveTo(x + 8, y - 12); g.lineTo(x + 92, y - 12); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#1c222b'; g.font = `700 34px ${FONT}`; g.fillText(t(`app.deal.${l}`, {}, lang), x + 112, y); g.font = `400 27px ${FONT}`; const words = listText(lists[l], 9) || '–'; wrapped(g, words, col, 6).forEach((line, k) => { g.fillText(line, x, y + 46 + k * 36); low = Math.max(low, y + 46 + k * 36); });
  });
  y = low + 72; g.font = `700 34px ${FONT}`; g.fillText(say('promise'), EDGE, y); y += 22; g.font = `400 29px ${FONT}`;
  const half = (wide - 50) / 2; let rows = [y, y]; mine.forEach((p) => { const c = rows[0] <= rows[1] ? 0 : 1, x = EDGE + c * (half + 50), l = wrapped(g, p, half - 56, 2); g.strokeStyle = '#1c222b'; g.lineWidth = 4; g.strokeRect(x + 2, rows[c] + 12, 34, 34); l.forEach((v, k) => g.fillText(v, x + 54, rows[c] + 40 + k * 36)); rows[c] += 24 + l.length * 38; });

  const foot = H - 170; ['child', 'grown'].forEach((k, i) => { const x = EDGE + i * (half + 50); dotted(g, x, foot, x + half); g.font = `400 26px ${FONT}`; g.fillText(say(k), x, foot + 36); });
  g.font = `400 26px ${FONT}`; g.fillText(say('again'), EDGE, H - 62); g.fillStyle = '#1c222b'; dotted(g, EDGE + g.measureText(say('again')).width + 16, H - 60, EDGE + half);
  g.textAlign = 'right'; g.fillStyle = '#555555'; g.fillText(t('app.name', {}, lang), W - EDGE, H - 62); el.words = { alt: say('alt') }; return el;
}
function dotted(g, x, y, to) { g.strokeStyle = '#1c222b'; g.lineWidth = 3; g.lineCap = 'round'; g.setLineDash([2, 9]); g.beginPath(); g.moveTo(x, y); g.lineTo(to, y); g.stroke(); g.setLineDash([]); }
