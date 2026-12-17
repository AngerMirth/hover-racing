import * as THREE from 'three';
import { arch } from './toon.ts';
import { canvas, rng } from './kit.ts';
import { COLOURS, def } from '../home/catalogue.ts';

/**
 * Furniture for the home, built from toon boxes (the diorama's language). Every builder returns a group in the item's own frame: x along its back edge (centred), z out toward its front, y up,
 * filling the cells of its footprint (src/home/catalogue.ts) a few centimetres short of the edge so neighbours do not touch. The home places each one with `pose` (src/home/grid.ts) and bakes everything.
 * Rule for these models: two faces on the same plane must not overlap (that is what flickers), so parts that meet are inset or offset by a couple of centimetres.
 */
const cache = new Map<string, THREE.Material>();
const mat = (color: string, spec = 0.15) => { const k = color + spec; let m = cache.get(k); if (!m) cache.set(k, m = arch({ color, spec })); return m; };
const lit = (color: string) => { const k = 'lit' + color; let m = cache.get(k); if (!m) cache.set(k, m = new THREE.MeshBasicMaterial({ color, toneMapped: false })); return m; };
const C = { woodD: mat('#6e4a2a'), white: mat('#f4f1ea'), steel: mat('#aab4c4', 0.7), dark: mat('#2a2d38', 0.4), top: mat('#59647a', 0.5), pot: mat('#b5603f'), leaf: mat('#3f9a54'), leafD: mat('#2f7a45'), lamp: lit('#ffe3a0'), screen: lit('#6fd3ff'), sheet: mat('#f3ece0') };
type Add = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => THREE.Mesh;
function kit() {
  const g = new THREE.Group();
  const add: Add = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const cyl = (r0: number, r1: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg = 16) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const ball = (r: number, m: THREE.Material, x: number, y: number, z: number, sy = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(x, y, z); o.scale.y = sy; o.castShadow = true; g.add(o); return o; };
  return { g, add, cyl, ball };
}
type K = ReturnType<typeof kit>;
const lamp = (k: K, x: number, y: number, z: number) => { k.cyl(0.07, 0.09, 0.04, C.dark, x, y + 0.02, z); k.cyl(0.015, 0.015, 0.22, C.dark, x, y + 0.13, z, 6); k.cyl(0.06, 0.11, 0.15, C.lamp, x, y + 0.31, z); };
interface Cols { a: THREE.Material; b: THREE.Material; c1: string; c2: string }

