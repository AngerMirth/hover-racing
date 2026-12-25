/**
 * Head-and-shoulders pictures of the sponsors' representatives, taken with the game's own renderer: each person is stood in a small lit scene,
 * drawn into a corner of the canvas and copied off before the next frame paints over it. Taken once each, then kept.
 */
import * as THREE from 'three';
import { actor } from '../art/podium.ts';
import { readLook, type AvatarLook } from '../art/people.ts';
import { wear } from '../art/wardrobe.ts';
import { LOGOS } from '../art/logos.ts';
import { REPS } from '../world/reps.ts';
import type { CompanyId } from '../world/sponsors.ts';

const SIZE = 160;
export function createPortraits(renderer: THREE.WebGLRenderer) {
  const kept = new Map<CompanyId, HTMLCanvasElement>(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  const sky = new THREE.HemisphereLight(0xfff1de, 0x4a5a78, 1.6), sun = new THREE.DirectionalLight(0xfff0d8, 1.9); sun.position.set(-1.5, 2.5, 3); scene.add(sky, sun);
  const at = new THREE.Vector3(), was = new THREE.Vector4(), cut = new THREE.Vector4(), size = new THREE.Vector2();
  function take(look: AvatarLook, back: THREE.Color, mood: 'focused' | 'pleased' | 'unimpressed'): HTMLCanvasElement | null {
    renderer.getSize(size); const s = Math.min(SIZE, size.x, size.y); if (s < 32) return null; // nothing to draw into yet
    const p = actor(look);
    scene.add(p.group); scene.background = back;
    const rest = { kind: 'rest' as const };
    p.animate({ t: 1, dt: 1, seed: 3, speed: 0, phase: 0, lean: 0, armL: rest, armR: rest, look: new THREE.Vector3(0.3, 1.7, 3), mood, blink: 0, gesture: null });
    p.group.updateMatrixWorld(true); p.head().getWorldPosition(at); at.y += 0.13; camera.position.set(at.x + 0.25, at.y + 0.08, at.z + 2.1); camera.lookAt(at.x, at.y + 0.03, at.z); camera.updateMatrixWorld(true);
    const scissor = renderer.getScissorTest(); renderer.getViewport(was); renderer.getScissor(cut);
    renderer.setViewport(0, 0, s, s); renderer.setScissor(0, 0, s, s); renderer.setScissorTest(true); renderer.render(scene, camera);
    const out = document.createElement('canvas'); out.width = out.height = SIZE; out.className = 'spface'; out.setAttribute('aria-hidden', 'true');
    const px = s * renderer.getPixelRatio(); out.getContext('2d')!.drawImage(renderer.domElement, 0, renderer.domElement.height - px, px, px, 0, 0, SIZE, SIZE);
    renderer.setViewport(was); renderer.setScissor(cut); renderer.setScissorTest(scissor); scene.remove(p.group);
    return out;
  }
  const copyOf = (pic: HTMLCanvasElement) => { const copy = document.createElement('canvas'); copy.width = copy.height = SIZE; copy.className = 'spface'; copy.setAttribute('aria-hidden', 'true'); copy.getContext('2d')!.drawImage(pic, 0, 0); return copy; };
  const others = new Map<string, HTMLCanvasElement>();
  /** a fresh canvas each time, since a picture can only sit in one place on the page */
  const rep = (id: CompanyId): HTMLCanvasElement | null => {
    let pic = kept.get(id);
    if (!pic) { const r = REPS[id], made = take(readLook({ ...r.look, wear: wear(...r.wear) }), new THREE.Color(LOGOS[id].bg).lerp(new THREE.Color('#9aa6bd'), 0.75), r.temper === 'hard' ? 'focused' : 'pleased'); if (!made) return null; kept.set(id, (pic = made)); }
    return copyOf(pic);
  };
  /** anyone else, by their look; `key` must change when the look or mood does */
  const person = (key: string, look: AvatarLook, mood: 'focused' | 'pleased' | 'unimpressed'): HTMLCanvasElement | null => {
    let pic = others.get(key);
    if (!pic) { const made = take(look, new THREE.Color('#7d889e'), mood); if (!made) return null; others.set(key, (pic = made)); }
    return copyOf(pic);
  };
  return Object.assign(rep, { person });
}
