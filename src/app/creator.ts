import { HELMET_STATES } from '../art/helmet.ts';
import { BEARDS, BODIES, BUILDS, EYE_COLOURS, HAIR_COLOURS, HAIR_STYLES, SKIN_TONES, type AvatarLook, type HairStyle } from '../art/people.ts';
import { GARMENTS, OUTFITS_PRESET, PALS, MECH, STYLES, STYLE_NAME, inSlot, outfitsFor, wearFor, parseRef, randomWear, type Sex, type Slot, type Style, type Wear } from '../art/wardrobe.ts';
import type { Home } from '../art/home.ts';

/**
 * The character creator: a panel beside the home with the camera pulled in on the avatar. Hair style and colour, skin, eyes, frame and clothes; every change shows at once and is saved.
 * Drag on the scene (or the turn buttons) to see the character from the side and back.
 */
export interface CreatorDeps { home: Home; el: HTMLCanvasElement; root: HTMLElement; commit: (l: AvatarLook) => void; setOpen: (on: boolean) => void }
const HAIR_NAMES: Record<HairStyle, string> = { bald: 'Bald', crop: 'Crop', side: 'Side part', quiff: 'Quiff', long: 'Long', bob: 'Bob', pony: 'Ponytail', bun: 'Bun', curly: 'Curly', mohawk: 'Mohawk' };
const SLOT_NAME: Record<Slot, string> = { top: 'Top', outer: 'Jacket or coat', bottom: 'Trousers and skirts', shoes: 'Shoes', extra: 'Extras' };
let filter: Style | 'all' = 'all';

