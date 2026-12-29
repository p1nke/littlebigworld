// The big number, drawn like the roads on a play rug: every digit is a path with a dashed line to walk along.
import { h, s } from './dom.js';

// Middle lines of the digits in a box 100 high: [path, width, dashes if they differ from the path].
// Dashes stop short where a stroke runs over itself, or they would pile up there.
const DIGITS = [
  ['M33 0C13 0 4 22 4 50s9 50 29 50 29-22 29-50S53 0 33 0z', 66],
  ['M4 24 32 0v100', 36],
  ['M5 25C6 9 17 0 31 0c16 0 27 10 27 26 0 24-26 42-54 74h57', 64],
  ['M6 13C12 4 20 0 30 0c15 0 26 9 26 23 0 15-11 23-27 23 18 0 31 9 31 26 0 18-13 28-31 28C17 100 8 95 3 86', 62, 'M6 13C12 4 20 0 30 0c15 0 26 9 26 23 0 15-11 23-27 23M52 53c5 5 8 11 8 19 0 18-13 28-31 28C17 100 8 95 3 86'],
  ['M42 0 4 66h60M47 38v62', 66],
  ['M54 0H15L9 44c6-5 13-8 22-8 18 0 29 13 29 31 0 20-13 33-31 33C17 100 8 95 3 87', 62],
  ['M52 3C26 12 4 36 4 68c0 20 11 32 29 32 17 0 28-13 28-30S50 41 34 41C18 41 6 52 4 68', 64, 'M52 3C26 12 4 36 4 68c0 20 11 32 29 32 17 0 28-13 28-30S50 41 34 41c-6 0-11 2-15 5'],
  ['M4 0h55C41 30 29 62 25 100', 62],
  ['M32 0C17 0 8 9 8 22c0 14 10 20 24 25 16 6 29 13 29 28 0 16-12 25-29 25S3 91 3 75c0-15 13-22 29-28 14-5 24-11 24-25C56 9 47 0 32 0z', 64],
  ['M12 97c26-9 48-33 48-65C60 12 49 0 31 0 14 0 3 13 3 30s11 29 27 29c16 0 28-11 30-27', 64, 'M12 97c26-9 48-33 48-65C60 12 49 0 31 0 14 0 3 13 3 30s11 29 27 29c6 0 11-2 15-5'],
];
const THICK = 25, GAP = 8;

export function roadNumber() {
  const drawing = s('svg', { class: 'num-road', 'aria-hidden': 'true' }), words = h('span', { class: 'unseen' });
  const el = h('span', { class: 'num' }, drawing, words);
  let shown = null;
  return {
    el,
    set(n) {
      if (n === shown) return;
      shown = n; words.textContent = n;
      let x = THICK / 2; const under = [], over = [];
      for (const digit of String(Math.max(0, n))) {
        const [d, wide, dashes = d] = DIGITS[digit], transform = `translate(${x} ${THICK / 2})`;
        under.push(s('path', { d, transform })); over.push(s('path', { d: dashes, transform })); x += wide + THICK + GAP;
      }
      const wide = x - GAP - THICK / 2;
      drawing.setAttribute('viewBox', `0 0 ${wide} ${100 + THICK}`);
      drawing.style.aspectRatio = `${wide} / ${100 + THICK}`;
      drawing.replaceChildren(s('g', { class: 'num-path', 'stroke-width': THICK }, under), s('g', { class: 'num-steps' }, over));
    },
    walk(on) { drawing.classList.toggle('walking', on); },
  };
}
