import type * as THREE from 'three';
import { COLOURS, FLOORS, GROUPS, ITEMS, QUALITY, WALLS, bounds, def, type ItemDef } from '../home/catalogue.ts';
import { PLANS } from '../home/plans.ts';
import { canPlaceFloor, defaultHome, snapFloor, snapWall, type HomeSave, type Hung, type Placed } from '../home/grid.ts';
import type { Home, Target } from '../art/home.ts';

/**
 * The decorating screen: pick something from the catalogue, move the cursor over the flat (a green or red copy shows where it would go), click to place it. Click a piece to select it:
 * recolour, rotate, pick it up to move it, or remove it. Everything is committed to the layout through `commit`, which saves it and rebuilds the room.
 */
export interface DecorDeps { home: Home; switchHome: (flat: string) => void; el: HTMLCanvasElement; camera: THREE.PerspectiveCamera; layout: () => HomeSave; commit: (l: HomeSave) => void; root: HTMLElement; setOpen: (on: boolean) => void }
type Carry = { id: string; colour: number; rot: number; flip: boolean; from: number };   // from: index of the piece being moved, or -1 for a new one
const clone = (l: HomeSave): HomeSave => JSON.parse(JSON.stringify(l));

export function createDecor(o: DecorDeps) {
  const { home, el, root } = o, $ = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
  let on = false, group = GROUPS[0].id as string, carry: Carry | null = null, sel: Target | null = null, armed = '';
  const lastColour: Record<string, number> = {};
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', text = '') => { const e = document.createElement(t); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const colourOf = (d: ItemDef) => lastColour[d.tint] ?? 0;
  const swatch = (cw: { c1: string; c2: string; name: string }, active: boolean, f: () => void) => { const b = mk('button', 'dc-sw' + (active ? ' on' : '')); b.style.background = `linear-gradient(135deg, ${cw.c1} 58%, ${cw.c2} 58%)`; b.title = cw.name; b.setAttribute('aria-label', cw.name); b.onclick = () => { f(); b.blur(); }; return b; };
  const footprint = (d: ItemDef) => { const { w, d: dd } = bounds(d), g = mk('span', 'dc-fp'); const rows = Math.max(1, dd); g.style.gridTemplateColumns = `repeat(${w}, 9px)`; g.style.gridTemplateRows = `repeat(${rows}, 9px)`; if (d.layer === 'wall') for (let u = 0; u < w; u++) g.append(mk('i', 'wall')); else for (let v = 0; v < rows; v++) for (let u = 0; u < w; u++) g.append(mk('i', d.cells.some((c) => c[0] === u && c[1] === v) ? 'on' : '')); return g; };

  function draw() {
    const l = o.layout(), tabs = $('#dc-tabs'), list = $('#dc-list'), box = $('#dc-sel'), foot = $('#dc-foot');
    tabs.replaceChildren(); for (const g of [...GROUPS, { id: 'room', name: 'Room' }]) { const b = mk('button', g.id === group ? 'on' : '', g.name); b.onclick = () => { group = g.id; if (carry) cancel(false); draw(); b.blur(); }; tabs.append(b); }
    list.replaceChildren();
    if (group === 'room') {
      list.append(mk('h4', '', 'Home')); for (const p of PLANS) { const b = mk('button', 'dc-home' + (l.flat === p.id ? ' on' : '')); b.append(mk('b', '', p.name), mk('span', '', p.blurb)); b.onclick = () => { if (l.flat !== p.id) { cancel(false); select(null, false); o.switchHome(p.id); } draw(); b.blur(); }; list.append(b); }
      list.append(mk('h4', '', 'Floor')); const fs = mk('div', 'dc-row'); FLOORS.forEach((f, i) => fs.append(swatch({ c1: f.c1, c2: f.c2, name: f.name }, l.style.floor === i, () => { const n = clone(l); n.style.floor = i; o.commit(n); draw(); }))); list.append(fs);
      list.append(mk('h4', '', 'Walls')); const ws = mk('div', 'dc-row'); WALLS.forEach((w, i) => ws.append(swatch({ c1: w.c, c2: w.c, name: w.name }, l.style.wall === i, () => { const n = clone(l); n.style.wall = i; o.commit(n); draw(); }))); list.append(ws);
      const reset = mk('button', 'dc-wide', armed === 'reset' ? 'Tap again to reset the furniture' : 'Reset to the home\'s own furniture'), clear = mk('button', 'dc-wide', armed === 'clear' ? 'Tap again to empty the home' : 'Empty the home');
      const arm = (k: string, f: () => void) => () => { if (armed === k) { armed = ''; f(); } else { armed = k; setTimeout(() => { if (armed === k) { armed = ''; draw(); } }, 3000); } draw(); };
      reset.onclick = arm('reset', () => { o.commit(defaultHome(l.flat)); select(null); draw(); }); clear.onclick = arm('clear', () => { const n = clone(l); n.floor = []; n.wall = []; o.commit(n); select(null); draw(); }); list.append(reset, clear);
    } else { let kind = ''; for (const d of ITEMS.filter((i) => i.group === group)) {
      if (d.kind !== kind) { kind = d.kind; list.append(mk('h4', 'dc-kind', kind)); }
      const b = mk('button', 'dc-card' + (carry && carry.from < 0 && carry.id === d.id ? ' on' : '')); b.append(footprint(d), mk('span', 'dc-name', d.name), mk('span', 'dc-q q' + d.q, QUALITY[d.q])); b.onclick = () => { carry = { id: d.id, colour: colourOf(d), rot: 0, flip: false, from: -1 }; select(null, false); draw(); b.blur(); }; list.append(b);
    } }
    // what is in hand or selected
    box.replaceChildren(); const cur = carry ? { d: def(carry.id)!, colour: carry.colour } : sel ? (() => { const p = sel.kind === 'floor' ? l.floor[sel.index] : l.wall[sel.index]; return p ? { d: def(p.id)!, colour: p.colour } : null; })() : null;
    if (cur && cur.d) {
      box.append(mk('h4', '', (carry ? (carry.from < 0 ? 'Placing: ' : 'Moving: ') : '') + cur.d.name)); const row = mk('div', 'dc-row');
      COLOURS[cur.d.tint].forEach((c, i) => row.append(swatch(c, cur.colour === i, () => setColour(i)))); box.append(row);
      const acts = mk('div', 'dc-row'), act = (t: string, f: () => void, cls = '') => { const b = mk('button', cls, t); b.onclick = () => { f(); b.blur(); }; acts.append(b); };
      if (cur.d.layer !== 'wall') { act('Rotate (R)', rotate); act('Mirror (F)', mirror); }
      if (carry) act('Cancel', () => cancel(true)); else { act('Move', () => { if (sel) pickUp(sel); }); act('Remove (Del)', remove, 'dc-del'); }
      box.append(acts);
    }
    foot.textContent = carry ? 'Click in the home to place it. R rotates, F mirrors. Right-click or Esc to put it away.' : sel ? 'Esc to deselect.' : group === 'room' ? 'Homes, floors and walls change straight away.' : 'Pick something, or click a piece in the home to change it.';
  }
  function setColour(i: number) {
    const d = carry ? def(carry.id) : null; if (carry && d) { carry.colour = i; lastColour[d.tint] = i; draw(); return; }
    if (!sel) return; const n = clone(o.layout()), p = sel.kind === 'floor' ? n.floor[sel.index] : n.wall[sel.index]; if (!p) return; p.colour = i; const dd = def(p.id); if (dd) lastColour[dd.tint] = i; o.commit(n); select(sel); draw();
  }
  function select(t: Target | null, redraw = true) { sel = t; home.select(t); if (carry && t) cancel(false); if (redraw) draw(); }
  function cancel(redraw: boolean) { carry = null; home.ghost(null, true); if (redraw) draw(); }
  function pickUp(t: Target) { const l = o.layout(), p = t.kind === 'floor' ? l.floor[t.index] : null, h = t.kind === 'wall' ? l.wall[t.index] : null; const id = (p ?? h)?.id; if (!id) return; carry = { id, colour: (p ?? h)!.colour, rot: p ? p.rot : 0, flip: !!p?.flip, from: t.index }; sel = null; home.select(null); draw(); }
  function remove() { if (!sel) return; const n = clone(o.layout()); if (sel.kind === 'floor') n.floor.splice(sel.index, 1); else n.wall.splice(sel.index, 1); o.commit(n); select(null); }
  function rotate() {
    if (carry) { carry.rot = (carry.rot + 1) % 4; ghostNow(); return; }
    if (!sel || sel.kind !== 'floor') return; const l = o.layout(), p = l.floor[sel.index]; if (!p) return;
    for (let k = 1; k < 4; k++) { const q: Placed = { ...p, rot: ((p.rot + k) % 4) as 0 | 1 | 2 | 3 }; if (canPlaceFloor(l, q, sel.index).ok) { const n = clone(l); n.floor[sel.index] = q; o.commit(n); select(sel); return; } }
  }
  function mirror() {
    if (carry) { if (def(carry.id)?.layer !== 'wall') { carry.flip = !carry.flip; ghostNow(); } return; }
    if (!sel || sel.kind !== 'floor') return; const l = o.layout(), p = l.floor[sel.index]; if (!p) return;
    const q: Placed = { ...p, flip: p.flip ? undefined : true }; if (!q.flip) delete q.flip;
    if (canPlaceFloor(l, q, sel.index).ok) { const n = clone(l); n.floor[sel.index] = q; o.commit(n); select(sel); }
  }
  let mouse: { nx: number; ny: number } | null = null, spot: { floor?: Placed; wall?: Hung; ok: boolean } | null = null;
  function ghostNow() {
    spot = null; if (!carry || !mouse) { home.ghost(null, true); return; }
    const d = def(carry.id)!, l = o.layout(), ign = carry.from;
    if (d.layer === 'wall') { const w = home.wallAt(o.camera, mouse.nx, mouse.ny); if (!w) { home.ghost(null, true); return; } const s = snapWall(l, carry.id, carry.colour, w.run, w.at, ign); spot = { wall: s.h, ok: s.ok }; }
    else { const c = home.cellAt(o.camera, mouse.nx, mouse.ny); if (!c) { home.ghost(null, true); return; } const s = snapFloor(l, carry.id, carry.colour, carry.rot, carry.flip, c.fx, c.fz, ign); spot = { floor: s.p, ok: s.ok }; }
    home.ghost(spot, spot.ok);
  }
  const ndc = (e: MouseEvent) => { const b = el.getBoundingClientRect(); return { nx: ((e.clientX - b.left) / b.width) * 2 - 1, ny: -((e.clientY - b.top) / b.height) * 2 + 1 }; };
  el.addEventListener('pointermove', (e) => { if (!on) return; mouse = ndc(e); if (carry) ghostNow(); else el.style.cursor = home.pickAt(o.camera, mouse.nx, mouse.ny) ? 'pointer' : ''; });
  el.addEventListener('click', (e) => {
    if (!on) return; mouse = ndc(e);
    if (carry) {
      ghostNow(); if (!spot || !spot.ok) return; const n = clone(o.layout()), c = carry, d = def(c.id)!;
      if (spot.floor) { const p = spot.floor; if (c.from >= 0) n.floor[c.from] = p; else n.floor.push(p); } else if (spot.wall) { const h = spot.wall; if (c.from >= 0) n.wall[c.from] = h; else n.wall.push(h); }
      o.commit(n); lastColour[d.tint] = c.colour;
      if (c.from >= 0) { const kind = spot.floor ? 'floor' : 'wall'; cancel(false); select({ kind, index: c.from }); } else { ghostNow(); draw(); }
      return;
    }
    select(home.pickAt(o.camera, mouse.nx, mouse.ny));
  });
  el.addEventListener('contextmenu', (e) => { if (!on) return; e.preventDefault(); if (carry) cancel(true); else select(null); });
  // the layout may be replaced from outside (a loaded save): drop anything in hand
  return {
    active: () => on,
    open() { on = true; group = GROUPS[0].id; carry = null; sel = null; mouse = null; root.hidden = false; home.setDecorating(true); o.setOpen(true); draw(); },
    close() { on = false; carry = null; sel = null; root.hidden = true; home.ghost(null, true); home.setDecorating(false); o.setOpen(false); el.style.cursor = ''; },
    /** a key press while decorating; true when handled */
    key(code: string) {
      if (!on) return false;
      if (code === 'Escape') { if (carry) cancel(true); else if (sel) select(null); else this.close(); return true; }
      if (code === 'KeyR') { rotate(); return true; } if (code === 'KeyF') { mirror(); return true; } if (code === 'Delete' || code === 'Backspace') { if (!carry) remove(); return true; }
      return false;
    },
    width: () => (on ? root.offsetWidth : 0),
  };
}
export type Decor = ReturnType<typeof createDecor>;
