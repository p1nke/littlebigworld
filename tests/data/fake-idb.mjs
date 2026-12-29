// As much of IndexedDB as src/data/cache.js uses. `full: true` refuses to store anything, like a full disk.
export function fakeIndexedDB({ full = false } = {}) {
  const rows = new Map(), later = (f) => setTimeout(f, 0);
  const db = { createObjectStore() {}, close() {}, transaction() {
    const run = {}, say = (result) => ({ result }); let failed = false;
    run.objectStore = () => ({ get: (k) => say(structuredClone(rows.get(k))), getAll: () => say([...rows.values()].map((r) => structuredClone(r))), put: (r) => { if (full) failed = true; else rows.set(r.key, structuredClone(r)); return say(r.key); }, delete: (k) => { rows.delete(k); return say(undefined); }, clear: () => { rows.clear(); return say(undefined); } });
    later(() => (failed ? run.onabort?.({}) : run.oncomplete?.())); return run;
  } };
  return { rows, open() { const ask = { result: db }; later(() => { ask.onupgradeneeded?.(); ask.onsuccess(); }); return ask; } };
}
