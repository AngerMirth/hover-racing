/**
 * The start of a new career: who is driving, and who the rival is (their name, and one of a few rival-looking faces that can then be changed).
 * The two stand side by side in a small scene of their own, drawn on the game's canvas; the panel beside them changes whichever one is being made.
 */
import { HELMET_STATES } from '../art/helmet.ts';
import * as THREE from 'three';
import { BEARDS, BODIES, BUILDS, DEFAULT_LOOK, EYE_COLOURS, HAIR_COLOURS, HAIR_STYLES, SKIN_TONES, frameOf, type AvatarLook, type HairStyle } from '../art/people.ts';
import { OUTFITS_PRESET, wearFor, type Wear } from '../art/wardrobe.ts';
import { createPerson, type Person } from '../art/person.ts';
import { syncOutline, toon } from '../art/toon.ts';
import type { Cast } from './story.ts';

const HAIR_NAMES: Record<HairStyle, string> = { bald: 'Bald', crop: 'Crop', side: 'Side part', quiff: 'Quiff', long: 'Long', bob: 'Bob', pony: 'Ponytail', bun: 'Bun', curly: 'Curly', mohawk: 'Mohawk' };
const SUITS = OUTFITS_PRESET.filter((o) => o.name.startsWith('Race suit'));
export const suitNamed = (name: string): Wear => (SUITS.find((o) => o.name.endsWith(name)) ?? SUITS[0]).wear;
const look = (p: Partial<AvatarLook>, suit: string): AvatarLook => ({ ...DEFAULT_LOOK, ...p, wear: suitNamed(suit) });
const hairOf = (n: string) => HAIR_COLOURS.find((c) => c.name === n)!.hair, skinOf = (n: string) => SKIN_TONES.find((c) => c.name === n)!.skin, eyeOf = (n: string) => EYE_COLOURS.find((c) => c.name === n)!.iris;

export const RIVALS: { tag: string; name: string; look: AvatarLook }[] = [
  { tag: 'The golden child', name: 'Dex Harlan', look: look({ body: 'male', build: 'slight', hair: 'quiff', hairColour: hairOf('Black'), skin: skinOf('Fair'), iris: eyeOf('Blue') }, 'graphite') },
  { tag: 'The hothead', name: 'Remy Vance', look: look({ body: 'female', build: 'average', hair: 'pony', hairColour: hairOf('Auburn'), skin: skinOf('Light'), iris: eyeOf('Green') }, 'red') },
  { tag: 'The bruiser', name: 'Brock Teller', look: look({ body: 'male', build: 'sturdy', hair: 'mohawk', hairColour: hairOf('Chestnut'), beard: 'stubble', skin: skinOf('Olive'), iris: eyeOf('Brown') }, 'lime') },
  { tag: 'The ice queen', name: 'Nova Kline', look: look({ body: 'female', build: 'slight', hair: 'bob', hairColour: hairOf('Silver'), skin: skinOf('Porcelain'), iris: eyeOf('Grey') }, 'violet') },
];
export const PLAYER_NAME = 'Alex Ryder';
export const playerStart = (): AvatarLook => look({ hair: 'side', hairColour: hairOf('Brown'), skin: skinOf('Tan') }, 'gold');
/** the old man at the fence: a retired-looking somebody, not yet known to be anyone */
export const OWNER_LOOK: AvatarLook = { ...DEFAULT_LOOK, body: 'male', build: 'sturdy', hair: 'bald', hairColour: hairOf('Silver'), beard: 'full', skin: skinOf('Tan'), iris: eyeOf('Grey'), suit: '#4a5262', suitD: '#2c3240', wear: { top: 'crew-polo.charcoal', outer: 'paddock-coat.black', bottom: 'chinos.charcoal', shoes: 'boot.black', extra: '' } };

export interface SetupResult { player: Cast; rival: Cast; skip: boolean }
export interface SetupDeps { root: HTMLElement; renderer: THREE.WebGLRenderer; environment: THREE.Texture | null; el: HTMLCanvasElement; done(r: SetupResult): void }

