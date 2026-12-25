/**
 * The Handbook: everything about the game that is not inside its world. Tutorials, the relationships the player knows about, controls, saving and settings.
 * The markup is in page.html; this opens and closes it, switches tabs, and fills the tutorials and relationships.
 */
import type { SaveGame } from '../core/types.ts';
import { knownTies, type How } from '../world/ties.ts';
import { rivalPage } from '../world/notebook.ts';
import { topics } from './tutorials.ts';
import { paintPrefs } from './prefs.ts';

export interface HandbookDeps { save(): SaveGame; write(): void; opened(): void; closed(): void; replay(): void; racing(): boolean; rivalFace(): HTMLCanvasElement | null }
const HOW: Record<How, string> = { public: 'Public knowledge', yours: 'You know first hand', rumour: 'Rumour' };

export function createHandbook(d: HandbookDeps) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const wrap = $('handbook'), tabs = [...wrap.querySelectorAll<HTMLButtonElement>('[data-tab]')], panes = [...wrap.querySelectorAll<HTMLElement>('[data-pane]')];
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', x = '') => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let tab = 'tutorials', chosen = 'drive';

  const stop = () => wrap.querySelector('video')?.pause();
  /** a muted loop; for people who ask for less motion it waits on its first picture with controls */
  function film(id: string, title: string) {
    const v = mk('video');
    v.muted = v.loop = v.playsInline = true; v.autoplay = !still.matches; v.controls = still.matches;
    v.poster = `clips/${id}.jpg`; v.src = `clips/${id}.webm`; v.setAttribute('aria-label', `Example from the game: ${title}`);
    return v;
  }
  function tutorials() {
    stop();
    const all = topics(), list = $('hb-list'), art = $('hb-topic'), t = all.find((x) => x.id === chosen) ?? all[0];
    list.replaceChildren(); art.replaceChildren(); art.scrollTop = 0;
    let group = '';
    for (const x of all) {
      if (x.group !== group) list.append(mk('h3', '', (group = x.group)));
      const b = mk('button', x.clip ? 'clip' : '', x.title); b.setAttribute('aria-pressed', String(x.id === t.id)); if (x.clip) b.title = 'Has a short clip';
      b.onclick = () => { chosen = x.id; const top = list.scrollTop; tutorials(); list.scrollTop = top; };
      list.append(b);
    }
    art.append(mk('h3', '', t.title));
    if (t.clip) art.append(film(t.clip, t.title));
    for (const p of t.text) art.append(mk('p', '', p));
  }
  function relationships() {
    const host = $('hb-ties'); host.replaceChildren();
    const r = rivalPage(d.save());
    if (r) {
      const sec = mk('section'), page = mk('div', 'rivalpage'), text = mk('div'), pic = d.rivalFace();
      sec.append(mk('h3', '', `Your rival: ${r.name}`)); if (pic) page.append(pic);
      for (const line of r.standing) text.append(mk('p', '', line));
      if (r.mechanic) text.append(mk('p', 'dim', `Your mechanic: “${r.mechanic}”`));
      if (r.last) text.append(mk('h4', '', 'The last thing they said to you'), mk('p', '', `“${r.last}”`));
      const list = mk('ul'); for (const m of r.memories) list.append(mk('li', '', m));
      text.append(mk('h4', '', 'What you remember'), list); page.append(text); sec.append(page); host.append(sec);
    }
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
    if (tab === 'tutorials') tutorials(); else if (tab === 'relationships') relationships(); else if (tab === 'game') { paintPrefs(); const b = $<HTMLButtonElement>('hb-intro'); b.disabled = d.racing(); b.textContent = b.disabled ? 'Opening race: not while you are racing' : 'Watch the opening race again'; }
  }
  const isOpen = () => !wrap.hidden;
  function open(at: string = tab) { if (!isOpen()) { wrap.hidden = false; d.opened(); } show(at); $('hb-x').focus(); }
  function close() { if (!isOpen()) return; stop(); wrap.hidden = true; (document.activeElement as HTMLElement | null)?.blur(); d.closed(); }
  for (const b of tabs) b.onclick = () => show(b.dataset.tab!);
  $('hb-x').onclick = close;
  $('hb-intro').onclick = () => { close(); d.replay(); };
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
