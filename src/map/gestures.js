// Fingers, mouse, wheel and keys, turned into: move, zoom, tap, hold.
// On a page that scrolls, one finger up or down belongs to the page and two fingers (or a sideways finger) to the map.
const SLOP = 8, HOLD_MS = 550, TWICE_MS = 280;

export function listen(el, on) {
  const down = new Map(); let start = null, moved = false, pinch = null, hold = 0, last = null, speed = [0, 0], stamp = 0, waiting = 0, outside = 0;
  const here = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const free = () => { for (let p = el.parentElement; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight + 4 && (p === document.documentElement || p === document.body || /auto|scroll/.test(getComputedStyle(p).overflowY)) && getComputedStyle(p).overflowY !== 'hidden') return false; return true; };
  const settle = () => { el.style.touchAction = free() ? 'none' : 'pan-y'; };
  const two = () => { const [a, b] = [...down.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 }; };

  const press = (e) => {
    if (e.button) return;
    const p = here(e); down.set(e.pointerId, p); try { el.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ } on.touch();
    if (down.size === 1) { start = last = p; moved = false; speed = [0, 0]; hold = setTimeout(() => { moved = true; start = null; on.hold(...p); }, HOLD_MS); }
    else { clearTimeout(hold); moved = true; if (down.size === 2) pinch = two(); }
  };
  const move = (e) => {
    if (!down.has(e.pointerId)) { if (e.pointerType === 'mouse') on.hover(...here(e)); return; }
    const p = here(e); down.set(e.pointerId, p);
    if (down.size === 2 && pinch) { const n = two(); on.zoom(n.d / pinch.d, n.x, n.y, n.x - pinch.x, n.y - pinch.y); pinch = n; return; }
    if (down.size !== 1 || !start) return;
    if (!moved && Math.hypot(p[0] - start[0], p[1] - start[1]) < SLOP) return;
    if (!moved) { moved = true; clearTimeout(hold); last = p; stamp = e.timeStamp; return; }
    const dt = Math.max(1, e.timeStamp - stamp), dx = p[0] - last[0], dy = p[1] - last[1]; speed = [speed[0] * 0.6 + (dx / dt) * 0.4, speed[1] * 0.6 + (dy / dt) * 0.4]; stamp = e.timeStamp; last = p; on.move(dx, dy);
  };
  const lift = (e) => {
    if (!down.delete(e.pointerId)) return;
    clearTimeout(hold); pinch = null;
    if (down.size) { start = last = [...down.values()][0]; speed = [0, 0]; return; }
    if (e.type === 'pointercancel') { if (e.pointerType === 'touch') on.scrolledAway(); start = null; return; }
    if (moved) { if (start && e.timeStamp - stamp < 60) on.glide(...speed); start = null; return; }
    const p = start; start = null; if (!p) return;
    if (waiting) { clearTimeout(waiting); waiting = 0; on.twice(...p); return; }
    // a mark answers at once; a road waits a moment, because a second tap would mean "closer"
    if (!on.tap(...p, e.pointerType, true)) waiting = setTimeout(() => { waiting = 0; on.tap(...p, e.pointerType, false); }, TWICE_MS);
  };
  const wheel = (e) => {
    if (!e.ctrlKey && e.timeStamp - outside < 300) { outside = e.timeStamp; return; }        // the page was already scrolling when the map came by
    e.preventDefault(); const d = e.deltaY * (e.deltaMode === 1 ? 18 : 1); on.zoom(Math.exp(-Math.max(-240, Math.min(240, d)) * (e.ctrlKey ? 0.01 : 0.0022)), ...here(e), 0, 0);
  };
  const pageWheel = (e) => { if (!el.contains(e.target)) outside = e.timeStamp; };
  const KEYS = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] };
  const key = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (KEYS[e.key]) on.step(...KEYS[e.key]); else if (e.key === '+' || e.key === '=') on.closer(1.5); else if (e.key === '-' || e.key === '_') on.closer(1 / 1.5);
    else if (e.key === '0' || e.key === 'Home') on.home(); else if (e.key === 'Enter' || e.key === ' ') on.press(); else return;
    e.preventDefault();
  };
  const twoFingers = (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, menu = (e) => { if (down.size) e.preventDefault(); };
  const all = [[el, 'pointerdown', press], [el, 'pointermove', move], [el, 'pointerup', lift], [el, 'pointercancel', lift], [el, 'pointerleave', () => on.hover(-1e6, 0)], [el, 'keydown', key], [el, 'contextmenu', menu], [el, 'wheel', wheel, { passive: false }], [el, 'touchmove', twoFingers, { passive: false }], [window, 'wheel', pageWheel, { passive: true, capture: true }]];
  for (const [t, n, f, o] of all) t.addEventListener(n, f, o);
  settle();
  return { settle, stop: () => { clearTimeout(hold); clearTimeout(waiting); for (const [t, n, f, o] of all) t.removeEventListener(n, f, o); } };
}
