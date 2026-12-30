#!/usr/bin/env node
// npm run check: finds mistakes that the tests do not see. Needs nothing but Node.
//
//   node tools/check.mjs [folder]      ends with 0 when all is well, with 1 when there is a problem
//
// It looks for: files that do not parse or point to something that is not there, outside hosts nobody agreed to, texts
// that are used but not written, words that promise safety, sample maps without date or source, and places where the
// home could end up in a link.
//
// A line that is right although it looks wrong: end it with a comment  check-ok: and the reason. Readers see the reason too.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readJs, lineFinder } from './lib/read-js.mjs';

// Hosts the app may name, and in which part ('' = anywhere, for links a visitor taps).
// Adding one is a decision about people's privacy: write it into README.md under "Privacy" as well.
export const HOSTS = {
  'overpass.private.coffee': 'src/data/', 'ovp.dresel.systems': 'src/data/',      // maps
  'photon.komoot.io': 'src/data/', 'nominatim.openstreetmap.org': 'src/data/',   // address search
  'github.com': 'src/ui/foot.js',                                                // the link to our own source
  'raw.githubusercontent.com': 'vercel.json',                                    // our own list of roadworks, passed on under our own address
  'www.openstreetmap.org': '', 'openstreetmap.org': '',
  'www.w3.org': '',          // the name of the SVG format; nothing is ever fetched from there
};

