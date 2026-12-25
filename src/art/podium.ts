/**
 * The podium after a top-three finish: three blocks against a backdrop, the drivers on them, your people below, a trophy each and ticker tape.
 * Also the maker of dressed figures used by both post-race scenes.
 */
import * as THREE from 'three';
import { canvas } from './kit.ts';
import { toon } from './toon.ts';
import { createPerson } from './person.ts';
import { blink, idleGesture } from './life.ts';
import { frameOf, type AvatarLook } from './people.ts';
import type { ArmGoal } from './figure.ts';

export type Actor = ReturnType<typeof createPerson>;
/** a person in their own face and clothes; without a look, the lead mechanic as you know her */
export function actor(look?: AvatarLook): Actor {
  if (!look) return createPerson();
  const p = createPerson({ hair: look.hair, gear: false });
  p.setBuild(frameOf(look)); p.restyle({ hair: look.hair, hairColour: look.hairColour, beard: look.beard, skin: look.skin, iris: look.iris, helmet: look.helmet ?? 'arm' }); p.recolour(look.suit, look.suitD); p.dress(look.wear);
  return p;
}

export type PodiumRole = 'first' | 'second' | 'third' | 'owner' | 'mechanic' | 'rival';
export interface PodiumGuest { role: PodiumRole; look?: AvatarLook }
/** where each stands: x, height of their step, z, and which way they face */
const PLACE: Record<PodiumRole, [number, number, number, number]> = {
  first: [0, 0.9, 0, 0], second: [-1.55, 0.6, 0, 0.12], third: [1.55, 0.42, 0, -0.12],
  owner: [-3.05, 0, 0.7, 0.55], mechanic: [2.95, 0, 0.8, -0.5], rival: [3.9, 0, 0.1, -0.6],
};
const TAPE = ['#ffb21e', '#4fe0e6', '#f4f1ea', '#e0503c', '#7be0b8'];

function sign(title: string, sub: string) {
  return canvas(1536, 448, (x) => {
  x.fillStyle = '#1a202c'; x.fillRect(0, 0, 1536, 448);
  for (let i = -2; i < 36; i++) { x.fillStyle = i % 2 ? '#222a39' : '#1d2432'; x.beginPath(); x.moveTo(i * 48, 0); x.lineTo(i * 48 + 48, 0); x.lineTo(i * 48 - 100, 448); x.lineTo(i * 48 - 148, 448); x.fill(); }
  for (let i = 0; i < 48; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#f4f1ea' : '#14121f'; x.fillRect(i * 32, j * 20, 32, 20); }
  x.textAlign = 'center'; x.fillStyle = '#ffb21e'; x.font = "700 76px 'Chakra Petch', sans-serif"; x.fillText(title.toUpperCase(), 768, 112, 900);
  x.fillStyle = '#f4f1ea'; x.font = "600 32px 'Chakra Petch', sans-serif"; x.fillText(sub.toUpperCase(), 768, 156, 900);
  });
}
function numberFace(n: number, name: string) {
  return canvas(256, 256, (x) => {
  x.fillStyle = '#e9e5da'; x.fillRect(0, 0, 256, 256); x.fillStyle = ['#d79a12', '#8b97a8', '#b06f3c'][n - 1]; x.fillRect(0, 0, 256, 26);
  x.fillStyle = '#14121f'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = "700 120px 'Chakra Petch', sans-serif"; x.fillText(String(n), 128, name ? 112 : 144);
    x.font = "700 34px 'Chakra Petch', sans-serif"; x.fillText(name.toUpperCase(), 128, 214, 236);
  });
}
function cup(color: string) {
  const g = new THREE.Group(), m = toon({ color, spec: 1, size: 0.9, rim: 0.4 });
  const outline = [[0, 0], [0.13, 0], [0.13, 0.04], [0.04, 0.07], [0.03, 0.16], [0.09, 0.2], [0.15, 0.32], [0.16, 0.42], [0.14, 0.42], [0.11, 0.3], [0, 0.24]].map(([a, b]) => new THREE.Vector2(a, b));
  const body = new THREE.Mesh(new THREE.LatheGeometry(outline, 20), m); body.castShadow = true; g.add(body);
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 8, 16), m); h.position.set(s * 0.17, 0.34, 0); g.add(h); }
  return g;
}

