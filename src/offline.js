// Makes the app installable, and lets it open without internet after the first visit. The work itself is done by sw.js.
// One line in app.js is enough:   import './offline.js';
//
// Does nothing in the claude.ai preview or in the single-file version: browsers allow it only for pages from a secure web address.
// When a newer version lies ready, `window` gets the event 'mlw:update'. Reloading the page shows it.
const able = 'serviceWorker' in navigator && window.isSecureContext && /^https?:$/.test(location.protocol) && !window.MLW_PREVIEW;
const HOUR = 3600e3;

async function start() {
  const { serviceWorker } = navigator;
  serviceWorker.addEventListener('message', (e) => { if (e.data?.mlw === 'update') window.dispatchEvent(new Event('mlw:update')); });
  await serviceWorker.register('sw.js');
  const tell = async (words) => (await serviceWorker.ready).active.postMessage(words);
  // a sample place opened before the worker was ready would otherwise be missing offline
  tell({ mlw: 'loaded', loaded: performance.getEntriesByType('resource').map((r) => r.name) });
  // an installed app can stay open for days, so look for a newer version when somebody comes back to it
  let last = Date.now();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > HOUR) { last = Date.now(); tell({ mlw: 'look' }); } });
}
// After the page has loaded, so that it never slows down the first look. Without it the app simply needs internet.
const begin = () => start().catch((e) => console.info('Offline use is not available:', e.message));
if (able) { if (document.readyState === 'complete') begin(); else window.addEventListener('load', begin, { once: true }); }
