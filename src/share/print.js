// One A4 page for a parents' evening or a meeting: map, numbers, places, things to check. Drawn from the shared spot, like the picture.
// No walking distances: three of them are enough to work out the front door.
import { t, lang as current } from '../i18n/index.js';
import { findChecks } from '../engine/checks.js';
import { listPlaces } from '../ui/model.js';
import { cardFacts } from './facts.js';
import { makeCard } from './card.js';

const h = (tag, words, cls) => { const e = document.createElement(tag); if (words) e.textContent = words; if (cls) e.className = cls; return e; };

export async function printSheet(world, { lang = current(), osm = null } = {}) {
  const f = cardFacts(world, { showStreets: true }); if (!f) return null;
  const say = (k, v) => t(k, v, lang), page = h('section', '', 'print-sheet'), img = new Image(), text = h('div', '', 'print-text');
  const picture = await makeCard(world, { lang, square: true, showStreets: true }); img.src = picture.toDataURL('image/png'); img.alt = picture.words.alt;
  page.append(h('h1', say('share.print.title')), img, text);
  const list = (title, rows) => { const s = h('section'), ul = h('ul'); for (const r of rows) ul.append(h('li', r)); s.append(h('h2', title), rows.length ? ul : h('p', say('share.print.nothing'))); return s; };
  if (f.world) {
    const names = (status) => [...new Set(listPlaces(f.world.places, status).map((r) => (r.place.name ? `${r.place.name} (${say(`places.one.${r.place.kind}`)})` : say(`places.count.${r.place.kind}`, { n: r.n }))))].slice(0, 12);
    text.append(list(say('share.print.inside'), names('inside')), list(say('share.print.cut'), names('cut-off')));
    const checks = findChecks(f.world, osm), slow = [...new Set(checks.filter((c) => c.kind === 'unsure-speed' && c.name).map((c) => c.name))], rest = [...new Set(checks.filter((c) => c.kind !== 'unsure-speed').map((c) => (c.name ? `${say(`places.check.${c.kind}`)}: ${c.name}` : say(`places.check.${c.kind}`))))].slice(0, 6);
    if (slow.length) rest.push(say('share.print.speed', { names: slow.slice(0, 6).join(', ') }));
    const s = list(say('share.print.checks'), rest); s.children[0].after(h('p', say('share.print.checksLead'))); text.append(s);
  } else text.append(h('p', say('share.print.checksLead')));
  page.append(h('footer', say('share.print.credit')));
  await img.decode().catch(() => {});
  return page;
}

// → true when the print window could be asked for
export async function printPage(world, options = {}) {
  const page = await printSheet(world, options); if (!page) return false;
  if (!document.querySelector('link[data-print-sheet]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./print.css', import.meta.url).href; l.dataset.printSheet = ''; const ready = new Promise((ok) => { l.onload = l.onerror = ok; }); document.head.append(l); await ready; }
  document.querySelector('body > .print-sheet')?.remove(); document.body.append(page); addEventListener('afterprint', () => page.remove(), { once: true });
  try { window.print(); return true; } catch { page.remove(); return false; }
}

// One drawing on one sheet of paper, nothing else. Its style is in styles/app.css.
export async function printPicture(canvas, alt) {
  document.querySelector('body > .print-picture')?.remove();
  const wide = canvas.width > canvas.height, img = new Image(), rule = document.createElement('style'), box = h('div', '', 'print-picture'); img.alt = alt; img.src = canvas.toDataURL('image/png');
  rule.textContent = `@media print { @page { size: A4 ${wide ? 'landscape' : 'portrait'}; margin: 0; } }`; box.append(rule, img); document.body.append(box); await img.decode().catch(() => {});
  addEventListener('afterprint', () => box.remove(), { once: true });
  try { window.print(); return true; } catch { box.remove(); return false; }
}
