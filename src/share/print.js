// One drawing on one sheet of paper, nothing else. Its style is in styles/app.css.
export async function printPicture(canvas, alt) {
  document.querySelector('body > .print-picture')?.remove();
  const wide = canvas.width > canvas.height, img = new Image(), rule = document.createElement('style'), box = document.createElement('div'); box.className = 'print-picture'; img.alt = alt; img.src = canvas.toDataURL('image/png');
  rule.textContent = `@media print { @page { size: A4 ${wide ? 'landscape' : 'portrait'}; margin: 0; } }`; box.append(rule, img); document.body.append(box); await img.decode().catch(() => {});
  addEventListener('afterprint', () => box.remove(), { once: true });
  try { window.print(); return true; } catch { box.remove(); return false; }
}
