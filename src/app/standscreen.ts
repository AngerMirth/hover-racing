// The championship screen, painted onto one canvas. That canvas is the monitor on the garage wall, and the
// same monitor is what flies up to the player, so what they read up close is what was on the wall all along.
// The page's panel still holds the words and the real buttons: it is read here to paint from, and while the
// screen is flown up it sits unseen over the picture with each button laid over its painted twin.

import { SCREEN_H, SCREEN_W } from '../art/diorama.ts';

const FONT = "'Chakra Petch', 'Arial Narrow', sans-serif";

export function standingsScreen(panel: HTMLElement, canvas: HTMLCanvasElement, changed: () => void) {
  const c = canvas.getContext('2d')!, $ = <T extends HTMLElement = HTMLElement>(id: string) => panel.querySelector<T>(`#${id}`)!;
  let dirty = true, placed = false, hot: Element | null = null;
  const boxes: { el: HTMLButtonElement; x: number; y: number; w: number; h: number }[] = [];
  new MutationObserver(() => { dirty = true; }).observe(panel, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'class'] });
  const touch = (on: boolean) => (e: Event) => { const b = (e.target as Element).closest('button'); if (b) { hot = on ? b : null; dirty = true; } };
  panel.addEventListener('pointerover', touch(true)); panel.addEventListener('pointerout', touch(false)); panel.addEventListener('focusin', touch(true)); panel.addEventListener('focusout', touch(false));
  document.fonts?.load(`700 30px ${FONT}`).then(() => { dirty = true; }, () => {}); document.fonts?.ready.then(() => { dirty = true; });

  const lines = (text: string, width: number, max: number) => {
    const out: string[] = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(' ')) { const next = line ? `${line} ${word}` : word; if (line && c.measureText(next).width > width) { out.push(line); line = word; } else line = next; }
      if (line) out.push(line);
    }
    if (out.length > max) { out.length = max; out[max - 1] += ' …'; }
    return out;
  };
  const button = (el: HTMLButtonElement, x: number, y: number, w: number, h: number, fill: string, ink: string, edge = fill) => {
    c.globalAlpha = el.disabled ? 0.4 : 1;
    c.fillStyle = fill; c.fillRect(x, y, w, h); c.strokeStyle = edge; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, w - 2, h - 2);
    if (hot === el && !el.disabled) { c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x, y, w, h); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(x - 2, y - 2, w + 4, h + 4); }
    c.fillStyle = ink; c.font = `700 24px ${FONT}`; c.textAlign = 'center'; c.fillText((el.textContent ?? '').toUpperCase(), x + w / 2, y + h / 2 + 1, w - 20); c.textAlign = 'left';
    c.globalAlpha = 1; boxes.push({ el, x, y, w, h });
  };

  function paint() {
    const W = SCREEN_W, H = SCREEN_H; boxes.length = 0;
    c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    c.textBaseline = 'middle'; c.textAlign = 'left';
    c.fillStyle = '#10141c'; c.fillRect(0, 0, W, H); c.fillStyle = '#f2a900'; c.fillRect(0, 0, W, 90);
    c.fillStyle = '#14121f'; c.font = `700 44px ${FONT}`; c.fillText('CHAMPIONSHIP', 28, 47, 700);
    button($<HTMLButtonElement>('stand-x'), W - 176, 19, 150, 52, '#14121f', '#fff3d6');
    let y = 118;
    const block = (text: string, size: number, color: string, gap: number, max: number) => {
      if (!text) return; c.font = `600 ${size}px ${FONT}`; c.fillStyle = color;
      for (const l of lines(text, W - 56, max)) { c.fillText(l, 28, y, W - 56); y += size + 6; }
      y += gap;
    };
    block($('s-head').textContent ?? '', 28, '#eef0f4', 0, 2);
    block($('s-next').textContent ?? '', 24, '#8c98ac', 4, 4);
    const acts = [...$('s-actions').querySelectorAll('button')];
    if (acts.length) {
      let x = 28; c.font = `700 24px ${FONT}`;
      for (const b of acts) {
        const w = Math.min(W - 56, c.measureText((b.textContent ?? '').toUpperCase()).width + 52); if (x + w > W - 28 && x > 28) { x = 28; y += 62; }
        const main = b.classList.contains('primary'); button(b, x, y - 6, w, 52, main ? '#f2a900' : '#1b2130', main ? '#14121f' : '#eef0f4', main ? '#f2a900' : '#3a4256'); c.font = `700 24px ${FONT}`; x += w + 14;
      }
      y += 66;
    }
    block($('s-note').textContent ?? '', 22, '#c3cbd9', 4, 5);

    const rows = [...$<HTMLTableElement>('s-table').rows]; if (!rows.length) return;
    const rh = Math.min(46, (H - 16 - y) / rows.length), col = [28, 122, 500, W - 148, W - 30], width = [80, 360, 420, 110, 90];
    rows.forEach((row, i) => {
      const me = row.classList.contains('me'), mid = y + rh * (i + 0.5);
      if (me) { c.fillStyle = '#14c4b8'; c.fillRect(14, y + rh * i + 1, W - 28, rh - 2); }
      else if (i && i % 2 === 0) { c.fillStyle = 'rgba(255,255,255,.035)'; c.fillRect(14, y + rh * i, W - 28, rh); }
      c.fillStyle = me ? '#10141c' : i ? '#eef0f4' : '#8c98ac'; c.font = `${i ? 700 : 600} ${Math.round(rh * (i ? 0.7 : 0.54))}px ${FONT}`;
      [...row.cells].forEach((cell, k) => { c.textAlign = k >= 3 ? 'right' : 'left'; const t = cell.textContent ?? ''; c.fillText(i ? t : t.toUpperCase(), col[k], mid + 1, width[k]); });
    });
    c.textAlign = 'left';
  }

  /** lay each real button over its painted twin (only while the screen is flown up; the plain panel lays itself out) */
  function place(flown: boolean) {
    if (!flown) { if (placed) for (const b of panel.querySelectorAll('button')) b.removeAttribute('style'); placed = false; return; }
    for (const { el, x, y, w, h } of boxes) Object.assign(el.style, { position: 'absolute', left: `${(x / SCREEN_W) * 100}%`, top: `${(y / SCREEN_H) * 100}%`, width: `${(w / SCREEN_W) * 100}%`, height: `${(h / SCREEN_H) * 100}%`, margin: '0', padding: '0', minWidth: '0', minHeight: '0' });
    placed = true;
  }

  return {
    /** repaint if the panel's words have changed since the last picture */
    update(flown: boolean) { const stale = dirty; if (stale) { dirty = false; paint(); changed(); } if (stale || flown !== placed) place(flown); },
  };
}