/** a sofa or armchair: plinth, cushion, back and arms. `chaise` (+1 right, -1 left) adds the long corner section in front of that end (one more cell forward) */
function seat(w: number, d: number, f: Cols, chaise = 0) {
  const k = kit(), arm = 0.16, s = chaise || 1, inner = w / 2 - arm;
  k.add(w - 0.08, 0.18, d - 0.06, C.woodD, 0, 0.12, d / 2);                       // plinth, inside the arms' outer faces
  k.add(w - 2 * arm, 0.2, d - 0.22, f.a, 0, 0.3, d / 2 + 0.1);                     // seat cushion
  k.add(w - 0.02, 0.5, 0.22, f.a, 0, 0.5, 0.14);                                   // back (a hair narrower than the arms so their end faces never share a plane)
  k.add(w - 2 * arm - 0.06, 0.28, 0.1, f.b, 0, 0.55, 0.27);                        // back cushion
  for (const e of [-1, 1]) { const long = chaise && e === s, len = long ? d + 0.98 : d - 0.02; k.add(arm, 0.34, len, f.b, e * (w / 2 - arm / 2), 0.34, len / 2 + 0.01); }
  if (chaise) {
    const x0 = s > 0 ? inner - 0.86 : -inner, cx = x0 + 0.43;                      // the chaise cushion sits between the arm and one cell in from the end
    k.add(0.9, 0.18, 1.0, C.woodD, s * (w / 2 - 0.5) - s * 0.0, 0.12, d + 0.47 - 0.04);
    k.add(0.84, 0.2, 0.96, f.a, cx, 0.3, d + 0.46);
  }
  return k.g;
}
function pouf(f: Cols) { const k = kit(); k.cyl(0.33, 0.35, 0.38, f.a, 0, 0.19, 0.5); k.cyl(0.29, 0.29, 0.03, f.b, 0, 0.405, 0.5); return k.g; }
function table(k: K, w: number, d: number, h: number, top: THREE.Material, leg: THREE.Material, cx: number, cz: number, th = 0.05) {
  k.add(w, th, d, top, cx, h - th / 2, cz); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.add(0.05, h - th, 0.05, leg, cx + sx * (w / 2 - 0.06), (h - th) / 2, cz + sz * (d / 2 - 0.06));
}
function bookshelf(w: number, f: Cols, seed: number) {
  const k = kit(), r = rng(seed * 31 + 7), cols = ['#c8402f', '#2f6fe0', '#d79b2b', '#3f9a54', '#6a3fa0', '#efe3c8', '#2a2d38'], iw = w - 0.12;
  k.add(iw, 2.0, 0.04, f.b, 0, 1.0, 0.04); for (const s of [-1, 1]) k.add(0.04, 2.0, 0.36, f.a, s * (w / 2 - 0.04), 1.0, 0.2); for (let i = 0; i <= 4; i++) k.add(iw, 0.035, 0.34, f.a, 0, 0.04 + i * 0.48, 0.2);
  for (let i = 0; i < 4; i++) { let x = -iw / 2 + 0.03; while (x < iw / 2 - 0.12) { const bw = 0.05 + r() * 0.05, bh = 0.28 + r() * 0.12; k.add(bw, bh, 0.24, mat(cols[Math.floor(r() * cols.length)], 0.1), x + bw / 2, 0.06 + i * 0.48 + bh / 2 + 0.02, 0.2); x += bw + 0.005; if (r() < 0.12) x += 0.18; } }
  return k.g;
}
function counter(n: number, f: Cols, corner = 0) {
  const k = kit(), w = n - 0.06;
  k.add(w, 0.86, 0.62, f.a, 0, 0.45, 0.33); k.add(w + 0.04, 0.05, 0.66, C.top, 0, 0.9, 0.34);
  for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * (w / n); if (i) k.add(0.02, 0.7, 0.02, C.dark, x - w / n / 2, 0.45, 0.64); k.add(0.03, 0.14, 0.03, C.steel, x + 0.1, 0.78, 0.65); }
  k.add(0.5, 0.02, 0.4, C.dark, -w / 2 + 0.38, 0.93, 0.34); k.cyl(0.012, 0.012, 0.22, C.steel, -w / 2 + 0.38, 1.03, 0.12, 6); k.add(0.02, 0.02, 0.12, C.steel, -w / 2 + 0.38, 1.13, 0.17);
  if (n > 1) for (const [x, z] of [[0.2, 0.22], [0.5, 0.22], [0.2, 0.46], [0.5, 0.46]]) k.cyl(0.1, 0.1, 0.015, C.dark, w / 2 - 0.55 + x - 0.2, 0.93, z);
  if (corner) {   // a return running forward from the far end
    const s = corner, x = s * (w / 2 - 0.33);
    k.add(0.62, 0.86, 1.12, f.a, x, 0.45, 0.64 + 0.56 - 0.02); k.add(0.66, 0.05, 1.12, C.top, x, 0.9, 0.67 + 0.56 - 0.0); k.add(0.03, 0.14, 0.03, C.steel, x - s * 0.12, 0.78, 1.77);
  }
  return k.g;
}
function chair(k: K, x: number, z: number, f: Cols, yaw = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; k.g.add(g);
  const add = (w: number, h: number, d: number, m: THREE.Material, px: number, py: number, pz: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); };
  add(0.4, 0.05, 0.4, f.a, 0, 0.45, 0); add(0.4, 0.45, 0.05, f.a, 0, 0.7, -0.18); for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(0.04, 0.43, 0.04, C.woodD, sx * 0.17, 0.215, sz * 0.17);
}
function bed(w: number, f: Cols, pillows: number) {
  const k = kit(), bw = w - 0.08, z0 = 0.04;
  k.add(bw, 0.3, 1.94, C.woodD, 0, 0.2, z0 + 0.97); k.add(bw, 0.95, 0.08, mat('#a8743f'), 0, 0.62, z0 + 0.03); k.add(bw - 0.1, 0.24, 1.84, C.sheet, 0, 0.47, z0 + 1.0);
  k.add(bw - 0.08, 0.27, 1.1, f.a, 0, 0.48, z0 + 1.36); k.add(bw - 0.08, 0.06, 0.2, f.b, 0, 0.65, z0 + 0.8);
  for (let i = 0; i < pillows; i++) { const s = pillows === 1 ? 0 : i ? 1 : -1, p = k.add(pillows === 1 ? 0.6 : 0.8, 0.14, 0.42, C.white, s * (bw / 4), 0.64, z0 + 0.34); p.rotation.x = -0.12; }
  return k.g;
}
function wardrobe(n: number, f: Cols) {
  const k = kit(), w = n - 0.08;
  k.add(w, 2.3, 0.6, f.a, 0, 1.18, 0.32); for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * (w / n); if (i) k.add(0.02, 2.1, 0.02, C.dark, x - w / n / 2, 1.2, 0.63); k.add(0.03, 0.34, 0.04, C.dark, x + (i % 2 ? 0.08 : -0.08), 1.2, 0.64); }
  k.add(w + 0.04, 0.06, 0.64, f.b, 0, 2.33, 0.32); k.add(w + 0.04, 0.1, 0.64, f.b, 0, 0.05, 0.32); return k.g;
}
/** a picture: a painted canvas in a frame, different for every slot it hangs in */
function art(w: number, f: Cols, seed: number) {
  const k = kit(), W = w - 0.3, H = w === 3 ? 1.1 : 0.9, r = rng(seed * 97 + 3);
  const tex = canvas(256, Math.max(64, Math.round(256 * H / W)), (c, cw, ch) => {
    const hue = Math.floor(r() * 360), g = c.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, `hsl(${hue} 70% 68%)`); g.addColorStop(1, `hsl(${(hue + 40) % 360} 80% 82%)`); c.fillStyle = g; c.fillRect(0, 0, cw, ch);
    c.fillStyle = `hsl(${(hue + 180) % 360} 50% 30%)`; c.beginPath(); c.moveTo(0, ch); for (let x = 0; x <= cw; x += cw / 8) c.lineTo(x, ch * (0.55 + r() * 0.3)); c.lineTo(cw, ch); c.fill();
    c.fillStyle = `hsl(${(hue + 60) % 360} 90% 85%)`; c.beginPath(); c.arc(cw * (0.2 + r() * 0.6), ch * 0.28, ch * 0.13, 0, 7); c.fill();
  });
  k.add(W + 0.1, H + 0.1, 0.04, f.a, 0, 1.55, 0.03);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); p.position.set(0, 1.55, 0.056); k.g.add(p);
  return k.g;
}
function mirror(f: Cols) {
  const k = kit(); k.add(0.76, 1.16, 0.04, f.a, 0, 1.5, 0.03);
  const tex = canvas(128, 192, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#d8ecf6'); g.addColorStop(1, '#9cc0d6'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.moveTo(w * 0.15, h); c.lineTo(w * 0.45, 0); c.lineTo(w * 0.6, 0); c.lineTo(w * 0.3, h); c.fill(); });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 1.04), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); p.position.set(0, 1.5, 0.056); k.g.add(p); return k.g;
}
function clock(f: Cols) {
  const k = kit(); const rim = k.cyl(0.3, 0.3, 0.05, f.a, 0, 1.7, 0.04); rim.rotation.x = Math.PI / 2;
  const tex = canvas(128, 128, (c, w) => { c.fillStyle = '#f4f1ea'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#2a2d38'; c.lineWidth = 5; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(64 + Math.sin(a) * 50, 64 - Math.cos(a) * 50); c.lineTo(64 + Math.sin(a) * 58, 64 - Math.cos(a) * 58); c.stroke(); } c.lineWidth = 7; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + 24, 64 - 30); c.stroke(); c.lineWidth = 5; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 - 8, 64 - 44); c.stroke(); void w; });
  const p = new THREE.Mesh(new THREE.CircleGeometry(0.26, 24), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); p.position.set(0, 1.7, 0.067); k.g.add(p); return k.g;
}
function wallShelf(f: Cols, seed: number) {
  const k = kit(), r = rng(seed * 13 + 5); k.add(1.7, 0.04, 0.22, f.a, 0, 1.5, 0.13); for (const s of [-1, 1]) k.add(0.03, 0.16, 0.12, f.b, s * 0.6, 1.4, 0.07);
  let x = -0.7; for (let i = 0; i < 3 + Math.floor(r() * 2); i++) { const kind = Math.floor(r() * 3); if (kind === 0) { const n = 2 + Math.floor(r() * 3); for (let b = 0; b < n; b++) k.add(0.16, 0.04, 0.2, mat(['#c8402f', '#2f6fe0', '#d79b2b', '#3f9a54'][Math.floor(r() * 4)], 0.1), x + 0.1, 1.54 + b * 0.04, 0.13); x += 0.3; } else if (kind === 1) { k.cyl(0.08, 0.06, 0.16, C.pot, x + 0.08, 1.6, 0.13); k.ball(0.1, C.leaf, x + 0.08, 1.74, 0.13, 1.1); x += 0.3; } else { k.cyl(0.05, 0.07, 0.24, mat('#9fd6ff', 0.6), x + 0.07, 1.64, 0.13, 10); x += 0.24; } if (x > 0.6) break; }
  return k.g;
}
function rug(w: number, d: number, f: Cols) { const k = kit(); k.add(w - 0.12, 0.03, d - 0.12, f.a, 0, 0.015, d / 2); k.add(w - 0.4, 0.004, d - 0.4, f.b, 0, 0.032, d / 2); k.add(w - 0.7, 0.004, d - 0.7, f.a, 0, 0.0345, d / 2); return k.g; }

const BUILD: Record<string, (f: Cols, seed: number) => THREE.Group> = {
  sofa2: (f) => seat(1.9, 0.92, f), sofa3: (f) => seat(2.9, 0.92, f), sofaR: (f) => seat(2.9, 0.92, f, 1), sofaL: (f) => seat(2.9, 0.92, f, -1), armchair: (f) => seat(0.9, 0.86, f), pouf,
  coffee() { const k = kit(); table(k, 1.4, 0.7, 0.42, mat('#caa06a'), C.woodD, 0, 0.5, 0.05); k.add(0.5, 0.03, 0.34, C.dark, -0.2, 0.435, 0.5); return k.g; },
  tvunit() { const k = kit(); k.add(1.92, 0.5, 0.42, mat('#a8743f'), 0, 0.27, 0.23); for (const x of [-0.48, 0.48]) k.add(0.03, 0.1, 0.02, C.steel, x, 0.34, 0.45); k.add(1.3, 0.76, 0.05, C.dark, 0, 1.06, 0.2); k.add(1.22, 0.68, 0.005, C.screen, 0, 1.06, 0.228); k.add(0.2, 0.3, 0.05, C.dark, 0, 0.68, 0.2); return k.g; },
  plant: (f) => { const k = kit(); k.cyl(0.2, 0.15, 0.36, f.a, 0, 0.18, 0.5); k.cyl(0.19, 0.19, 0.02, C.woodD, 0, 0.36, 0.5); k.ball(0.26, C.leaf, 0, 0.72, 0.5, 1.25); k.ball(0.18, C.leafD, 0.14, 0.96, 0.54, 1.2); k.ball(0.17, C.leaf, -0.15, 0.88, 0.46, 1.2); k.ball(0.14, C.leafD, 0.02, 1.15, 0.5, 1.1); return k.g; },
  flamp: (f) => { const k = kit(); k.cyl(0.18, 0.2, 0.03, f.a, 0, 0.015, 0.5); k.cyl(0.015, 0.015, 1.5, f.a, 0, 0.78, 0.5, 6); k.cyl(0.16, 0.24, 0.3, C.lamp, 0, 1.65, 0.5); return k.g; },
  counter2: (f) => counter(2, f), counter3: (f) => counter(3, f), counterL: (f) => counter(3, f, 1),
  fridge: (f) => { const k = kit(); k.add(0.84, 1.9, 0.66, f.a, 0, 0.95, 0.36); k.add(0.84, 0.02, 0.02, C.dark, 0, 1.32, 0.7); k.add(0.03, 0.34, 0.04, C.dark, 0.3, 1.55, 0.72); k.add(0.03, 0.5, 0.04, C.dark, 0.3, 0.85, 0.72); return k.g; },
  dining4: (f) => { const k = kit(); table(k, 1.3, 0.8, 0.74, f.a, f.b, 0, 1.0); chair(k, -0.35, 0.28, f, Math.PI); chair(k, 0.35, 0.28, f, Math.PI); chair(k, -0.35, 1.72, f); chair(k, 0.35, 1.72, f); return k.g; },
  dining2: (f) => { const k = kit(); table(k, 0.7, 0.7, 0.74, f.a, f.b, 0, 1.0); chair(k, 0, 0.36, f, Math.PI); chair(k, 0, 1.64, f); return k.g; },
  bed1: (f) => bed(1, f, 1), bed2: (f) => bed(2, f, 2),
  nightstand: (f) => { const k = kit(); k.add(0.5, 0.5, 0.46, f.a, 0, 0.27, 0.25); k.add(0.44, 0.02, 0.01, C.dark, 0, 0.35, 0.49); k.add(0.1, 0.02, 0.02, C.steel, 0, 0.44, 0.5); lamp(k, 0, 0.52, 0.25); return k.g; },
  shelf1: (f, s) => bookshelf(1, f, s), shelf2: (f, s) => bookshelf(2, f, s),
  wardrobe1: (f) => wardrobe(1, f), wardrobe2: (f) => wardrobe(2, f),
  dresser: (f) => { const k = kit(); k.add(1.88, 0.8, 0.5, f.a, 0, 0.42, 0.27); k.add(1.92, 0.04, 0.54, f.b, 0, 0.84, 0.28); for (const x of [-0.47, 0.47]) { k.add(0.02, 0.7, 0.02, C.dark, x * 0.0 + (x < 0 ? -0.0 : 0.0) + x * 1.0 - x * 0.0 + 0, 0.42, 0.53); k.add(0.1, 0.03, 0.03, C.steel, x, 0.65, 0.54); k.add(0.1, 0.03, 0.03, C.steel, x, 0.4, 0.54); k.add(0.1, 0.03, 0.03, C.steel, x, 0.18, 0.54); } k.add(0.3, 0.4, 0.03, f.b, 0.55, 1.06, 0.12); lamp(k, -0.6, 0.86, 0.25); return k.g; },
  desk: (f) => { const k = kit(); k.add(1.9, 0.05, 0.72, f.a, 0, 0.74, 0.4); for (const s of [-1, 1]) k.add(0.05, 0.72, 0.66, f.b, s * 0.88, 0.37, 0.4); k.add(0.6, 0.36, 0.03, C.dark, 0, 1.06, 0.2); k.add(0.54, 0.3, 0.005, C.screen, 0, 1.06, 0.222); k.add(0.04, 0.16, 0.04, C.dark, 0, 0.85, 0.2); k.add(0.4, 0.015, 0.14, C.dark, 0, 0.77, 0.5); lamp(k, 0.75, 0.76, 0.2); return k.g; },
  chair: (f) => { const k = kit(); k.cyl(0.26, 0.26, 0.03, C.dark, 0, 0.06, 0.5, 5); k.cyl(0.03, 0.03, 0.3, C.dark, 0, 0.22, 0.5, 6); k.add(0.46, 0.08, 0.44, f.a, 0, 0.42, 0.5); k.add(0.44, 0.5, 0.07, f.a, 0, 0.72, 0.3); return k.g; },
  rugS: (f) => rug(2, 2, f), rugL: (f) => rug(3, 2, f), runner: (f) => rug(3, 1, f),
  art1: (f, s) => art(1, f, s), art2: (f, s) => art(2, f, s), art3: (f, s) => art(3, f, s), mirror, clock, wshelf: wallShelf,
};
/** a model of catalogue item `id` in colourway `colour` (an index into its tint's list); `seed` varies books and paintings */
export function buildItem(id: string, colour = 0, seed = 0): THREE.Group {
  const d = def(id), b = BUILD[id]; if (!d || !b) return kit().g;
  const list = COLOURS[d.tint], c = list[((colour % list.length) + list.length) % list.length];
  return b({ a: mat(c.c1), b: mat(c.c2), c1: c.c1, c2: c.c2 }, seed);
}
