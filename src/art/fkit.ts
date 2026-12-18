import * as THREE from 'three';
import { arch, outlineHull } from './toon.ts';

/** Shared parts for the furniture models: cached toon materials and a small box/cylinder/ball kit. A model's frame: x along its back edge (centred), z out toward its front, y up. */
const cache = new Map<string, THREE.Material>();
export const mat = (color: string, spec = 0.15) => { const k = color + spec; let m = cache.get(k); if (!m) cache.set(k, m = arch({ color, spec })); return m; };
export const lit = (color: string) => { const k = 'lit' + color; let m = cache.get(k); if (!m) cache.set(k, m = new THREE.MeshBasicMaterial({ color, toneMapped: false })); return m; };
export const glassM = () => { let m = cache.get('glass'); if (!m) cache.set('glass', m = new THREE.MeshToonMaterial({ color: '#cfeaff', transparent: true, opacity: 0.28, depthWrite: false })); return m; };
export const waterM = () => { let m = cache.get('water'); if (!m) cache.set('water', m = new THREE.MeshToonMaterial({ color: '#58c4e8', transparent: true, opacity: 0.4, depthWrite: false })); return m; };
export const C = { woodD: mat('#6e4a2a'), wood: mat('#a8743f'), woodL: mat('#caa06a'), white: mat('#f4f1ea'), steel: mat('#aab4c4', 0.7), dark: mat('#2a2d38', 0.4), top: mat('#59647a', 0.5), pot: mat('#b5603f'), leaf: mat('#3f9a54'), leafD: mat('#2f7a45'),
  lamp: lit('#ffe3a0'), screen: lit('#6fd3ff'), sheet: mat('#f3ece0'), brass: mat('#d8b04a', 0.7), cloth: mat('#2f7a52'), ceramic: mat('#f6f4ee', 0.5), black: mat('#1b1c22', 0.5), marble: mat('#eeeae4', 0.6), fire: lit('#ff8a3a') };
export type Add = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => THREE.Mesh;
export function kit() {
  const g = new THREE.Group();
  const add: Add = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const cyl = (r0: number, r1: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg = 16) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const ball = (r: number, m: THREE.Material, x: number, y: number, z: number, sy = 1, sx = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; g.add(o); return o; };
  /** a round bar between two points, so frames and arcs always join up */
  const rod = (a: [number, number, number], b: [number, number, number], r: number, m: THREE.Material, seg = 6) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
    o.position.copy(A).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); o.castShadow = o.receiveShadow = true; g.add(o); return o;
  };
  return { g, add, cyl, ball, rod };
}
export type K = ReturnType<typeof kit>;
export interface Cols { a: THREE.Material; b: THREE.Material; c1: string; c2: string }
export const lampOn = (k: K, x: number, y: number, z: number) => { k.cyl(0.07, 0.09, 0.04, C.dark, x, y + 0.02, z); k.cyl(0.015, 0.015, 0.22, C.dark, x, y + 0.13, z, 6); k.cyl(0.06, 0.11, 0.15, C.lamp, x, y + 0.31, z); };

/** a mirror image of a model: every part's geometry is baked into the model frame, flipped left to right, and its winding reversed so faces still point outward */
export function mirrored(src: THREE.Group): THREE.Group {
  src.updateMatrixWorld(true); const out = new THREE.Group();
  src.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld); g.scale(-1, 1, 1);
    if (g.index) { const a = g.index.array as Uint16Array | Uint32Array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } g.index.needsUpdate = true; }
    else { for (const name of Object.keys(g.attributes)) { const at = g.attributes[name], s = at.itemSize, ar = at.array as Float32Array; for (let i = 0; i < at.count; i += 3) for (let c = 0; c < s; c++) { const t = ar[(i + 1) * s + c]; ar[(i + 1) * s + c] = ar[(i + 2) * s + c]; ar[(i + 2) * s + c] = t; } at.needsUpdate = true; } }
    const n = new THREE.Mesh(g, m.material); n.castShadow = m.castShadow; n.receiveShadow = m.receiveShadow; out.add(n);
  });
  return out;
}

/** an inked mesh that stays separate when the room is merged, so it can move (a fridge door) */
export function inked(m: THREE.Mesh) { const h = outlineHull([m.geometry]); if (h) m.add(h); return m; }
