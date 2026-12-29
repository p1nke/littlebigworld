// The streets of "our deal", drawn over the map. Three colours and three kinds of line, so it also works in grey or for colour-blind eyes.
import { offsetLine } from './roads.js';

export const MARKS = { alone: { colour: '#1b6e2f', dash: [], cap: 'round' }, friend: { colour: '#1c5fd8', dash: [11, 8], cap: 'butt' }, us: { colour: '#c9540a', dash: [0.1, 9.5], cap: 'round' } };

// `s` = pixels per metre, `beside` = metres from the middle of a fast road to its pavement
export function drawMarks(g, list, s, beside) {
  g.save(); g.lineJoin = 'round';
  for (const halo of [true, false]) for (const { level, lines } of list) {
    if (!lines.length) continue; const m = MARKS[level], p = new Path2D();
    for (const l of lines) (l.side ? offsetLine(l.line, beside * l.side) : l.line).forEach(([x, y], i) => (i ? p.lineTo(x * s, -y * s) : p.moveTo(x * s, -y * s)));
    g.lineCap = halo ? 'round' : m.cap; g.setLineDash(halo ? [] : m.dash); g.strokeStyle = halo ? '#ffffff' : m.colour; g.lineWidth = halo ? 10 : 6.5; g.stroke(p);
  }
  g.restore();
}