export function createCreator(o: CreatorDeps) {
  const { home, el, root } = o; let on = false;
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', text = '') => { const e = document.createElement(t); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const cur = () => home.look();
  const sexOf = (l: AvatarLook): Sex => (BODIES.find((b) => b.id === l.body)?.build.sex === 'f' ? 'f' : 'm');
  const set = (p: Partial<AvatarLook>) => { const l = { ...cur(), ...p }; l.wear = wearFor(l.wear, sexOf(l)); home.setLook(l); o.commit(l); draw(); };
  const swatch = (c1: string, c2: string, name: string, active: boolean, f: () => void) => { const b = mk('button', 'dc-sw' + (active ? ' on' : '')); b.style.background = `linear-gradient(135deg, ${c1} 55%, ${c2} 55%)`; b.title = name; b.setAttribute('aria-label', name); b.onclick = f; return b; };
  function draw() {
    const l = cur(), list = root.querySelector('#cr-list') as HTMLElement; list.replaceChildren();
    const sect = (title: string, ...kids: HTMLElement[]) => { list.append(mk('h4', '', title)); for (const k of kids) list.append(k); };
    const hair = mk('div', 'cr-grid'); for (const h of HAIR_STYLES) { const b = mk('button', 'cr-chip' + (l.hair === h ? ' on' : ''), HAIR_NAMES[h]); b.onclick = () => set({ hair: h }); hair.append(b); } sect('Hair', hair);
    const hc = mk('div', 'dc-row'); for (const c of HAIR_COLOURS) hc.append(swatch(c.hair, c.hair, c.name, l.hairColour === c.hair, () => set({ hairColour: c.hair }))); sect('Hair colour', hc);
    const sk = mk('div', 'dc-row'); for (const c of SKIN_TONES) sk.append(swatch(c.skin, c.skin, c.name, l.skin === c.skin, () => set({ skin: c.skin }))); sect('Skin', sk);
    const ey = mk('div', 'dc-row'); for (const c of EYE_COLOURS) ey.append(swatch(c.iris, c.iris, c.name, l.iris === c.iris, () => set({ iris: c.iris }))); sect('Eyes', ey);
    const body = mk('div', 'cr-grid two'); for (const b of BODIES) { const c = mk('button', 'cr-chip' + (l.body === b.id ? ' on' : ''), b.name); c.onclick = () => set({ body: b.id }); body.append(c); } sect('Body', body);
    const bd = mk('div', 'cr-grid'); for (const b of BUILDS) { const c = mk('button', 'cr-chip' + (l.build === b.id ? ' on' : ''), b.name); c.onclick = () => set({ build: b.id }); bd.append(c); } sect('Build', bd);
    const fh = mk('div', 'cr-grid'); for (const b of BEARDS) { const c = mk('button', 'cr-chip' + (l.beard === b.id ? ' on' : ''), b.name); c.onclick = () => set({ beard: b.id }); fh.append(c); } sect('Facial hair', fh);
    if (l.wear.top.startsWith('race-top')) { const hm = mk('div', 'cr-grid'); for (const h of HELMET_STATES) { const c = mk('button', 'cr-chip' + ((l.helmet ?? 'arm') === h.id ? ' on' : ''), h.name); c.onclick = () => set({ helmet: h.id }); hm.append(c); } sect('Helmet', hm); }
    // clothes: ready-made outfits first, then each piece of the outfit with its own colourway
    const fl = mk('div', 'cr-grid'); for (const f of ['all', ...STYLES] as const) { const c = mk('button', 'cr-chip' + (filter === f ? ' on' : ''), f === 'all' ? 'All' : STYLE_NAME[f]); c.onclick = () => { filter = f; draw(); }; fl.append(c); } sect('Clothes style', fl);
    const ready = mk('div', 'cr-grid'); const key = (w: Wear) => JSON.stringify(w);
    const mine = outfitsFor(sexOf(l)); for (const o of mine) { if (filter !== 'all' && o.style !== filter) continue; const c = mk('button', 'cr-chip' + (key(l.wear) === key(o.wear) ? ' on' : ''), o.name); c.onclick = () => set({ wear: o.wear }); ready.append(c); } sect(`Ready-made outfits (${mine.filter((o) => filter === 'all' || o.style === filter).length})`, ready);
    for (const slot of ['top', 'outer', 'bottom', 'shoes', 'extra'] as Slot[]) {
      const all = inSlot(slot, sexOf(l)), list2 = all.filter((g) => filter === 'all' || g.style === filter), cur2 = parseRef(l.wear[slot], slot), optional = slot === 'outer' || slot === 'extra';
      const names = optional ? [null, ...list2] : list2, idx = Math.max(0, names.findIndex((g) => (g ? g.id : '') === (cur2?.g.id ?? '')));
      const step = (d: number) => { if (!names.length) return; const g = names[(idx + d + names.length) % names.length], pid = cur2?.p.id ?? l.wear.top.split('.')[1] ?? 'navy'; set({ wear: { ...l.wear, [slot]: g ? `${g.id}.${pid}` : '' } }); };
      const row = mk('div', 'cr-step'), prev = mk('button', 'cr-chip', '\u25C2'), next = mk('button', 'cr-chip', '\u25B8'), name = mk('span', '', cur2 ? cur2.g.name : 'None');
      prev.onclick = () => step(-1); next.onclick = () => step(1); row.append(prev, name, next);
      const sw = mk('div', 'dc-row'); if (cur2) for (const p of [MECH, ...PALS]) sw.append(swatch(p.a, p.c, p.name, cur2.p.id === p.id, () => set({ wear: { ...l.wear, [slot]: `${cur2.g.id}.${p.id}` } })));
      sect(`${SLOT_NAME[slot]} (${all.length})`, row, ...(cur2 ? [sw] : []));
    }
  }
  const body = () => { root.replaceChildren(); const list = mk('div'); list.id = 'cr-list'; const foot = mk('div'); foot.id = 'cr-foot';
    const L = mk('button', '', '\u25C2 Turn'), R = mk('button', '', 'Turn \u25B8'), rnd = mk('button', '', 'Random'), done = mk('button', 'cr-done', 'Done'); L.onclick = () => home.turn(-0.7); R.onclick = () => home.turn(0.7); done.onclick = () => close();
    rnd.onclick = () => { const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)], bodyPick = pick(BODIES), w = randomWear(Math.random, bodyPick.build.sex === 'f' ? 'f' : 'm'); set({ wear: w, hair: pick(HAIR_STYLES), hairColour: pick(HAIR_COLOURS).hair, skin: pick(SKIN_TONES).skin, iris: pick(EYE_COLOURS).iris, body: bodyPick.id, build: pick(BUILDS).id, beard: pick(BEARDS).id }); };
    const head = mk('div'); head.id = 'cr-head'; head.append(mk('b', '', 'Character'), mk('span', '', 'Drag the scene to turn them'));
    foot.append(L, R, rnd, done); root.append(head, list, foot); draw(); };
  function open() { if (on) return; on = true; root.hidden = false; o.setOpen(true); home.creator(true); body(); }
  function close() { if (!on) return; on = false; root.hidden = true; home.creator(false); o.setOpen(false); }
  // dragging the scene turns the character
  let drag: { x: number } | null = null;
  el.addEventListener('pointerdown', (e) => { if (on) drag = { x: e.clientX }; }); addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointermove', (e) => { if (!on || !drag) return; home.turn((e.clientX - drag.x) * 0.012); drag.x = e.clientX; });
  return { open, close, active: () => on, width: () => (on ? root.getBoundingClientRect().width : 0), key(code: string) { if (!on) return false; if (code === 'Escape') { close(); return true; } if (code === 'ArrowLeft') { home.turn(-0.3); return true; } if (code === 'ArrowRight') { home.turn(0.3); return true; } return false; } };
}
export type Creator = ReturnType<typeof createCreator>;
