/**
 * The person on the other end of a call: head and shoulders, alive. They blink, breathe, talk, and their face moves from one
 * expression to the next. It has its own small canvas and renderer, so the game behind it is not disturbed.
 */
import * as THREE from 'three';
import { actor } from '../art/podium.ts';
import { createUbc, loadPack } from '../art/ubc.ts';
import type { AvatarLook } from '../art/people.ts';
import { FACES, blend, speak, type Emotion, type FaceParams } from '../art/expression.ts';
import { outlineUniforms } from '../art/toon.ts';

/** whoever is on screen: a figure of the game's own, or the trial character */
interface Stand {
  /** can shape its lips as well as open them */
  shapes?: boolean; group: THREE.Object3D; head(to: THREE.Vector3): void; animate(t: number, dt: number, face: FaceParams, blink: number, eye: THREE.Vector3 | null): void }
const rest = { kind: 'rest' as const };
const figureStand = (p: ReturnType<typeof actor>): Stand => ({ shapes: (p as { shapes?: boolean }).shapes, group: p.group, head: (to) => { p.head().getWorldPosition(to); to.y += 0.12; }, animate: (t, dt, face, blink, eye) => p.animate({ t, dt, seed: 3, speed: 0, phase: 0, lean: 0, armL: rest, armR: rest, look: eye, mood: 'focused', blink, gesture: null, face }) });
const trialStand = (u: ReturnType<typeof createUbc>): Stand => ({ shapes: true, group: u.group, head: (to) => { u.headAt(to); }, animate: (t, _dt, face, blink, eye) => u.pose({ t, speed: 0, phase: 0, face, blink, look: eye }) });

export function createLiveFace() {
  const canvas = document.createElement('canvas'); canvas.className = 'ph-live'; canvas.setAttribute('aria-hidden', 'true');
  let renderer: THREE.WebGLRenderer | null = null, person: Stand | null = null, key = '', raf = 0, t = 0, last = 0, blinkAt = 2, talking = 0;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(22, 0.82, 0.1, 20), at = new THREE.Vector3(), was = new THREE.Vector2(), eye = new THREE.Vector3();
  const sky = new THREE.HemisphereLight(0xfff1de, 0x4a5a78, 1.6), sun = new THREE.DirectionalLight(0xfff0d8, 1.9); sun.position.set(-1.5, 2.5, 3); scene.add(sky, sun);
  let target: Emotion = 'neutral', face = FACES.neutral;
  function draw(now: number) {
    raf = requestAnimationFrame(draw);
    if (!person || !renderer) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now; t += dt;
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    face = blend(face, FACES[target], 1 - Math.exp(-dt * 9));
    if (t > blinkAt + 0.14) blinkAt = t + 2 + Math.random() * 3;
    const chat = t < talking ? Math.max(0, Math.sin(t * 17) * 0.55 + Math.sin(t * 29) * 0.3) : 0;
    person.animate(t, dt, person.shapes && t < talking ? speak(t, face) : { ...face, open: Math.min(1, face.open + chat) }, t > blinkAt ? 1 : 0, eye);
    // ink outlines are a fixed number of screen pixels: tell them the size of this canvas, then put it back
    was.copy(outlineUniforms.uRes.value); outlineUniforms.uRes.value.set(canvas.width, canvas.height);
    renderer.render(scene, camera); outlineUniforms.uRes.value.copy(was);
  }
  return {
    canvas,
    /** put `look` on screen (undefined = the mechanic, as she is); `name` changes when the person does */
    show(name: string, look: AvatarLook | undefined) {
      if (!renderer) { try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); renderer.toneMapping = THREE.NeutralToneMapping; } catch { return; } }
      if (key !== name) {
        if (person) scene.remove(person.group);
        person = null; key = name;
        const put = (p: Stand, back: number) => {
          person = p; scene.add(p.group); face = FACES[target];
          p.animate(1, 1, face, 0, null); p.group.updateMatrixWorld(true); p.head(at);
          camera.position.set(at.x + 0.13 * (back / 2.35), at.y + 0.07 * (back / 2.35), at.z + back); camera.lookAt(at.x, at.y, at.z); eye.copy(camera.position);
        };
        // the trial character's files are fetched the first time he is asked for
        if (name === 'trial') { renderer.clear(); loadPack().then((pack) => { if (key === name && !person) put(trialStand(createUbc(pack)), 1.3); }, (e) => { console.warn('trial character not loaded', e); key = ''; }); }
        else put(figureStand(actor(look)), 2.35);
      }
      if (!raf) { last = 0; raf = requestAnimationFrame(draw); }
    },
    feel(e: Emotion) { target = e; },
    /** move the lips for this many seconds */
    talk(seconds: number) { talking = t + seconds; },
    stop() { cancelAnimationFrame(raf); raf = 0; },
  };
}
