/**
 * Debug only: a look at the Quaternius trial character. Turn him by dragging, have him walk, try faces, hair and skin, stand your present
 * driver beside him for comparison, or take a phone call from him. Nothing here changes the game or the save.
 */
import * as THREE from 'three';
import { createUbc, loadPack, loadMoves, advancePhase, UBC_HAIR, type Pack, type Ubc, type UbcOptions, type Who } from '../art/ubc.ts';
import { actor } from '../art/podium.ts';
import type { AvatarLook } from '../art/people.ts';
import { FACES, SHAPES, blend, speak, type Emotion } from '../art/expression.ts';
import { outlineUniforms } from '../art/toon.ts';

/** the ready-made moves on offer: button, clip, how fast the floor runs under it (m/s), how high the seat is under them */
const MOVES: [string, string, number, number?][] = [['Idle', 'Idle_Loop', 0], ['Talking', 'Idle_Talking_Loop', 0], ['Formal walk', 'Walk_Formal_Loop', 1.01], ['Jog', 'Jog_Fwd_Loop', 5.5], ['Sprint', 'Sprint_Loop', 8.5],
  ['Sit', 'Sitting_Idle_Loop', 0, 0.45], ['Sit and talk', 'Sitting_Talking_Loop', 0, 0.45], ['Drive', 'Driving_Loop', 0, 0.42], ['Fix', 'Fixing_Kneeling', 0], ['Use', 'Interact', 0], ['Pick up', 'PickUp_Table', 0], ['Push', 'Push_Loop', 0.31],
  ['Dance', 'Dance_Loop', 0], ['Punch', 'Punch_Cross', 0], ['Take a hit', 'Hit_Chest', 0], ['Collapse', 'Death01', 0]];

const FACE_BUTTONS: [string, Emotion][] = [['Neutral', 'neutral'], ['Warm', 'warm'], ['Amused', 'amused'], ['Smug', 'smug'], ['Doubtful', 'skeptical'], ['Angry', 'angry'], ['Furious', 'furious'], ['Hurt', 'hurt'], ['Surprised', 'surprised']];

