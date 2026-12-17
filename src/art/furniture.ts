import * as THREE from 'three';
import { arch } from './toon.ts';
import { canvas, rng } from './kit.ts';

/**
 * Furniture for the home, built from toon boxes (the diorama's language). Every builder returns a group in the item's own frame: x along the wall centred on the item, z out from the
 * wall into the room, y up. The home places the group from its slot (src/home/slots.ts) and bakes everything into a few meshes with one inked outline.
 */
const mat = (color: string, spec = 0.15) => arch({ color, spec });
const C = {
  wood: mat('#a8743f'), woodL: mat('#caa06a'), woodD: mat('#6e4a2a'), cream: mat('#efe3c8'), white: mat('#f4f1ea'), steel: mat('#aab4c4', 0.7), dark: mat('#2a2d38', 0.4), counter: mat('#59647a', 0.5),
  teal: mat('#3f7f86'), tealD: mat('#2c5d63'), mustard: mat('#d79b2b'), rust: mat('#b8553a'), pot: mat('#b5603f'), leaf: mat('#3f9a54'), leafD: mat('#2f7a45'), lampS: new THREE.MeshBasicMaterial({ color: '#ffe3a0', toneMapped: false }),
  screen: new THREE.MeshBasicMaterial({ color: '#6fd3ff', toneMapped: false }), blanket: mat('#c8402f'), sheet: mat('#f3ece0'),
};
type Add = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => THREE.Mesh;
function kit() {
  const g = new THREE.Group();
  const add: Add = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const cyl = (r0: number, r1: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg = 16) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const ball = (r: number, m: THREE.Material, x: number, y: number, z: number, sy = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(x, y, z); o.scale.y = sy; o.castShadow = true; g.add(o); return o; };
  return { g, add, cyl, ball };
}
const lamp = (k: ReturnType<typeof kit>, x: number, y: number, z: number) => { k.cyl(0.07, 0.09, 0.04, C.dark, x, y + 0.02, z); k.cyl(0.015, 0.015, 0.22, C.dark, x, y + 0.13, z, 6); k.cyl(0.06, 0.11, 0.15, C.lampS, x, y + 0.31, z); };

