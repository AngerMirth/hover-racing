import { BEARDS, BODIES, BUILDS, EYE_COLOURS, HAIR_COLOURS, HAIR_STYLES, SKIN_TONES, type AvatarLook, type HairStyle } from '../art/people.ts';
import { OUTFITS } from '../art/habit.ts';
import type { Home } from '../art/home.ts';

/**
 * The character creator: a panel beside the home with the camera pulled in on the avatar. Hair style and colour, skin, eyes, frame and clothes; every change shows at once and is saved.
 * Drag on the scene (or the turn buttons) to see the character from the side and back.
 */
export interface CreatorDeps { home: Home; el: HTMLCanvasElement; root: HTMLElement; commit: (l: AvatarLook) => void; setOpen: (on: boolean) => void }
const HAIR_NAMES: Record<HairStyle, string> = { bald: 'Bald', crop: 'Crop', side: 'Side part', quiff: 'Quiff', long: 'Long', bob: 'Bob', pony: 'Ponytail', bun: 'Bun', curly: 'Curly', mohawk: 'Mohawk' };
/** the clothes on offer: the wardrobe's seven plus a few more (jacket colour, trousers colour) */
export const OUTFIT_CHOICES: [string, string][] = [...OUTFITS, ['#c4613a', '#5a2e1c'], ['#2f8f8a', '#1c4a48'], ['#d96a9a', '#6a2f4a'], ['#8a9a4a', '#464f26'], ['#e0c24a', '#3a3a46']];

export function createCreator(o: CreatorDeps) {
  const { home, el, root } = o; let on = false;
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', text = '') => { const e = document.createElement(t); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const cur = () => home.look();
  const set = (p: Partial<AvatarLook>) => { const l = { ...cur(), ...p }; home.setLook(l); o.commit(l); draw(); };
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
    const cl = mk('div', 'dc-row'); for (const [a, b] of OUTFIT_CHOICES) cl.append(swatch(a, b, 'Outfit', l.suit === a && l.suitD === b, () => set({ suit: a, suitD: b }))); sect('Clothes', cl);
  }
  const body = () => { root.replaceChildren(); const list = mk('div'); list.id = 'cr-list'; const foot = mk('div'); foot.id = 'cr-foot';
    const L = mk('button', '', '\u25C2 Turn'), R = mk('button', '', 'Turn \u25B8'), rnd = mk('button', '', 'Random'), done = mk('button', 'cr-done', 'Done'); L.onclick = () => home.turn(-0.7); R.onclick = () => home.turn(0.7); done.onclick = () => close();
    rnd.onclick = () => { const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)], [s, d] = pick(OUTFIT_CHOICES); set({ hair: pick(HAIR_STYLES), hairColour: pick(HAIR_COLOURS).hair, skin: pick(SKIN_TONES).skin, iris: pick(EYE_COLOURS).iris, body: pick(BODIES).id, build: pick(BUILDS).id, beard: pick(BEARDS).id, suit: s, suitD: d }); };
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
