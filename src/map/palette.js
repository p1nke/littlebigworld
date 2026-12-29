// The map's colours come from styles/tokens.css, so the page and the map can never drift apart.
// Any element with data-rug="light" or data-rug="dark" sees that set of colours, whatever the page shows.
const NAMES = {
  beyond: '--beyond', line: '--beyond-line', street: '--beyond-street', path: '--beyond-path', green: '--beyond-green', water: '--beyond-water', ink: '--beyond-ink', road: '--beyond-road',
  rug: '--rug', rugPark: '--rug-park', rugWood: '--rug-wood', rugTree: '--rug-tree', rugStreet: '--rug-street', rugKerb: '--rug-kerb', rugPath: '--rug-path', rugWater: '--rug-water', rugSand: '--rug-sand', rugPitch: '--rug-pitch', rugEdge: '--rug-edge', rugInk: '--rug-ink', rugHalo: '--rug-halo',
  tarmac: '--tarmac', tarmacLine: '--tarmac-line', tarmacEdge: '--tarmac-edge', stop: '--stop', stopGap: '--stop-gap', rail: '--rail', lamp: '--lamp',
  home: '--home', homeRing: '--home-ring', play: '--play', school: '--school', kinder: '--kinder', library: '--library', other: '--other', fresh: '--new', mark: '--mark-ink', markRing: '--mark-ring',
};

export function readPalette(host, theme) {
  const probe = document.createElement('i'); probe.dataset.rug = theme; probe.hidden = true; host.append(probe);
  const css = getComputedStyle(probe), c = { theme, dark: theme === 'dark' };
  for (const [k, v] of Object.entries(NAMES)) c[k] = css.getPropertyValue(v).trim() || '#808080';
  probe.remove();
  return c;
}

export const rgb = (hex) => { const h = hex.replace('#', ''), f = h.length === 3 ? [...h].map((d) => d + d).join('') : h; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
export const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export const fade = (hex, alpha) => `rgba(${rgb(hex).join(',')},${alpha})`;
