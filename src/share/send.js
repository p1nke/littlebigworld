// Getting a picture or a letter off the page. In a preview or a locked-down frame a download can fail without a word,
// so there the picture is simply shown, ready for a long press. No address of the page goes along: it could hold a place.
import { t } from '../i18n/index.js';

const png = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/png'));
const framed = () => { try { return window.self !== window.top; } catch { return true; } };

export async function shareCard(canvas, { name = 'my-little-world.png', blocked = framed() || !!globalThis.MLW_PREVIEW } = {}) {
  const blob = (await canvas.png) || (await png(canvas));
  if (!blocked) {
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return 'sent'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }      // closed by the parent: do not push a download on them
    }
    if ('download' in HTMLAnchorElement.prototype) {
      const a = document.createElement('a'), href = URL.createObjectURL(blob); a.href = href; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(href), 60000);
      return 'saved';
    }
  }
  show(canvas); return 'shown';
}

function show(canvas) {
  const box = document.createElement('dialog'), img = new Image(), hint = document.createElement('p'), close = document.createElement('button');
  box.className = 'share-show'; box.style.cssText = 'max-width:min(94vw,560px);max-height:94vh;overflow:auto;padding:14px;border:0;border-radius:18px;text-align:center;font:inherit';
  img.src = canvas.toDataURL('image/png'); img.alt = canvas.words?.alt || ''; img.style.cssText = 'display:block;width:100%;height:auto;border-radius:10px;-webkit-touch-callout:default';
  hint.textContent = t(matchMedia('(pointer: coarse)').matches ? 'share.hold' : 'share.rightClick'); close.textContent = t('share.close'); close.type = 'button'; close.style.cssText = 'min-height:44px;padding:0 20px;font:inherit';
  close.onclick = () => box.close(); box.onclose = () => box.remove(); box.append(img, hint, close); document.body.append(box); box.showModal();
}

// `field`: the text box the letter is in, selected when copying is blocked.
export async function copyLetter({ subject, body }, { field = null } = {}) {
  const all = `${subject}\n\n${body}`;
  try { await navigator.clipboard.writeText(all); return 'copied'; } catch { /* blocked in many frames; the old way may still work */ }
  const old = document.createElement('textarea'); old.value = all; old.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(old); old.select();
  let done = false; try { done = document.execCommand('copy'); } catch { /* no */ } old.remove();
  if (done) return 'copied';
  field?.focus(); field?.select?.(); return 'select';
}

export const mailto = ({ subject, body }, to = '') => `mailto:${encodeURIComponent(to).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`;