export function createSetup(o: SetupDeps) {
  const { root, renderer, el } = o;
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', text = '') => { const e = document.createElement(t); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  let on = false, step: 0 | 1 = 0, custom = false, preset = 0, t = 0, camX = 0;
  const who: [Cast, Cast] = [{ name: '', look: playerStart() }, { name: '', look: { ...RIVALS[0].look } }];

  // ---- the little scene the two stand in
  let scene: THREE.Scene | null = null; const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60); let figs: Person[] = [];
  const PX = [-0.85, 0.85];
  function build() {
    scene = new THREE.Scene(); scene.background = new THREE.Color('#141a28'); scene.environment = o.environment; scene.fog = new THREE.Fog('#141a28', 9, 20);
    const sun = new THREE.DirectionalLight('#fff1da', 2.1); sun.position.set(2.5, 5, 4); const back = new THREE.DirectionalLight('#8fb4ff', 1.1); back.position.set(-4, 3, -3);
    scene.add(sun, back, new THREE.HemisphereLight('#cfe0ff', '#4a3a2a', 0.8));
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), toon({ color: '#2a3146', spec: 0 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    for (const [i, c] of ['#e2a336', '#f0584a'].entries()) { const r = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.5, 48), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); r.rotation.x = -Math.PI / 2; r.position.set(PX[i], 0.005, 0); scene.add(r); }
    figs = who.map((w, i) => { const p = createPerson({ hair: w.look.hair, gear: false }); p.group.position.x = PX[i]; p.group.rotation.y = i ? -0.2 : 0.2; scene!.add(p.group); return p; });
    figs.forEach((_, i) => apply(i as 0 | 1));
  }
  function apply(i: 0 | 1) {
    const l = who[i].look, p = figs[i];
    p.setBuild(frameOf(l)); p.restyle({ hair: l.hair, hairColour: l.hairColour, beard: l.beard, skin: l.skin, iris: l.iris, helmet: l.helmet ?? 'arm' }); p.recolour(l.suit, l.suitD); p.dress(l.wear);
  }
  function set(p: Partial<AvatarLook>) {
    const l = { ...who[step].look, ...p }; l.wear = wearFor(l.wear, BODIES.find((b) => b.id === l.body)?.build.sex === 'f' ? 'f' : 'm'); who[step].look = l; apply(step); draw();
  }

  // ---- the panel
  function options(into: HTMLElement) {
    const l = who[step].look;
    const sect = (title: string, box: HTMLElement) => { into.append(mk('h4', '', title), box); };
    const chips = (cls: string, list: { label: string; on: boolean; f: () => void }[]) => { const g = mk('div', cls); for (const c of list) { const b = mk('button', 'cr-chip' + (c.on ? ' on' : ''), c.label); b.type = 'button'; b.setAttribute('aria-pressed', String(c.on)); b.onclick = c.f; g.append(b); } return g; };
    const swatches = (list: { name: string; c: string; on: boolean; f: () => void }[]) => { const g = mk('div', 'dc-row'); for (const s of list) { const b = mk('button', 'dc-sw' + (s.on ? ' on' : '')); b.type = 'button'; b.style.background = s.c; b.title = s.name; b.setAttribute('aria-label', s.name); b.setAttribute('aria-pressed', String(s.on)); b.onclick = s.f; g.append(b); } return g; };
    sect('Race suit', swatches(SUITS.map((s) => ({ name: s.name.replace('Race suit, ', ''), c: ({ red: '#c8383a', blue: '#2a5ab8', lime: '#8fbf2a', gold: '#d9a320', violet: '#5b3fb0', graphite: '#2e323c', emerald: '#1f8a5a' } as Record<string, string>)[s.name.replace('Race suit, ', '')] ?? '#888', on: l.wear.top === s.wear.top, f: () => set({ wear: s.wear }) }))));
    if (l.wear.top.startsWith('race-top')) sect('Helmet', chips('cr-grid', HELMET_STATES.map((h) => ({ label: h.name, on: (l.helmet ?? 'arm') === h.id, f: () => set({ helmet: h.id }) }))));
    sect('Body', chips('cr-grid two', BODIES.map((b) => ({ label: b.name, on: l.body === b.id, f: () => set({ body: b.id }) }))));
    sect('Build', chips('cr-grid', BUILDS.map((b) => ({ label: b.name, on: l.build === b.id, f: () => set({ build: b.id }) }))));
    sect('Skin', swatches(SKIN_TONES.map((c) => ({ name: c.name, c: c.skin, on: l.skin === c.skin, f: () => set({ skin: c.skin }) }))));
    sect('Hair', chips('cr-grid', HAIR_STYLES.map((h) => ({ label: HAIR_NAMES[h], on: l.hair === h, f: () => set({ hair: h }) }))));
    sect('Hair colour', swatches(HAIR_COLOURS.map((c) => ({ name: c.name, c: c.hair, on: l.hairColour === c.hair, f: () => set({ hairColour: c.hair }) }))));
    sect('Eyes', swatches(EYE_COLOURS.map((c) => ({ name: c.name, c: c.iris, on: l.iris === c.iris, f: () => set({ iris: c.iris }) }))));
    sect('Facial hair', chips('cr-grid', BEARDS.map((b) => ({ label: b.name, on: l.beard === b.id, f: () => set({ beard: b.id }) }))));
  }
  function draw() {
    const scroll = root.querySelector('.nc-body')?.scrollTop ?? 0, focused = (document.activeElement as HTMLElement | null)?.id;
    const panel = mk('form', 'nc-panel'); panel.onsubmit = (e) => { e.preventDefault(); next(); };
    const head = mk('header'); head.append(mk('small', '', `New career  \u00B7  ${step + 1} of 2`), mk('h2', '', step ? 'Your rival' : 'Your driver'));
    head.append(mk('p', '', step ? 'You\u2019ve been racing each other since you were kids. Who are they?' : 'Twenty-ish, a cheap car you keep spotless, and a long way from the big leagues.'));
    const body = mk('div', 'nc-body');
    const lab = mk('label', 'nc-name'); lab.append(mk('span', '', step ? 'Their name' : 'Your name'));
    const input = mk('input'); input.id = 'nc-input'; input.type = 'text'; input.maxLength = 22; input.autocomplete = 'off'; input.spellcheck = false; input.value = who[step].name; input.placeholder = step ? RIVALS[preset].name : PLAYER_NAME; input.oninput = () => { who[step].name = input.value; }; lab.append(input); body.append(lab);
    if (step) {
      const grid = mk('div', 'nc-presets');
      RIVALS.forEach((r, i) => { const b = mk('button', 'nc-preset' + (i === preset ? ' on' : '')); b.type = 'button'; b.setAttribute('aria-pressed', String(i === preset)); b.append(mk('b', '', r.tag), mk('span', '', r.name)); b.onclick = () => { preset = i; who[1].look = { ...r.look }; apply(1); draw(); }; grid.append(b); });
      const change = mk('button', 'nc-change', custom ? 'Hide the details' : 'Change their look'); change.type = 'button'; change.onclick = () => { custom = !custom; draw(); };
      body.append(mk('h4', '', 'Pick a face'), grid, change);
      if (custom) options(body);
    } else options(body);
    const foot = mk('footer'), back = mk('button', '', 'Back'), go = mk('button', 'primary', step ? 'To the race' : 'Next: your rival'), skip = mk('button', 'nc-skip', 'Skip the opening race');
    back.type = 'button'; back.hidden = !step; back.onclick = () => { step = 0; draw(); }; go.type = 'submit'; skip.type = 'button'; skip.onclick = () => finish(true);
    foot.append(back, go, skip); panel.append(head, body, foot); root.replaceChildren(stage, panel);
    body.scrollTop = scroll; if (focused === 'nc-input') input.focus({ preventScroll: true });
  }
  const stage = mk('div', 'nc-stage');
  function next() { if (!step) { step = 1; custom = false; draw(); root.querySelector('.nc-body')!.scrollTop = 0; } else finish(false); }
  function finish(skip: boolean) {
    if (!on) return; const player: Cast = { name: who[0].name.trim() || PLAYER_NAME, look: who[0].look }, rival: Cast = { name: who[1].name.trim() || RIVALS[preset].name, look: who[1].look };
    close(); o.done({ player, rival, skip });
  }
  function open() {
    on = true; step = 0; custom = false; preset = 0; t = 0; camX = PX[0]; who[0] = { name: '', look: playerStart() }; who[1] = { name: '', look: { ...RIVALS[0].look } };
    root.hidden = false; stage.replaceChildren(el); build(); draw();
  }
  function close() {
    if (!on) return; on = false; root.hidden = true;
    scene?.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); }); for (const f of figs) f.group.removeFromParent(); scene = null; figs = [];
  }
  let lastW = 0, lastH = 0;
  return {
    open, close, active: () => on,
    frame(dt: number) {
      if (!scene) return; t += dt;
      const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
      const ratio = Math.min(devicePixelRatio, 2);
      if (w !== lastW || h !== lastH || el.width !== Math.floor(w * ratio) || el.height !== Math.floor(h * ratio)) { lastW = w; lastH = h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); syncOutline(renderer); }
      camX += (PX[step] * 0.75 - camX) * Math.min(1, 5 * dt);
      camera.aspect = w / h; camera.fov = 30; const d = Math.max(4.6, 2.7 / (Math.tan((15 * Math.PI) / 180) * 2 * camera.aspect));
      camera.position.set(camX, 1.25, d); camera.lookAt(camX, 0.95, 0); camera.updateProjectionMatrix();
      figs.forEach((p, i) => {
        const mine = i === step, gaze = new THREE.Vector3(camera.position.x, 1.6, camera.position.z);
        const holding = (who[i].look.helmet ?? 'arm') === 'arm' && who[i].look.wear.top.startsWith('race-top'); // (arms can't be folded round a helmet)
        p.animate({ t: t + i * 7, dt, seed: 2 + i, speed: 0, phase: 0, lean: 0, armL: { kind: i && !mine && !holding ? 'cross' : 'rest' }, armR: { kind: i && !holding ? (mine ? 'hip' : 'cross') : 'rest' }, look: mine ? gaze : new THREE.Vector3(PX[1 - i], 1.6, 0.6), mood: i ? 'unimpressed' : 'focused', blink: ((t + i * 1.7) * 0.27) % 1 < 0.035 ? 1 : 0, gesture: null });
      });
      renderer.render(scene, camera);
    },
  };
}
export type Setup = ReturnType<typeof createSetup>;
