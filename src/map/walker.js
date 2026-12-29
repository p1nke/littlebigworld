// The little figure that walks to a place in the child view. `beat` counts steps, `left` = walking to the left.
const TAU = Math.PI * 2;

export function drawWalker(g, x, y, c, { beat = 0, left = false, still = false } = {}, size = 1) {
  const swing = still ? 0 : Math.sin(beat * Math.PI), hop = still ? 0 : Math.abs(Math.cos(beat * Math.PI)) * 1.6;
  g.save(); g.translate(x, y - 15 * size); g.scale(size, size); g.fillStyle = 'rgba(10,20,10,.28)'; g.beginPath(); g.ellipse(0, 15.5, 8.5, 3, 0, 0, TAU); g.fill();
  g.scale(left ? -1 : 1, 1); g.translate(0, -hop); g.lineCap = g.lineJoin = 'round';
  const body = new Path2D('M-5 5C-5.4 -2 -3.6 -4.6 0 -4.6S5.4 -2 5 5z'), bag = new Path2D('M-9.4 -1.4C-9.4 -3.6 -5 -3.8 -4 -2V5H-8C-9 5 -9.4 4.4 -9.4 3.4z'), hair = new Path2D('M-6.6 -10.4C-7 -17.6 7 -17.6 6.6 -10.4C3 -13.4 -2 -13.6 -3.4 -11.4C-4 -9 -5.8 -8.4 -6.6 -10.4z');
  const limb = (x0, y0, dx, dy, colour, w) => { g.strokeStyle = colour; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + dx, y0 + dy); g.stroke(); };
  const legs = (halo) => { limb(-1.8, 5, 4.6 * swing, 9, halo || '#274b8f', halo ? 7.6 : 3.8); limb(1.8, 5, -4.6 * swing, 9, halo || '#1c3a75', halo ? 7.6 : 3.8); }, head = () => { g.beginPath(); g.arc(0, -10, 6.4, 0, TAU); };
  // a white edge all around first, so the figure stands out on any ground
  g.strokeStyle = '#ffffff'; g.lineWidth = 4.4; g.stroke(body); g.stroke(bag); head(); g.stroke(); g.stroke(hair); legs('#ffffff');
  legs(); g.fillStyle = '#6d43c9'; g.fill(bag); g.fillStyle = '#ffc21a'; g.fill(body); limb(1, -1, 5 - 3.4 * swing, 4.4, '#e0a300', 3);
  g.fillStyle = '#c98a5e'; head(); g.fill(); g.fillStyle = '#3b2417'; g.fill(hair); g.fillStyle = '#1c222b'; g.beginPath(); g.arc(3.2, -9.4, 0.95, 0, TAU); g.fill(); g.strokeStyle = '#1c222b'; g.lineWidth = 0.9; g.beginPath(); g.arc(2.6, -7.8, 1.7, 0.3, 1.9); g.stroke(); g.restore();
}