const seat = (w: number, d: number, fabric: THREE.Material, dark: THREE.Material) => {
  const k = kit(), arm = 0.16;
  k.add(w, 0.18, d, C.woodD, 0, 0.12, d / 2);                                  // plinth
  k.add(w - 2 * arm, 0.2, d - 0.22, fabric, 0, 0.3, d / 2 + 0.1);               // seat cushion
  k.add(w, 0.5, 0.22, fabric, 0, 0.5, 0.14);                                    // back
  for (const s of [-1, 1]) k.add(arm, 0.34, d - 0.02, dark, s * (w / 2 - arm / 2), 0.34, d / 2);
  k.add(w - 2 * arm - 0.06, 0.28, 0.1, dark, 0, 0.55, 0.27);                    // back cushion
  return k.g;
};
const BUILD: Record<string, () => THREE.Group> = {
  kitchen() {
    const k = kit(); k.add(2, 0.86, 0.62, C.cream, 0, 0.45, 0.33); k.add(2.04, 0.05, 0.66, C.counter, 0, 0.9, 0.34);
    k.add(0.02, 0.7, 0.02, C.dark, 0, 0.45, 0.64); for (const s of [-0.1, 0.1]) k.add(0.03, 0.14, 0.03, C.steel, s, 0.78, 0.65);
    k.add(0.6, 0.02, 0.4, C.dark, -0.5, 0.93, 0.34); k.cyl(0.012, 0.012, 0.22, C.steel, -0.5, 1.03, 0.12, 6); k.add(0.02, 0.02, 0.12, C.steel, -0.5, 1.13, 0.17);
    for (const [x, z] of [[0.4, 0.22], [0.7, 0.22], [0.4, 0.46], [0.7, 0.46]]) k.cyl(0.1, 0.1, 0.015, C.dark, x, 0.93, z);
    return k.g;
  },
  fridge() { const k = kit(); k.add(0.82, 1.9, 0.66, C.steel, 0, 0.95, 0.36); k.add(0.82, 0.02, 0.02, C.dark, 0, 1.32, 0.7); k.add(0.03, 0.34, 0.04, C.dark, 0.3, 1.55, 0.72); k.add(0.03, 0.5, 0.04, C.dark, 0.3, 0.85, 0.72); return k.g; },
  sofa: () => seat(1.95, 0.92, C.teal, C.tealD),
  armchair: () => seat(0.9, 0.86, C.mustard, C.rust),
  endtable() { const k = kit(); k.cyl(0.26, 0.26, 0.04, C.woodL, 0, 0.5, 0.3); k.cyl(0.03, 0.03, 0.46, C.woodD, 0, 0.25, 0.3, 8); k.cyl(0.18, 0.2, 0.03, C.woodD, 0, 0.02, 0.3); lamp(k, 0, 0.52, 0.3); return k.g; },
  bookshelf() {
    const k = kit(), r = rng(7), cols = ['#c8402f', '#2f6fe0', '#d79b2b', '#3f9a54', '#6a3fa0', '#efe3c8', '#2a2d38'];
    k.add(0.9, 2.0, 0.04, C.woodD, 0, 1.0, 0.03); for (const s of [-1, 1]) k.add(0.04, 2.0, 0.36, C.wood, s * 0.45, 1.0, 0.19); for (let i = 0; i <= 4; i++) k.add(0.9, 0.035, 0.36, C.wood, 0, 0.04 + i * 0.48, 0.19);
    for (let i = 0; i < 4; i++) { let x = -0.4; while (x < 0.36) { const w = 0.05 + r() * 0.05, h = 0.28 + r() * 0.12; k.add(w, h, 0.24, mat(cols[Math.floor(r() * cols.length)], 0.1), x + w / 2, 0.06 + i * 0.48 + h / 2 + 0.02, 0.2); x += w + 0.005; if (r() < 0.12) x += 0.18; } }
    return k.g;
  },
  plant() {
    const k = kit(); k.cyl(0.2, 0.15, 0.36, C.pot, 0, 0.18, 0.3); k.cyl(0.19, 0.19, 0.02, C.woodD, 0, 0.36, 0.3);
    k.ball(0.26, C.leaf, 0, 0.72, 0.3, 1.25); k.ball(0.18, C.leafD, 0.14, 0.96, 0.34, 1.2); k.ball(0.17, C.leaf, -0.15, 0.88, 0.26, 1.2); k.ball(0.14, C.leafD, 0.02, 1.15, 0.3, 1.1); return k.g;
  },
  bed() {
    const k = kit(); k.add(1.95, 0.3, 2.0, C.woodD, 0, 0.2, 1.05); k.add(1.95, 0.95, 0.08, C.wood, 0, 0.62, 0.06); k.add(1.85, 0.24, 1.9, C.sheet, 0, 0.47, 1.05);
    k.add(1.87, 0.27, 1.15, C.blanket, 0, 0.48, 1.42); k.add(1.87, 0.06, 0.2, C.rust, 0, 0.65, 0.86);
    for (const s of [-0.47, 0.47]) { const p = k.add(0.8, 0.14, 0.42, C.white, s, 0.64, 0.38); p.rotation.x = -0.12; }
    return k.g;
  },
  nightstand() { const k = kit(); k.add(0.5, 0.5, 0.46, C.wood, 0, 0.27, 0.25); k.add(0.44, 0.02, 0.01, C.dark, 0, 0.35, 0.49); k.add(0.1, 0.02, 0.02, C.steel, 0, 0.44, 0.5); lamp(k, 0, 0.52, 0.25); return k.g; },
  wardrobe() {
    const k = kit(); k.add(1.95, 2.3, 0.6, C.cream, 0, 1.18, 0.32); for (const s of [-1, 1]) { k.add(0.02, 2.1, 0.02, C.dark, s * 0.5 - 0.0, 1.2, 0.63); k.add(0.03, 0.34, 0.04, C.dark, s * 0.08, 1.2, 0.64); }
    k.add(1.99, 0.06, 0.64, C.woodD, 0, 2.33, 0.32); k.add(1.99, 0.1, 0.64, C.woodD, 0, 0.05, 0.32); return k.g;
  },
  desk() {
    const k = kit(); k.add(1.95, 0.05, 0.72, C.woodL, 0, 0.74, 0.4); for (const s of [-1, 1]) k.add(0.05, 0.72, 0.66, C.wood, s * 0.9, 0.37, 0.4);
    k.add(0.6, 0.36, 0.03, C.dark, 0, 1.06, 0.2); k.add(0.54, 0.3, 0.005, C.screen, 0, 1.06, 0.222); k.add(0.04, 0.16, 0.04, C.dark, 0, 0.85, 0.2); k.add(0.4, 0.015, 0.14, C.dark, 0, 0.77, 0.5); lamp(k, 0.75, 0.76, 0.2); return k.g;
  },
};
/** a picture: a painted canvas in a frame, different for every slot it hangs in */
function art(w: number, seed: number) {
  const k = kit(), W = w - 0.3, H = 0.9, r = rng(seed * 97 + 3);
  const tex = canvas(256, Math.round(256 * H / W) || 128, (c, cw, ch) => {
    const hue = Math.floor(r() * 360), g = c.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, `hsl(${hue} 70% 68%)`); g.addColorStop(1, `hsl(${(hue + 40) % 360} 80% 82%)`); c.fillStyle = g; c.fillRect(0, 0, cw, ch);
    c.fillStyle = `hsl(${(hue + 180) % 360} 50% 30%)`; c.beginPath(); c.moveTo(0, ch); for (let x = 0; x <= cw; x += cw / 8) c.lineTo(x, ch * (0.55 + r() * 0.3)); c.lineTo(cw, ch); c.fill();
    c.fillStyle = `hsl(${(hue + 60) % 360} 90% 85%)`; c.beginPath(); c.arc(cw * (0.2 + r() * 0.6), ch * 0.28, ch * 0.13, 0, 7); c.fill();
  });
  k.add(W + 0.1, H + 0.1, 0.04, C.dark, 0, 1.55, 0.03);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); p.position.set(0, 1.55, 0.056); k.g.add(p);
  return k.g;
}
export function buildItem(id: string, seed = 0): THREE.Group {
  if (id === 'art1') return art(1, seed); if (id === 'art2') return art(2, seed);
  const b = BUILD[id]; return b ? b() : kit().g;
}
