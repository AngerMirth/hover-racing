/**
 * Debug only: a look at the Quaternius trial character. Turn him by dragging, have him walk, try faces, hair and skin, stand your present
 * driver beside him for comparison, or take a phone call from him. Nothing here changes the game or the save.
 */
import * as THREE from 'three';
import { createUbc, loadPack, advancePhase, UBC_HAIR, type Pack, type Ubc, type UbcOptions } from '../art/ubc.ts';
import { actor } from '../art/podium.ts';
import type { AvatarLook } from '../art/people.ts';
import { FACES, blend, type Emotion } from '../art/expression.ts';
import { outlineUniforms } from '../art/toon.ts';

const FACE_BUTTONS: [string, Emotion][] = [['Neutral', 'neutral'], ['Warm', 'warm'], ['Amused', 'amused'], ['Smug', 'smug'], ['Doubtful', 'skeptical'], ['Angry', 'angry'], ['Furious', 'furious'], ['Hurt', 'hurt'], ['Surprised', 'surprised']];

export function createTrial(d: { look(): AvatarLook; opened(): void; closed(): void; call(): void }) {
  const wrap = document.createElement('div'); wrap.id = 'trial'; wrap.hidden = true; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', 'New character trial');
  wrap.innerHTML = '<div class="tr-view"><p class="tr-note" role="status"></p></div><div class="tr-side"></div>';
  document.body.append(wrap);
  const view = wrap.querySelector('.tr-view') as HTMLElement, side = wrap.querySelector('.tr-side') as HTMLElement, note = wrap.querySelector('.tr-note') as HTMLElement;
  const canvas = document.createElement('canvas'); view.prepend(canvas);
  let renderer: THREE.WebGLRenderer | null = null, pack: Pack | null = null, him: Ubc | null = null, mine: ReturnType<typeof actor> | null = null;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.05, 40);
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.9); sun.position.set(-1.5, 2.5, 3); scene.add(new THREE.HemisphereLight(0xfff1de, 0x4a5a78, 1.6), sun);
  // a floor whose stripes slide back under the feet, so planted feet can be judged
  const floor = new THREE.Group(); scene.add(floor);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), new THREE.MeshBasicMaterial({ color: 0x3b4357 })); disc.rotation.x = -Math.PI / 2; disc.position.y = -0.004; floor.add(disc);
  const stripes = new THREE.Group(); floor.add(stripes);
  for (let i = -6; i <= 6; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.03), new THREE.MeshBasicMaterial({ color: 0x6b7690 })); s.rotation.x = -Math.PI / 2; s.position.z = i * 0.4; stripes.add(s); }

  const set = { speed: 0, face: 'neutral' as Emotion, close: false, compare: false, hair: 'Parted' as keyof typeof UBC_HAIR, beard: false, skin: 'light' as 'light' | 'dark' };
  let turn = 0.5, raf = 0, last = 0, t = 0, phase = 0, myPhase = 0, face = FACES.neutral, blinkAt = 2, talking = 0;

  function build() {
    if (!pack) return;
    if (him) { scene.remove(him.group); him.dispose(); }
    const o: UbcOptions = { hair: set.hair, beard: set.beard, skin: set.skin }; him = createUbc(pack, o); scene.add(him.group);
  }
  function compare() {
    if (mine) { scene.remove(mine.group); mine = null; }
    if (set.compare) { mine = actor(d.look()); scene.add(mine.group); }
  }
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (!renderer) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now; t += dt;
    const w = view.clientWidth, h = view.clientHeight; if (!w || !h) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    face = blend(face, FACES[set.face], 1 - Math.exp(-dt * 9));
    if (t > blinkAt + 0.14) blinkAt = t + 2 + Math.random() * 3;
    phase = advancePhase(phase, set.speed * dt, set.speed);
    stripes.position.z = ((stripes.position.z - set.speed * dt) % 0.4);
    const spread = set.compare ? 0.52 : 0;
    // where the camera sits: round him at the whole body, or up at his face
    const off = new THREE.Vector3();
    if (set.close && him) { him.headAt(off); } else off.set(0, 0.95, 0);
    if (set.close && set.compare) off.x = 0;
    const fit = set.close ? 1.15 : Math.max(5.2, (set.compare ? 2.3 : 1.4) / camera.aspect / 0.42);
    camera.position.set(off.x + Math.sin(turn) * fit, off.y + (set.close ? 0.02 : 0.25), off.z + Math.cos(turn) * fit); camera.lookAt(off.x, off.y, off.z);
    // walk "forward" is +z in his own frame
    const chat = t < talking ? Math.max(0, Math.sin(t * 17) * 0.45 + Math.sin(t * 29) * 0.25) : 0;
    if (him) {
      him.group.position.x = -spread;
      him.pose({ t, speed: set.speed, phase, face: { ...face, open: Math.min(1, face.open + chat) }, blink: t > blinkAt ? 1 : 0, look: set.close && Math.cos(turn) > 0.3 ? camera.position : null });
    }
    if (mine) {
      mine.group.position.x = spread; myPhase = advancePhase(myPhase, set.speed * dt, set.speed);
      const rest = { kind: 'rest' as const };
      mine.animate({ t, dt, seed: 3, speed: set.speed, phase: myPhase, lean: 0, armL: rest, armR: rest, look: null, mood: 'focused', blink: t > blinkAt ? 1 : 0, gesture: null, face });
    }
    const was = outlineUniforms.uRes.value.clone(); outlineUniforms.uRes.value.set(canvas.width, canvas.height);
    renderer.render(scene, camera); outlineUniforms.uRes.value.copy(was);
  }

  // ---- the buttons
  function row(title: string, items: [string, () => void, () => boolean][]) {
    const h = document.createElement('h4'); h.textContent = title; const g = document.createElement('div'); g.className = 'tr-row';
    for (const [label, act, on] of items) {
      const b = document.createElement('button'); b.textContent = label; b.dataset.on = '';
      b.onclick = () => { act(); paint(); }; g.append(b); marks.push([b, on]);
    }
    side.append(h, g);
  }
  const marks: [HTMLButtonElement, () => boolean][] = [];
  const paint = () => { for (const [b, on] of marks) b.setAttribute('aria-pressed', String(on())); };
  row('Move', [['Stand', () => (set.speed = 0), () => set.speed === 0], ['Walk', () => (set.speed = 1.2), () => set.speed === 1.2], ['Brisk', () => (set.speed = 1.9), () => set.speed === 1.9]]);
  row('View', [['Whole body', () => (set.close = false), () => !set.close], ['Face', () => (set.close = true), () => set.close]]);
  row('Face', FACE_BUTTONS.map(([label, e]): [string, () => void, () => boolean] => [label, () => (set.face = e), () => set.face === e]).concat([['Talk', () => (talking = t + 2.5), () => false]]));
  row('Hair', (Object.keys(UBC_HAIR) as (keyof typeof UBC_HAIR)[]).map((k): [string, () => void, () => boolean] => [k, () => { set.hair = k; build(); }, () => set.hair === k]).concat([['Beard', () => { set.beard = !set.beard; build(); }, () => set.beard]]));
  row('Skin', [['Light', () => { set.skin = 'light'; build(); }, () => set.skin === 'light'], ['Dark', () => { set.skin = 'dark'; build(); }, () => set.skin === 'dark']]);
  row('Compare', [['Your driver beside him', () => { set.compare = !set.compare; compare(); }, () => set.compare]]);
  const foot = document.createElement('div'); foot.className = 'tr-row tr-foot';
  const callB = document.createElement('button'); callB.textContent = 'Phone call with him'; callB.onclick = () => { close(); d.call(); };
  const closeB = document.createElement('button'); closeB.textContent = 'Close'; closeB.onclick = () => close();
  foot.append(callB, closeB); side.append(foot); paint();

  let drag: number | null = null;
  canvas.onpointerdown = (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = (e) => { if (drag !== null) { turn -= (e.clientX - drag) * 0.01; drag = e.clientX; } };
  canvas.onpointerup = canvas.onpointercancel = () => (drag = null);

  function close() { if (wrap.hidden) return; cancelAnimationFrame(raf); raf = 0; wrap.hidden = true; (document.activeElement as HTMLElement | null)?.blur(); d.closed(); }
  addEventListener('keydown', (e) => { if (wrap.hidden) return; e.stopImmediatePropagation(); if (e.code === 'Escape') { e.preventDefault(); close(); } }, true);
  return {
    close, isOpen: () => !wrap.hidden,
    open() {
      if (!renderer) { try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); renderer.toneMapping = THREE.NeutralToneMapping; } catch { return; } }
      wrap.hidden = false; d.opened(); closeB.focus(); last = 0; raf = requestAnimationFrame(frame); compare();
      if (!pack) { note.textContent = 'Fetching the new character…'; loadPack().then((p) => { pack = p; note.textContent = ''; build(); }, (e) => { console.warn('trial character not loaded', e); note.textContent = 'The character files did not load.'; }); }
    },
  };
}