// Words that promise safety. A map cannot keep that promise, so no text may make it. One line per language.
// "A safe crossing" is allowed: that is what people ask their town for, not something the app claims to have found.
const PROMISES = [
  /\bsafe(?:ly|r|st)?(?!-area-inset)[ -](?:to )?(?:route|way|path|area|zone|place|street|road|walk|world|neighbou?rhood|spot|space|distance|trip|journey|play|roam|go|explore|cross(?!ing))\w*/i,
  /\b(?:walk|play|roam|go|get|travel|explore|arrive|cross|reach|wander|run|cycle)(?:s|es|ing)?\b[^.!?,;:]{0,30}\bsafely\b/i,
  /\b(?:is|are|be|it['’]s|that['’]s|they['’]re|stays?|keeps?|kept|feels?|completely|totally|perfectly|always|100 ?%)\s(?:[\w'’]+\s){0,2}safe\b(?! crossing)/i,
  /\bguarante\w+|\b(?:risk|danger|hazard|worry)[- ]free\b|\b(?:no|without|zero)\s(?:any\s)?(?:risk|danger|hazard)s?\b|\bharmless\b|\bnothing (?:can|will|could) (?:happen|go wrong)\b|\bpeace of mind\b/i,
  /\bsicher(?:e[rnsm]?)?\s(?:weg|schulweg|route|gebiet|bereich|ort|platz|straße|strasse|gegend|zone|umgebung|welt)\w*|\b(?:ist|sind|bleib(?:t|en))\s(?:[\wäöüß]+\s){0,2}sicher\b|\bgarant\w+|\bgefahrlos\w*|\brisikofrei\w*|\bungefährlich\w*/i,
  /\bveilige?\s(?:route|weg|gebied|plek|straat|buurt|zone|omgeving|wereld)\w*|\b(?:is|zijn|blijft|blijven)\s(?:\w+\s){0,2}veilig\b|\bgarande\w+|\bgegarandeerd\b|\bzonder (?:gevaar|risico)\b/i,
  /(?:itinéraire|trajet|chemin|zone|endroit|lieu|rue|quartier|monde)s?\s(?:sûre?s?|sécurisée?s?)(?!\p{L})|\ben toute sécurité\b|\bsans (?:danger|risque)\b/iu,
  /\b(?:ruta|camino|zona|lugar|calle|barrio|mundo|trayecto)s?\ssegur[oa]s?\b|\bsin (?:peligro|riesgo)s?\b|\bgarantiz\w+/i,
  /\b(?:percorso|strada|zona|luogo|quartiere|mondo)\s(?:sicur[oa])\b|\bsenza (?:pericolo|rischi)\w*/i,
  /\b(?:caminho|rota|zona|lugar|rua|bairro|mundo)s?\ssegur[oa]s?\b|\bsem (?:perigo|risco)s?\b/i,
  /\bturvalli\w+|\bvaarat(?:on|tom)\w*/i,
  /(?<!\p{L})(?:säker|säkra|säkert|trygg|trygt|tryggt|sikker|sikkert|sikre)\s(?:väg|vej|vei|rutt?e?|plats|plass|sted|område|gata|gade|gate|zon|zone)\p{L}*/iu,
  /(?<!\p{L})sigurn\p{L}*\s(?:put|cest|ulic|rut|kvart|mjest|podru|zon|svijet)\p{L}*|(?<!\p{L})(?:bez|nema)\s(?:opasnosti|rizika)|(?<!\p{L})(?:garantira|jamči)\p{L}*/iu,
  /\bbezpieczn\w+\s(?:drog|tras|miejsc|ulic|okolic|stref|świat)\w*/i,
];
// "not a safe route", "never promises that …": the opposite of a promise. A comma or colon starts a new thought.
const DENIED = /(?:\b(?:not|never|cannot|nobody|nor|\w+n['’]t|nicht|kein\w*|niemals|niet|geen|nooit|pas|jamais|aucune?|nunca|ningun[oa]?|não|non|mai|ei|eivät|inte|ikke|nie)(?!\p{L})[^,;:–—]{0,70}|\b(?:no|without|zero)\s)$/iu;

// ---------------------------------------------------------------------------------------------------------- small helpers

const APP = /^(?:index\.html|sw\.js|manifest\.webmanifest|src\/|styles\/)/;     // what visitors get
const slash = (p) => p.split('\\').join('/');

function listFiles(root) {
  const out = [], walk = (dir) => {
    for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'dist' || (e.name.startsWith('.') && e.name !== '.github')) continue;
      const path = posix.join(slash(dir), e.name);
      if (e.isDirectory()) walk(path); else if (e.isFile()) out.push(path);
    }
  };
  walk(''); return out.sort();
}

// The first promise of safety in a text, or null. Questions promise nothing.
export function promiseIn(text) {
  for (const sentence of text.split(/(?<=[.!?…])\s+|\n+/)) {
    if (/\?["'”’)]*\s*$/.test(sentence)) continue;
    for (const p of PROMISES) { const m = p.exec(sentence); if (m && !DENIED.test(sentence.slice(0, m.index)) && !DENIED.test(m[0].replace(/^\S+\s*|\S+$/g, ''))) return m[0].trim(); }
  }
  return null;
}

// What stands between a bracket and its partner, cut at the outer commas. For `t(a, {b, c})` from the first bracket:
// → [{ text: 'a', at }, { text: '{b, c}', at }]. Commas and brackets inside strings do not count.
function partsInside({ code, strings }, open) {
  const ends = new Map(strings.map((s) => [s.at, s.end])), out = []; let depth = 0, from = open + 1, i = open;
  const cut = () => { const raw = code.slice(from, i), text = raw.trim(); if (text) out.push({ text, at: from + raw.indexOf(text) }); from = i + 1; };
  for (; i < code.length; i++) {
    if (ends.has(i)) { i = ends.get(i) - 1; continue; }
    if ('([{'.includes(code[i])) depth++; else if (')]}'.includes(code[i])) { if (--depth === 0) break; } else if (code[i] === ',' && depth === 1) cut();
  }
  cut(); return out;
}

// ------------------------------------------------------------------------------------------------------------- the checks

// Every script parses, every import finds its file and its name. Runs in a second Node because that needs a flag.
function parses(ctx) {
  const list = ctx.files.filter((f) => /\.m?js$/.test(f));
  const run = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', fileURLToPath(new URL('./lib/parse-all.mjs', import.meta.url)), ctx.root], { input: JSON.stringify(list), encoding: 'utf8', maxBuffer: 1 << 26 });
  if (run.status !== 0) { ctx.problem('tools/lib/parse-all.mjs', 0, `could not read the scripts: ${run.stderr.trim().split('\n').slice(-3).join(' ')}`); return; }
  for (const p of JSON.parse(run.stdout)) ctx.problem(p.file, p.line, p.text);
  for (const f of ctx.files.filter((x) => /\.(?:json|webmanifest)$/.test(x) && !x.startsWith('tests/fixtures/'))) { try { JSON.parse(ctx.read(f)); } catch (e) { ctx.problem(f, 0, `is not valid JSON: ${e.message}`); } }
  for (const f of ctx.files.filter((x) => x.endsWith('.css'))) {
    const css = ctx.read(f).replace(/\/\*[\s\S]*?\*\/|"[^"\n]*"|'[^'\n]*'/g, (m) => m.replace(/[^\n]/g, ' ')), line = lineFinder(css), open = [];
    for (let i = 0; i < css.length; i++) if (css[i] === '{') open.push(i); else if (css[i] === '}' && open.pop() === undefined) { ctx.problem(f, line(i), 'has a } without a {'); break; }
    if (open.length) ctx.problem(f, line(open[0]), 'has a { that is never closed');
  }
}

// Files that a page, style sheet or manifest points to are really there.
function pointers(ctx) {
  const look = (from, line, target) => {
    if (!target || /^(?:[a-z][\w+.-]*:|\/\/|#|\?|\$\{|%)/i.test(target)) return;
    const path = posix.join(posix.dirname(from), decodeURI(target.replace(/[?#].*$/, '')));
    if (path !== '.' && !path.startsWith('..') && !existsSync(join(ctx.root, path))) ctx.problem(from, line, `points to ${target}, which does not exist.`);
  };
  for (const f of ctx.files.filter((x) => APP.test(x))) {
    if (f.endsWith('.html')) { const h = ctx.html(f); for (const m of h.text.matchAll(/<(?:script|link|img|source|image)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']*)["']/gi)) look(f, h.line(m.index), m[1]); }
    if (f.endsWith('.css')) { const css = ctx.read(f).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')), line = lineFinder(css); for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) look(f, line(m.index), m[1]); }
    if (f.endsWith('.webmanifest')) { let j = {}; try { j = JSON.parse(ctx.read(f)); } catch { continue; } for (const i of j.icons || []) look(f, 0, i.src); }
  }
}

// No outside host that nobody agreed to.
function hosts(ctx) {
  const judge = (file, line, text) => {
    for (const m of [...text.matchAll(/\b(?:https?|wss?):\/\/([^/\s"'`<>?#\\]*)/gi), ...text.matchAll(/^\/\/([\w-]+(?:\.[\w-]+)+)(?=\/|$)/g)]) {
      const host = m[1].toLowerCase().replace(/^.*@/, '').replace(/:\d+$/, '');
      if (host.includes('${}') || !host) { ctx.problem(file, line, 'puts a web address together while running, so nobody can see here where it leads. Write the full host.'); continue; }
      const where = HOSTS[host];
      if (where === undefined) ctx.problem(file, line, `names the outside host ${host}. Allowed are the map services in src/data and links to openstreetmap.org. If this one is really wanted, add it to HOSTS in tools/check.mjs and to "Privacy" in README.md.`);
      else if (!file.startsWith(where)) ctx.problem(file, line, `names ${host}, which only ${where} may use.`);
    }
  };
  for (const f of ctx.files.filter((x) => APP.test(x))) {
    if (f.endsWith('.js')) for (const s of ctx.js(f).strings) judge(f, s.line, s.text);
    else if (f.endsWith('.html')) { const h = ctx.html(f); for (const m of h.text.matchAll(/["']([^"'\n]*\/\/[^"'\n]*)["']|url\(([^)]*)\)/g)) judge(f, h.line(m.index), (m[1] ?? m[2]).trim()); }
    else if (/\.(?:css|webmanifest|svg)$/.test(f)) { const text = ctx.read(f).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')), line = lineFinder(text); for (const m of text.matchAll(/["'(]\s*((?:https?:)?\/\/[^"')\s]+)/g)) judge(f, line(m.index), m[1]); }
  }
}

// Every text the code asks for is written, and gets the values it needs.
async function texts(ctx) {
  const parts = ctx.files.map((f) => f.match(/^src\/i18n\/en\/(\w+)\.js$/)?.[1]).filter(Boolean);
  if (!parts.length) return;
  let en; try { en = (await import(pathToFileURL(join(ctx.root, 'src/i18n/index.js')).href)).en; } catch { return; }      // `parses` has already said why
  const keys = Object.keys(en), used = new Set(), looksLikeKey = new RegExp(`^(?:${parts.join('|')})\\.[\\w.]*(?:\\$\\{\\}[\\w.]*)*$`);
  const fileEnding = /\.(?:m?js|css|json|html|png|svg|webp|md|txt|geojson)$/;
  const wants = (file, line, text, sure) => {
    if (!sure && (!looksLikeKey.test(text) || fileEnding.test(text))) return;
    if (text in en) { used.add(text); return; }
    if (text.includes('${}') || text.endsWith('.')) {                                        // t(`places.${kind}`) or t('places.' + kind)
      const shape = new RegExp('^' + text.split('${}').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+') + (text.endsWith('.') ? '.+' : '') + '$'), hit = keys.filter((k) => shape.test(k));
      hit.forEach((k) => used.add(k)); if (hit.length || text === '${}') return;
      ctx.problem(file, line, `asks for a text like "${text.replaceAll('${}', '…')}", but src/i18n/en has none that fits.`); return;
    }
    const part = text.split('.')[0], near = keys.filter((k) => k.toLowerCase() === text.toLowerCase())[0];
    ctx.problem(file, line, `asks for the text "${text}", which is not in src/i18n/en${parts.includes(part) ? `/${part}.js` : ''}.${near ? ` Did you mean "${near}"?` : ''}`);
  };
  for (const f of ctx.files.filter((x) => /^src\/(?!i18n\/).*\.js$/.test(x))) {
    const js = ctx.js(f), { code, strings } = js, line = lineFinder(code), seen = new Set();
    const names = new Set(['t']); for (const m of code.matchAll(/import\s*\{([^}]*)\}\s*from/g)) for (const a of m[1].matchAll(/\bt\s+as\s+([\w$]+)/g)) names.add(a[1]);
    for (const m of code.matchAll(new RegExp(`(?<![\\w$.])(?:i18n\\.)?(?:${[...names].map((n) => n.replace('$', '\\$')).join('|')})\\(\\s*`, 'g'))) {
      const [first, second] = partsInside(js, m.index + m[0].trimEnd().length - 1); if (!first) continue;
      const inside = strings.filter((s) => s.at >= first.at && s.end <= first.at + first.text.length), whole = inside.find((s) => s.at === first.at && s.end === first.at + first.text.length);
      for (const s of inside) if (s === whole || looksLikeKey.test(s.text)) { seen.add(s); wants(f, s.line, s.text, s === whole); }       // t('…') surely is a key; in t(a ? '…' : '…') it has to look like one
      if (whole && whole.text in en) ctx.fills(f, line(m.index), whole.text, en[whole.text], second?.text);
    }
    for (const s of strings) if (!seen.has(s)) wants(f, s.line, s.text, false);                             // keys kept in lists: ['none', 'app.crossNone']
  }
  for (const f of ctx.files.filter((x) => x === 'index.html')) { const h = ctx.html(f); for (const m of h.text.matchAll(/=\s*["']([\w.]+)["']/g)) wants(f, h.line(m.index), m[1], false); }
  // The other languages: same texts, same {places to fill in}
  const holes = (v) => [...new Set(JSON.stringify(v).match(/\{\w+\}/g) || [])].sort().join(' ');
  for (const f of ctx.files) {
    const m = f.match(/^src\/i18n\/(?!en[/.]|index\.js)([\w-]+)(?:\/(\w+))?\.js$/); if (!m) continue;
    let table; try { table = (await import(pathToFileURL(join(ctx.root, f)).href)).default; } catch { continue; }
    if (!table || typeof table !== 'object') continue;
    const whole = !m[2] && parts.every((p) => typeof table[p] === 'object' && !('other' in table[p]));            // one file per language, with the parts inside
    for (const [k, v] of whole ? Object.entries(table).flatMap(([p, words]) => Object.entries(words).map(([q, w]) => [`${p}.${q}`, w])) : Object.entries(table)) {
      if (v && typeof v === 'object' && !m[2] && !('other' in v)) continue;
      const key = m[2] && parts.includes(m[2]) ? `${m[2]}.${k}` : k, src = ctx.read(f), at = Math.max(0, src.search(new RegExp(`['"]?${k.replace(/[.$]/g, '\\$&')}['"]?\\s*:`)));
      if (!(key in en)) ctx.problem(f, lineFinder(src)(at), `has the text "${key}", which English does not have.`);
      else if (holes(v) !== holes(en[key])) ctx.problem(f, lineFinder(src)(at), `"${key}" fills in ${holes(v) || 'nothing'}, but English fills in ${holes(en[key]) || 'nothing'}.`);
    }
  }
  const idle = keys.filter((k) => !used.has(k)); if (idle.length) ctx.note(`${idle.length} of ${keys.length} English texts are not used by the code yet: ${idle.slice(0, 12).join(', ')}${idle.length > 12 ? ', …' : ''}`);
}

// Words for people never promise safety.
function promises(ctx) {
  const judge = (file, line, text) => { const found = promiseIn(text); if (found) ctx.problem(file, line, `promises safety: "${found}". Say what the map shows instead, for example "no fast road in the way".`); };
  for (const f of ctx.files) {
    if (/^(?:src\/.*|sw)\.js$/.test(f)) for (const s of ctx.js(f).strings) judge(f, s.line, s.text.replaceAll('${}', '…'));
    else if (f === 'index.html') { const h = ctx.html(f); for (const m of h.text.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, (x) => x.replace(/[^\n]/g, ' ')).matchAll(/>([^<]+)<|\s(?:content|alt|title|placeholder|aria-label)\s*=\s*"([^"]*)"/g)) judge(f, h.line(m.index), m[1] ?? m[2]); }
    else if (f === 'manifest.webmanifest' || f === 'README.md') ctx.read(f).split('\n').forEach((text, i) => judge(f, i + 1, text));
  }
}

// Every sample map says how old it is and whose data it is.
function demos(ctx) {
  for (const f of ctx.files.filter((x) => /^demo\/[^/]+\.json$/.test(x))) {
    let d; try { d = JSON.parse(ctx.read(f)); } catch { continue; }
    if (!Array.isArray(d.elements) || !d.elements.length) { ctx.problem(f, 0, 'has no map data in "elements".'); continue; }
    if (!/\b(?:19|20)\d\d\b/.test(d.mapDate || '')) ctx.problem(f, 0, `does not say how old its map is. "mapDate" is ${JSON.stringify(d.mapDate ?? null)}; write the year at least, for example "2022-03" or "about 2016".`);
    if (!/OpenStreetMap/.test(d.attribution || '')) ctx.problem(f, 0, 'does not say whose data it is. "attribution" must name OpenStreetMap contributors: their licence asks for that.');
    for (const k of ['centre', 'home']) if (!(Math.abs(d[k]?.lat) <= 90 && Math.abs(d[k]?.lon) <= 180)) ctx.problem(f, 0, `has no usable "${k}" {lat, lon}.`);
    if (!d.name) ctx.problem(f, 0, 'has no "name".');
  }
}

// The home stays on the device. Looks for code that builds a link and uses the home, or an unnamed lat/lon, in the same statement.
// src/data is left out: it has to tell the map service where to look.
const LINK = /\blocation\.(?:hash|search|href|assign|replace)\b|\bhistory\.(?:push|replace)State\b|\bURLSearchParams\b|\bsearchParams\.(?:set|append)\b|\bnavigator\.share\b|\bwindow\.open\b|\.href\s*=(?!=)|\bsetAttribute\(\s*$|\bencodeURI(?:Component)?\b|\bnew URL\b|\bqr\w*\s*\(/gi;
const HOME = /(?<![\w$.])(?:home|door|doorstep|centre|center|myHome)(?:\.(?:lat|lon|lng|x|y)\b|\s*[)\],}])|\.(?:home|centre|center)(?:\.(?:lat|lon|lng|x|y)\b|\s*[)\],}])|(?<![\w$.'"`])(?:lat|lon|lng|latitude|longitude)\b(?!\s*[:'"`])|\bcoords\.l(?:at|ong)itude\b/;
function homeInLinks(ctx) {
  for (const f of ctx.files.filter((x) => /^src\/(?!data\/|i18n\/|engine\/).*\.js$/.test(x))) {
    const { code, strings } = ctx.js(f), line = lineFinder(code), told = new Set();
    const judge = (at, text) => {
      const m = HOME.exec(text); if (!m || told.has(line(at))) return;
      told.add(line(at)); ctx.problem(f, line(at), `may put the home into a link: "${m[0].trim()}" is used where a link is made. The home never leaves the device unless the parent chooses that.`);
    };
    // the address itself: `https://…?lat=${home.lat}` or `#home=${…}`
    for (const s of strings) if (s.values.length && /(?:https?:|geo:|mailto:|sms:|whatsapp:|^[?#&]|[?#&][\w-]+=)/i.test(s.text)) judge(s.at, s.values.map((v) => ` ${v} `).join(';') + ')');
    // the statement that makes the link
    for (const m of code.matchAll(LINK)) {
      let end = m.index + m[0].length, depth = 0;
      for (; end < code.length && end < m.index + 600; end++) { const c = code[end]; if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) { if (--depth < 0) break; } else if (c === ';' && depth <= 0) break; }
      judge(m.index, code.slice(m.index, end + 1));
    }
  }
}

// ------------------------------------------------------------------------------------------------------------ putting it together

export async function check(root) {
  const files = listFiles(root), cache = new Map(), problems = [], notes = [];
  const once = (kind, f, make) => { const k = kind + f; if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };
  const read = (f) => once('text ', f, () => readFileSync(join(root, f), 'utf8').replace(/\r\n/g, '\n'));
  const excused = (f, line) => { if (!line) return false; const all = read(f).split('\n'); return [all[line - 1], all[line - 2]].some((s, i) => /\bcheck-ok:\s*\S{3,}/.test(s || '') && (i === 0 || /^\s*(?:\/\/|\/\*|<!--|#)/.test(s))); };
  const ctx = {
    root, files, read, note: (text) => notes.push(text),
    problem: (file, line, text) => { if (!excused(file, line) && !problems.some((p) => p.file === file && p.line === line && p.text === text)) problems.push({ file, line, text }); },
    js: (f) => once('js ', f, () => readJs(read(f))),
    html: (f) => once('html ', f, () => { const text = read(f).replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' ')); return { text, line: lineFinder(text) }; }),
    // t('app.size', { ha }) must fill in every {hole} of the text
    fills: (file, line, key, value, given) => {
      const holes = [...new Set((JSON.stringify(value).match(/\{(\w+)\}/g) || []).map((h) => h.slice(1, -1)))]; if (typeof value === 'object') holes.push('n');
      if (!holes.length || (given && (!/^\{[^]*\}$/.test(given) || given.includes('...')))) return;            // a variable or a spread: cannot know
      const names = new Set((given ? partsInside(readJs(given), 0) : []).map((a) => a.text.match(/^['"]?([\w$]+)/)?.[1])), missing = [...new Set(holes)].filter((h) => !names.has(h));
      if (missing.length) ctx.problem(file, line, `uses the text "${key}" without filling in ${missing.map((h) => `{${h}}`).join(' and ')}.`);
    },
  };
  parses(ctx); pointers(ctx); hosts(ctx); await texts(ctx); promises(ctx); demos(ctx); homeInLinks(ctx);
  problems.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return { files: files.length, problems, notes };
}

async function main() {
  const root = resolve(process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..'));
  const { files, problems, notes } = await check(root);
  for (const p of problems) {
    console.log(`✗ ${p.file}${p.line ? `:${p.line}` : ''}  ${p.text}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error file=${p.file}${p.line ? `,line=${p.line}` : ''}::${p.text}`);
  }
  for (const n of notes) console.log(`  note: ${n}`);
  console.log(problems.length ? `\n${problems.length} ${problems.length === 1 ? 'problem' : 'problems'} in ${files} files.` : `✓ ${files} files looked at, no problems.`);
  process.exitCode = problems.length ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) await main();
