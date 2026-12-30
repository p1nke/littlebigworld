// Remembers the last home, the rules and the corrections, on this device only. Where storage is blocked it forgets on closing.
const KEY = 'littlebigworld', VERSION = 1;

export function openStorage(scope = globalThis) {
  try { const s = scope.localStorage; s.setItem(KEY + '-test', '1'); s.removeItem(KEY + '-test'); return s; } catch { return null; }
}

export function createMemory(storage = openStorage()) {
  let data = read(storage) || {};
  const write = () => { try { storage?.setItem(KEY, JSON.stringify({ v: VERSION, ...data })); } catch { /* full or blocked: it still works until the page is closed */ } };
  return {
    lasts: !!storage,
    get: (name) => data[name],
    set(name, value) { data = { ...data, [name]: value }; write(); },
    // forgetting a home also forgets the corrections: street names would give the place away
    forgetHome() { const { home, corrections, deal, ...rest } = data; data = rest; write(); },
  };
}

function read(storage) {
  try { const d = JSON.parse(storage?.getItem(KEY) || 'null'); return d && d.v === VERSION ? d : null; } catch { return null; }
}

// Old or broken notes must never stop the page, so only what still makes sense is used.
export function cleanOptions(o, defaults) {
  const out = { ...defaults };
  if (o?.limitM >= 300 && o.limitM <= 1500) out.limitM = Math.round(o.limitM / 100) * 100;
  if (['none', 'signals', 'marked'].includes(o?.cross)) out.cross = o.cross;
  if ([30, 40, 50, 60, 70].includes(o?.fastFrom)) out.fastFrom = o.fastFrom;
  return out;
}
export const cleanHome = (h) => (h && Number.isFinite(h.lat) && Number.isFinite(h.lon) && Math.abs(h.lat) <= 90 && Math.abs(h.lon) <= 180 ? { lat: h.lat, lon: h.lon, label: String(h.label || ''), detail: String(h.detail || '') } : null);
export const cleanCorrections = (list) => (Array.isArray(list) ? list.filter((c) => c && Array.isArray(c.ids) && c.ids.length && (c.kind === 'way' ? ['slow', 'fast'] : c.kind === 'crossing' ? ['signals', 'marked', 'none'] : c.kind === 'site' && /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(c.ids[0]) ? ['closed'] : []).includes(c.says)) : []);
