// Counts visits, so the owner can see whether anybody uses this at all (his choice, 30 December 2026). Vercel Web Analytics, from this
// website's own address, without cookies. What it stores: the page, the time, where the visitor came from, country and town, browser and kind of device.
//
// Homes are never part of an address on this website (tools/check.mjs watches over that). What follows # (the name of an example) is cut off.
const plain = (event) => ({ ...event, url: event.url.replace(/#.*$/, '') });

export function countVisit(w = globalThis) {
  const { document: d, location: l } = w;
  if (w.LBW_PREVIEW || !d?.querySelector('meta[name="lbw-packed"]') || l.protocol !== 'https:') return false;      // only the published website
  w.va ||= (...a) => { (w.vaq ||= []).push(a); };
  w.va('beforeSend', plain);
  const s = d.createElement('script'); s.defer = true; s.src = '/_vercel/insights/script.js'; s.onerror = () => {}; d.head.append(s);
  return true;
}
