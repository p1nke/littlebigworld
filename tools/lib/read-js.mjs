// Tells code, comments and strings apart, so that a check does not trip over a web address in a comment.
//
// readJs(source) → { code, strings }
//   code      the source with every comment blanked out; same length and same lines as before
//   strings   [{ text, at, end, line, values }] in the order they appear. In `a ${b} c` the text is 'a ${} c' and values is ['b'].
//
// Not a full parser. The one real guess is whether a slash starts a regular expression or divides; see `regexNext`.
const BEFORE_REGEX = new Set(['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do', 'yield', 'await', 'instanceof', 'default']);
const regexNext = (last) => last === '' || BEFORE_REGEX.has(last) || (/^[(,=:[!&|?{};+\-*%^~<>]$/.test(last));   // '++' and '--' are kept as two characters, so x++ / 2 stays a division
const ESCAPES = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0', '\n': '' };

export function readJs(src) {
  const out = src.split(''), strings = [];
  let i = 0, last = '';
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' '; };

  // reads the character after a backslash and moves on
  const escaped = () => {
    const m = /\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2}))/iy; m.lastIndex = i;
    const hex = m.exec(src);
    if (hex) { i = m.lastIndex; return String.fromCodePoint(parseInt(hex[1] || hex[2] || hex[3], 16)); }
    const c = src[i + 1]; i += 2; return ESCAPES[c] ?? c ?? '';
  };
  const quoted = (q) => {
    const at = i++; let text = '';
    while (i < src.length && src[i] !== q && src[i] !== '\n') { if (src[i] === '\\') text += escaped(); else text += src[i++]; }
    strings.push({ text, at, end: ++i, values: [] });
  };
  const template = () => {
    const entry = { text: '', at: i++, end: 0, values: [] }; strings.push(entry);
    while (i < src.length && src[i] !== '`') {
      if (src[i] === '\\') entry.text += escaped();
      else if (src[i] === '$' && src[i + 1] === '{') { const a = (i += 2); last = '{'; code(true); entry.values.push(src.slice(a, i++)); entry.text += '${}'; }
      else entry.text += src[i++];
    }
    entry.end = ++i;
  };
  const regex = () => {
    const start = i++; let inClass = false;
    while (i < src.length && (inClass || src[i] !== '/')) {
      if (src[i] === '\n') { i = start + 1; last = '/'; return; }        // it was a division after all
      if (src[i] === '[') inClass = true; else if (src[i] === ']') inClass = false;
      i += src[i] === '\\' ? 2 : 1;
    }
    i++; while (/[a-z]/i.test(src[i] || '')) i++;
    last = 'x';
  };
  function code(insideTemplate) {
    let depth = 0;
    while (i < src.length) {
      const c = src[i], two = src.slice(i, i + 2);
      if (two === '//') { const a = i; while (i < src.length && src[i] !== '\n') i++; blank(a, i); }
      else if (two === '/*') { const a = i, e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; blank(a, i); }
      else if (c === '"' || c === "'") { quoted(c); last = 'x'; }
      else if (c === '`') { template(); last = 'x'; }
      else if (c === '/' && regexNext(last)) regex();
      else if (/\s/.test(c)) i++;
      else if (/[\w$]/.test(c)) { const m = /[\w$]+/y; m.lastIndex = i; last = m.exec(src)[0]; i = m.lastIndex; }
      else {
        if (c === '{') depth++; else if (c === '}' && depth-- === 0 && insideTemplate) return;
        last = two === '++' || two === '--' ? two : c; i += last.length;
      }
    }
  }
  code(false);
  const line = lineFinder(src);
  for (const s of strings) s.line = line(s.at);
  return { code: out.join(''), strings: strings.sort((a, b) => a.at - b.at) };
}

// → a function that turns a position in the text into a line number, starting at 1
export function lineFinder(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return (at) => { let lo = 0, hi = starts.length; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (starts[mid] <= at) lo = mid; else hi = mid; } return lo + 1; };
}
