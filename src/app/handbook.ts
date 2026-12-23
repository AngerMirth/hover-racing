/**
 * The Handbook: everything about the game that is not inside its world. Tutorials, the relationships the player knows about, controls, saving and settings.
 * The markup is in page.html; this opens and closes it, switches tabs, and fills the tutorials and relationships.
 */
import type { SaveGame } from '../core/types.ts';
import { knownTies, type How } from '../world/ties.ts';
import { ANIM_H, ANIM_W, STILL, drawAnim, type AnimId } from './tutorialAnim.ts';
import { topics } from './tutorials.ts';
import { paintPrefs } from './prefs.ts';

export interface HandbookDeps { save(): SaveGame; write(): void; opened(): void; closed(): void }
const HOW: Record<How, string> = { public: 'Public knowledge', yours: 'You know first hand', rumour: 'Rumour' };

export function createHandbook(d: HandbookDeps) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const wrap = $('handbook'), tabs = [...wrap.querySelectorAll<HTMLButtonElement>('[data-tab]')], panes = [...wrap.querySelectorAll<HTMLElement>('[data-pane]')];
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', x = '') => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let tab = 'tutorials', chosen = 'drive', frame = 0;

  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  function play(canvas: HTMLCanvasElement, id: AnimId) {
    const c = canvas.getContext('2d')!, from = performance.now();
    if (still.matches) { drawAnim(c, id, STILL[id]); return; }
    const step = (now: number) => { drawAnim(c, id, Math.max(0, now - from) / 1000); frame = requestAnimationFrame(step); };
    step(from);
  }
  function tutorials() {
    stop();
    const all = topics(), list = $('hb-list'), art = $('hb-topic'), t = all.find((x) => x.id === chosen) ?? all[0];
    list.replaceChildren(); art.replaceChildren(); art.scrollTop = 0;
    let group = '';
    for (const x of all) {
      if (x.group !== group) list.append(mk('h3', '', (group = x.group)));
      const b = mk('button', x.anim ? 'anim' : '', x.title); b.setAttribute('aria-pressed', String(x.id === t.id)); if (x.anim) b.title = 'Has an animated example';
      b.onclick = () => { chosen = x.id; const top = list.scrollTop; tutorials(); list.scrollTop = top; };
      list.append(b);
    }
    art.append(mk('h3', '', t.title));
    if (t.anim) { const cv = mk('canvas'); cv.width = ANIM_W * 2; cv.height = ANIM_H * 2; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `Animated example: ${t.title}`); art.append(cv); play(cv, t.anim); }
    for (const p of t.text) art.append(mk('p', '', p));
  }
  function relationships() {
    const host = $('hb-ties'); host.replaceChildren();
    for (const g of knownTies(d.save())) {
      const sec = mk('section'); sec.append(mk('h3', '', g.title));
      if (!g.ties.length) sec.append(mk('p', 'dim', g.empty));
      const grid = mk('div', 'ties');
      for (const t of g.ties) {
        const card = mk('div', `tie ${t.tone}`), who = mk('div', 'who');
        who.append(mk('b', '', t.a), mk('i', '', '↔'), mk('b', '', t.b));
        card.append(who, mk('em', '', t.word), mk('p', '', t.note), mk('small', '', HOW[t.how])); grid.append(card);
      }
      sec.append(grid); host.append(sec);
    }
  }
  function show(next: string) {
    tab = next; stop();
    for (const b of tabs) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    for (const p of panes) p.hidden = p.dataset.pane !== tab;
    if (tab === 'tutorials') tutorials(); else if (tab === 'relationships') relationships(); else if (tab === 'game') paintPrefs();
  }
  const isOpen = () => !wrap.hidden;
  function open(at: string = tab) { if (!isOpen()) { wrap.hidden = false; d.opened(); } show(at); $('hb-x').focus(); }
  function close() { if (!isOpen()) return; stop(); wrap.hidden = true; (document.activeElement as HTMLElement | null)?.blur(); d.closed(); }
  for (const b of tabs) b.onclick = () => show(b.dataset.tab!);
  $('hb-x').onclick = close;
  wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
  const state = $('savestate'), mirror = () => ($('hb-state').textContent = state.textContent);
  new MutationObserver(mirror).observe(state, { childList: true, characterData: true, subtree: true }); mirror();
  // Registered before every other key handler: while the Handbook is open nothing else hears the keyboard. Buttons, tabbing and typing still work.
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) d.write(); return; }
    if (!isOpen()) return;
    e.stopImmediatePropagation();
    const typing = !!(e.target as HTMLElement).closest('textarea, input');
    if (e.code === 'Escape' || (e.code === 'KeyP' && !typing)) { e.preventDefault(); close(); }
  }, true);
  return { open, close, isOpen };
}
