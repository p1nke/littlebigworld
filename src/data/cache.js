// Keeps fetched maps on this device for 30 days, so that opening the page again asks nobody anything.
// Where storage is missing, blocked or full, it quietly remembers them until the page is closed. Nothing in here ever throws.
const NAME = 'my-little-world-maps', STORE = 'maps', DAYS = 30, MOST = 8;
const memory = new Map(); let opening = null;

const open = () => (opening ||= new Promise((ok) => {
  try {
    const ask = indexedDB.open(NAME, 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore(STORE, { keyPath: 'key' });
    ask.onsuccess = () => { const db = ask.result; db.onversionchange = () => { db.close(); opening = null; }; ok(db); };
    ask.onerror = ask.onblocked = () => ok(null);
    setTimeout(ok, 1500, null);                       // some browsers never answer in private windows
  } catch { ok(null); }
}));

// Runs `work` on the store → its result, or null when anything at all goes wrong.
async function onStore(mode, work) {
  const db = await open(); if (!db) return null;
  return new Promise((ok) => {
    try {
      const run = db.transaction(STORE, mode), ask = work(run.objectStore(STORE));
      run.oncomplete = () => ok(ask?.result ?? true); run.onerror = run.onabort = (e) => { e?.preventDefault?.(); ok(null); };
    } catch { ok(null); }
  });
}
const fresh = (e) => !!e && Date.now() - e.savedAt < DAYS * 864e5 && e.savedAt <= Date.now() + 6e4;

// → { key, radiusM, text, savedAt } or null. A map that reaches further than asked is fine too.
export async function getMap(key, radiusM) {
  const e = memory.get(key) || (await onStore('readonly', (s) => s.get(key)));
  return fresh(e) && e.radiusM >= radiusM && typeof e.text === 'string' ? e : null;
}

export async function putMap(key, radiusM, text) {
  const entry = { key, radiusM, text, savedAt: Date.now() };
  memory.delete(key); memory.set(key, entry); if (memory.size > 3) memory.delete(memory.keys().next().value);
  const kept = !!(await onStore('readwrite', (s) => s.put(entry)));
  await sweep(); return kept;
}

// Old maps go, and never more than a handful stay.
async function sweep() {
  const all = await onStore('readonly', (s) => s.getAll()); if (!Array.isArray(all)) return;
  const gone = all.sort((a, b) => b.savedAt - a.savedAt).filter((e, i) => !fresh(e) || i >= MOST);
  if (gone.length) await onStore('readwrite', (s) => { for (const e of gone) s.delete(e.key); });
}

// "Forget everything": every map this device has fetched. → true when nothing is left behind
export async function forgetMaps() {
  memory.clear();
  if (typeof indexedDB === 'undefined') return true;
  return !!(await onStore('readwrite', (s) => s.clear()));
}
