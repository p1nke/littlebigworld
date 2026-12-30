// Tells our own counter (api/count.mjs) that somebody opened the website. The message is empty: no home, no page, no name.
// Only the published website does this, never a copy on somebody's own computer.
export function countVisit(w = globalThis) {
  const { document: d, location: l } = w;
  if (w.LBW_PREVIEW || !d?.querySelector('meta[name="lbw-packed"]') || l.protocol !== 'https:') return false;
  w.fetch('/api/count', { method: 'POST', keepalive: true }).catch(() => {});
  return true;
}