export function createPodium(title: string, sub: string, guests: PodiumGuest[], won: boolean, names: string[] = []) {
  const group = new THREE.Group(), owned: { dispose(): void }[] = [];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = m.castShadow = true; group.add(m); owned.push(geo); return m; };
  add(new THREE.BoxGeometry(30, 0.1, 14), toon({ color: '#3b4252' }), 0, -0.05, 2);
  const tex = sign(title, sub); owned.push(tex);
  add(new THREE.PlaneGeometry(18, 5.25), new THREE.MeshBasicMaterial({ map: tex }), 0, 2.62, -1.5).castShadow = false;
  const block = toon({ color: '#e9e5da' });
  ([[1, 0, 0.9], [2, -1.55, 0.6], [3, 1.55, 0.42]] as const).forEach(([n, x, h], i) => {
    const face = numberFace(n, names[i] ?? ''); owned.push(face);
    add(new THREE.BoxGeometry(1.5, h, 1.1), [block, block, block, block, toon({ color: '#ffffff', map: face }), block], x, h / 2, 0);
    const c = cup(['#f2b722', '#cfd8e4', '#c98148'][i]); c.position.set(x + (i === 2 ? -0.5 : 0.5), h, 0.38); c.scale.setScalar(n === 1 ? 1.15 : 0.95); group.add(c);
  });

  const cast = guests.map((g, i) => {
    const p = actor(g.look), [x, y, z, yaw] = PLACE[g.role]; p.group.position.set(x, y, z); p.group.rotation.y = yaw; p.group.scale.setScalar(1.08); group.add(p.group);
    return { role: g.role, p, seed: 11 + i * 17 };
  });

  // ticker tape: thin flakes that drift down and start again at the top
  const N = won ? 220 : 90, flake = new THREE.PlaneGeometry(0.07, 0.11), tape = new THREE.InstancedMesh(flake, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N), o = new THREE.Object3D(), col = new THREE.Color();
  const bits = Array.from({ length: N }, (_, i) => { const r = (k: number) => (((i + 1) * k) % 1 + 1) % 1; tape.setColorAt(i, col.set(TAPE[i % TAPE.length])); return { x: (r(0.618034) - 0.5) * 9, y: r(0.414214) * 6, z: -1.2 + r(0.732051) * 3.2, v: 0.35 + r(0.236068) * 0.45, s: r(0.645751) * 6.28 }; });
  group.add(tape); owned.push(flake, tape);

  const eye = new THREE.Vector3(), aim = new THREE.Vector3(0, 1.7, 0);
  return {
    group,
    /** where the camera stands, pulled back on narrow screens; `shift` slides the view so a side panel does not cover anyone */
    frame(camera: THREE.PerspectiveCamera, w: number, h: number, shift = 0, t = 0) {
      const asp = (w - Math.abs(shift) * 2) / Math.max(1, h), back = 9.9 * Math.max(1, 1.45 / asp);
      eye.set(Math.sin(t * 0.12) * 0.5, 2.5, back);
      camera.fov = 32; camera.aspect = w / h; camera.near = 0.3; camera.far = 200; camera.position.copy(eye); camera.lookAt(aim);
      if (shift) camera.setViewOffset(w, h, shift, 0, w, h); else camera.clearViewOffset();
      camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    },
    update(t: number, dt: number, still: boolean) {
      for (const c of cast) {
        const hip: ArmGoal = { kind: 'hip' }, [x, y, z] = PLACE[c.role], wave = still ? 0 : Math.sin(t * 4 + c.seed) * 0.07;
        /** a hand thrown up and out; `side` -1 is the left of the picture */
        const cheer = (side: number): ArmGoal => ({ kind: 'world', at: new THREE.Vector3(x + side * (0.62 + wave), y + 2.12, z + 0.2) });
        let l: ArmGoal = { kind: 'rest' }, r: ArmGoal = { kind: 'rest' };
        if (c.role === 'first') { r = cheer(-1); l = cheer(1); } else if (c.role === 'second') { r = cheer(-1); l = hip; } else if (c.role === 'third') { r = hip; l = still || Math.sin(t * 0.7) > 0 ? cheer(1) : hip; }
        else if (c.role === 'rival') l = r = { kind: 'cross' }; else if (c.role === 'owner') { l = hip; r = hip; }
        const mood = c.role === 'rival' ? 'unimpressed' : 'pleased';
        c.p.animate({ t, dt, seed: c.seed, speed: 0, phase: 0, lean: 0, armL: l, armR: r, look: eye, mood, blink: blink(t, c.seed), gesture: still ? null : idleGesture(t, c.seed) });
      }
      bits.forEach((b, i) => { const y = (((b.y - (still ? 0 : t * b.v)) % 6) + 6) % 6; o.position.set(b.x + Math.sin(t * 1.3 + b.s) * (still ? 0 : 0.14), y, b.z); o.rotation.set(t * 2 + b.s, b.s, t * 1.4 + b.s * 2); o.updateMatrix(); tape.setMatrixAt(i, o.matrix); });
      tape.instanceMatrix.needsUpdate = true;
    },
    /** just above someone's head, for their words */
    head(role: PodiumRole, out: THREE.Vector3) { const c = cast.find((x) => x.role === role); if (!c) return null; group.updateMatrixWorld(true); c.p.head().getWorldPosition(out); out.y += 0.45; return out; },
    dispose() { for (const d of owned) d.dispose(); group.removeFromParent(); },
  };
}
export type Podium = ReturnType<typeof createPodium>;
