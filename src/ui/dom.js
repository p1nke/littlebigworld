// The few helpers the page is built with. Words always go in as text, never as HTML.
const SVG = 'http://www.w3.org/2000/svg';

export const h = (tag, props, ...kids) => fill(document.createElement(tag), props, kids);
export const s = (tag, props, ...kids) => fill(document.createElementNS(SVG, tag), props, kids);

function fill(el, props, kids) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...tidy(kids));
  return el;
}
const tidy = (kids) => kids.flat(Infinity).filter((k) => k || k === 0);

// Replaces what is inside, but keeps the keyboard where it was. Things that can have focus carry a data-key for this.
export function swap(parent, ...kids) {
  const key = parent.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  parent.replaceChildren(...tidy(kids));
  if (key) parent.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  return parent;
}

// 'A crossing on <road/> adds <b>5 pitches</b>.' → text and elements. Only tags with a maker in `slots` become
// elements, so a translation can put them in any order and a street name can never turn into HTML.
export function rich(text, slots = {}) {
  const make = { b: (inner) => h('strong', {}, inner), ...slots }, out = []; let at = 0;
  for (const m of text.matchAll(/<(\w+)(?:\s*\/>|>([^<]*)<\/\1>)/g)) {
    if (!Object.hasOwn(make, m[1])) continue;
    out.push(text.slice(at, m.index), make[m[1]](m[2] || '')); at = m.index + m[0].length;
  }
  return tidy([...out, text.slice(at)]);
}

// Says something to people who listen to the page instead of looking at it. Waits for them to finish the last sentence.
let ear, later;
export function announce(text) {
  if (!ear) document.body.append((ear = h('div', { class: 'unseen', role: 'status', 'aria-live': 'polite' })));
  clearTimeout(later); ear.textContent = '';
  later = setTimeout(() => { ear.textContent = text; }, 250);
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