export function createTrial(d: { look(): AvatarLook; opened(): void; closed(): void; call(): void }) {
  const wrap = document.createElement('div'); wrap.id = 'trial'; wrap.hidden = true; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', 'New character trial');
  wrap.innerHTML = '<div class="tr-view"><p class="tr-note" role="status"></p></div><div class="tr-side"></div>';
  document.body.append(wrap);
  const view = wrap.querySelector('.tr-view') as HTMLElement, side = wrap.querySelector('.tr-side') as HTMLElement, note = wrap.querySelector('.tr-note') as HTMLElement;
  const canvas = document.createElement('canvas'); view.prepend(canvas);
  let renderer: THREE.WebGLRenderer | null = null, pack: Pack | null = null, strollAt = 0, him: Ubc | null = null, mine: ReturnType<typeof actor> | null = null;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.05, 40);
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.9); sun.position.set(-1.5, 2.5, 3); scene.add(new THREE.HemisphereLight(0xfff1de, 0x4a5a78, 1.6), sun);
  // a floor whose stripes slide back under the feet, so planted feet can be judged
  const floor = new THREE.Group(); scene.add(floor);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), new THREE.MeshBasicMaterial({ color: 0x3b4357 })); disc.rotation.x = -Math.PI / 2; disc.position.y = -0.004; floor.add(disc);
  const stripes = new THREE.Group(); floor.add(stripes);
  for (let i = -6; i <= 6; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.03), new THREE.MeshBasicMaterial({ color: 0x6b7690 })); s.rotation.x = -Math.PI / 2; s.position.z = i * 0.4; stripes.add(s); }

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 0.45), new THREE.MeshLambertMaterial({ color: 0x59627a })); seat.visible = false; scene.add(seat);
  let clips: THREE.AnimationClip[] = [];
  const THEIR_WALK: (typeof MOVES)[number] = ['Their walk', 'Walk_Loop', 1.0];
  const set = { shape: null as null | keyof typeof SHAPES | 'kiss', who: 'male' as Who, outfit: 'suit' as 'suit' | 'casual', relaxed: false, move: null as null | (typeof MOVES)[number], speed: 0, face: 'neutral' as Emotion, close: false, compare: false, hair: 'Parted' as keyof typeof UBC_HAIR, beard: false, skin: 'light' as 'light' | 'dark' };
  let turn = 0.5, raf = 0, last = 0, t = 0, phase = 0, myPhase = 0, face = FACES.neutral, blinkAt = 2, talking = 0;

  function build() {
    if (!pack) return;
    if (him) { scene.remove(him.group); him.dispose(); }
    const o: UbcOptions = { hair: set.hair, beard: set.beard && set.who === 'male', skin: set.skin, outfit: set.outfit }; him = createUbc(pack, o); scene.add(him.group);
    const walk = clips.find((c) => c.name === 'Walk_Loop'); strollAt = walk ? him.strollSpeed(walk, 1.15) : 1.15;
  }
  /** fetch the body now wanted and its animations, then stand it up */
  function fetch() {
    const who = set.who; note.textContent = 'Fetching the new character…';
    Promise.all([loadPack(who), loadMoves(who)]).then(([p, m]) => { if (who !== set.who) return; pack = p; clips = m; note.textContent = ''; build(); }, (e) => { console.warn('trial character not loaded', e); note.textContent = 'The character files did not load.'; });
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
    const clip = set.move && clips.find((c) => c.name === set.move![1]), walk = set.relaxed ? clips.find((c) => c.name === 'Walk_Loop') : undefined;
    const ground = clip ? set.move![2] : walk ? strollAt : set.speed, mySpeed = clip ? (ground ? Math.min(ground, 1.2) : 0) : set.speed;
    phase = advancePhase(phase, set.speed * dt, set.speed);
    stripes.position.z = ((stripes.position.z - ground * dt) % 0.4);
    const high = clip ? set.move![3] : undefined; seat.visible = !!high; if (high) { seat.scale.y = high; seat.position.set(set.compare ? -0.52 : 0, high / 2, -0.12); }
    const spread = set.compare ? 0.52 : 0;
    // where the camera sits: round him at the whole body, or up at his face
    const off = new THREE.Vector3();
    if (set.close && him) { him.headAt(off); } else off.set(0, 0.95, 0);
    if (set.close && set.compare) off.x = 0;
    const fit = set.close ? 1.15 : Math.max(5.2, (set.compare ? 2.3 : 1.4) / camera.aspect / 0.42);
    camera.position.set(off.x + Math.sin(turn) * fit, off.y + (set.close ? 0.02 : 0.25), off.z + Math.cos(turn) * fit); camera.lookAt(off.x, off.y, off.z);
    // walk "forward" is +z in his own frame
    if (him) {
      him.group.position.x = -spread;
      const held = set.shape === 'kiss' ? { open: 0, round: 1, wide: 0 } : set.shape ? SHAPES[set.shape] : null;
      const lips = t < talking ? speak(t, face) : held ? { ...face, ...held } : face, blink = t > blinkAt ? 1 : 0;
      if (clip) him.play(clip, dt, lips, blink);
      else if (walk) him.stroll(walk, { t, speed: set.speed, phase, face: lips, blink, look: null });
      else him.pose({ t, speed: set.speed, phase, face: lips, blink, look: set.close && Math.cos(turn) > 0.3 ? camera.position : null });
    }
    if (mine) {
      mine.group.position.x = spread; myPhase = advancePhase(myPhase, mySpeed * dt, mySpeed);
      const rest = { kind: 'rest' as const };
      mine.animate({ t, dt, seed: 3, speed: mySpeed, phase: myPhase, lean: 0, armL: rest, armR: rest, look: null, mood: 'focused', blink: t > blinkAt ? 1 : 0, gesture: null, face });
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
  const ours = (label: string, speed: number, relaxed = false): [string, () => void, () => boolean] => [label, () => { set.move = null; set.speed = speed; set.relaxed = relaxed; }, () => !set.move && set.speed === speed && set.relaxed === relaxed];
  const swap = (who: Who) => () => { if (set.who === who) return; set.who = who; set.hair = who === 'female' ? 'Long' : 'Parted'; if (him) { scene.remove(him.group); him.dispose(); him = null; } fetch(); };
  row('Body', [['Man', swap('male'), () => set.who === 'male'], ['Woman', swap('female'), () => set.who === 'female']]);
  row('Outfit', [['Race suit', () => { set.outfit = 'suit'; build(); }, () => set.outfit === 'suit'], ['Casual', () => { set.outfit = 'casual'; build(); }, () => set.outfit === 'casual']]);
  row('Walks', [ours('Stand', 0), ours('Game walk', 1.2), ours('Relaxed walk', 1.15, true), ['Their walk', () => { set.move = THEIR_WALK; set.speed = 0; }, () => set.move === THEIR_WALK], ours('Game brisk', 1.9)]);
  row('Ready-made moves', MOVES.map((m): [string, () => void, () => boolean] => [m[0], () => { set.move = m; set.speed = 0; }, () => set.move === m]));
  row('View', [['Whole body', () => (set.close = false), () => !set.close], ['Face', () => (set.close = true), () => set.close]]);
  row('Face', FACE_BUTTONS.map(([label, e]): [string, () => void, () => boolean] => [label, () => (set.face = e), () => set.face === e]).concat([['Talk', () => (talking = t + 2.5), () => false]]));
  row('Hold a mouth shape', ([['Off', null], ['Ah', 'ah'], ['Ee', 'ee'], ['Oh', 'oh'], ['Oo', 'oo'], ['Mm', 'mm'], ['Kiss', 'kiss']] as const).map(([label, k]): [string, () => void, () => boolean] => [label, () => (set.shape = k), () => set.shape === k]));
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
      if (!him) fetch();
    },
  };
}
