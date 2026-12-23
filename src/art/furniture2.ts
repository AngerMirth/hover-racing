import * as THREE from 'three';
import { arch } from './toon.ts';
import { canvas, rng } from './kit.ts';
import type { Opts } from '../home/catalogue.ts';
import { C, glassM, kit, lampOn, lit, mat, waterM, type Cols } from './fkit.ts';

/** Bathroom fittings, decor, rugs and wall pieces (see furniture.ts for the conventions). */
type B = (f: Cols, o: Opts, seed: number) => THREE.Group;
const n = (v: unknown, d = 0) => (typeof v === 'number' ? v : d);

const toilet: B = (f) => { const k = kit(); k.add(0.4, 0.5, 0.18, f.a, 0, 0.55, 0.16); k.add(0.44, 0.04, 0.2, C.ceramic, 0, 0.82, 0.16); k.ball(0.22, f.a, 0, 0.26, 0.5, 0.9, 0.85, 1.35); k.cyl(0.19, 0.19, 0.04, f.b, 0, 0.45, 0.5, 18).scale.z = 1.3; k.cyl(0.05, 0.05, 0.03, C.steel, 0.14, 0.86, 0.16, 8); return k.g; };
const vanity: B = (f, o) => {
  const k = kit(), nn = n(o.n, 1), w = nn - 0.1; k.add(w, 0.78, 0.5, f.a, 0, 0.4, 0.28); k.add(w + 0.04, 0.04, 0.54, C.marble, 0, 0.8, 0.29);
  for (let i = 0; i < nn; i++) { const x = -w / 2 + (i + 0.5) * (w / nn); k.cyl(0.2, 0.17, 0.05, C.ceramic, x, 0.835, 0.3); k.cyl(0.012, 0.012, 0.16, C.brass, x, 0.92, 0.1, 6); k.add(0.014, 0.014, 0.1, C.brass, x, 0.99, 0.14); k.add(0.03, 0.1, 0.03, C.steel, x, 0.5, 0.54); }
  return k.g;
};
const shower: B = (f, o) => {
  const k = kit(), w = n(o.w, 1) - 0.1; k.add(w, 0.1, 0.9, f.a, 0, 0.05, 0.5); k.add(w - 0.1, 0.02, 0.8, C.ceramic, 0, 0.11, 0.5);
  k.add(w, 2.0, 0.02, glassM(), 0, 1.1, 0.96); k.add(0.02, 2.0, 0.9, glassM(), -w / 2, 1.1, 0.5); if (w < 1.2) k.add(0.02, 2.0, 0.9, glassM(), w / 2, 1.1, 0.5);
  for (const p of [[-w / 2, 0.96], [w / 2, 0.96], [-w / 2, 0.05]]) k.add(0.04, 2.0, 0.04, C.steel, p[0], 1.1, p[1]);
  k.cyl(0.015, 0.015, 1.8, C.steel, w / 2 - 0.2, 1.0, 0.07, 6); k.cyl(0.13, 0.13, 0.03, C.steel, w / 2 - 0.2, 1.95, 0.2); k.add(0.02, 0.02, 0.14, C.steel, w / 2 - 0.2, 1.97, 0.12); return k.g;
};
const bath: B = (f, o) => {
  const k = kit(), free = o.style === 'free', inner = (C.ceramic as THREE.MeshToonMaterial).clone(); inner.side = THREE.DoubleSide;
  if (free) {
    const pts = [[0, 0.05], [0.3, 0.05], [0.38, 0.15], [0.43, 0.4], [0.42, 0.6], [0.36, 0.6], [0.35, 0.4], [0.3, 0.2], [0, 0.17]].map(([r, y]) => new THREE.Vector2(r, y));
    const tub = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), inner); tub.scale.set(2.05, 1, 1.0); tub.position.set(0, 0, 0.5); tub.castShadow = tub.receiveShadow = true; k.g.add(tub);
    const w = k.cyl(0.31, 0.31, 0.02, waterM(), 0, 0.47, 0.5, 28); w.scale.set(2.0, 1, 0.98);
    for (const sx of [-0.55, 0.55]) k.cyl(0.04, 0.03, 0.1, C.brass, sx, 0.05, 0.5, 8); k.rod([-0.78, 0.05, 0.5], [-0.78, 0.9, 0.5], 0.012, C.brass); k.rod([-0.78, 0.9, 0.5], [-0.62, 0.78, 0.5], 0.012, C.brass); return k.g;
  }
  k.add(1.8, 0.12, 0.78, f.a, 0, 0.06, 0.5); k.add(1.86, 0.55, 0.08, f.a, 0, 0.275, 0.12); k.add(1.86, 0.55, 0.08, f.a, 0, 0.275, 0.88);
  for (const sx of [-1, 1]) k.add(0.08, 0.55, 0.68, f.a, sx * 0.89, 0.275, 0.5);
  k.add(1.7, 0.02, 0.68, waterM(), 0, 0.43, 0.5); k.cyl(0.015, 0.015, 0.2, C.steel, -0.8, 0.65, 0.17, 6); k.add(0.03, 0.03, 0.14, C.steel, -0.8, 0.74, 0.24); return k.g;
};
const washer: B = (f) => { const k = kit(); k.add(0.84, 0.88, 0.7, f.a, 0, 0.44, 0.38); const d = k.cyl(0.26, 0.26, 0.03, C.dark, 0, 0.42, 0.74); d.rotation.x = Math.PI / 2; const gl = k.cyl(0.2, 0.2, 0.02, glassM(), 0, 0.42, 0.76); gl.rotation.x = Math.PI / 2; k.add(0.3, 0.06, 0.02, C.dark, 0, 0.8, 0.74); return k.g; };

const plant: B = (f, o) => {
  const k = kit(), st = String(o.style);
  if (st === 'cactus') { k.cyl(0.14, 0.11, 0.2, f.a, 0, 0.1, 0.5); k.cyl(0.08, 0.09, 0.5, C.leaf, 0, 0.45, 0.5, 10); k.ball(0.08, C.leaf, 0, 0.7, 0.5); k.cyl(0.04, 0.04, 0.2, C.leaf, 0.12, 0.5, 0.5, 8).rotation.z = -0.6; k.cyl(0.035, 0.035, 0.16, C.leafD, -0.11, 0.44, 0.5, 8).rotation.z = 0.7; return k.g; }
  if (st === 'fig') { k.cyl(0.22, 0.17, 0.4, f.a, 0, 0.2, 0.5); k.cyl(0.03, 0.04, 1.0, C.woodD, 0, 0.8, 0.5, 6); for (const [x, y, z, r] of [[0, 1.45, 0.5, 0.26], [0.18, 1.2, 0.56, 0.2], [-0.18, 1.1, 0.44, 0.2], [0.05, 1.7, 0.48, 0.16], [-0.14, 1.5, 0.58, 0.16]]) k.ball(r, (x + z) % 0.2 > 0.1 ? C.leafD : C.leaf, x, y, z, 1.15); return k.g; }
  if (st === 'palm') { k.cyl(0.24, 0.18, 0.45, f.a, 0, 0.22, 0.5); k.cyl(0.04, 0.06, 1.5, C.woodD, 0, 1.0, 0.5, 8); for (let i = 0; i < 8; i++) { const a = i * 0.785, l = k.add(0.1, 0.02, 0.8, i % 2 ? C.leafD : C.leaf, Math.sin(a) * 0.3, 1.8, 0.5 + Math.cos(a) * 0.3); l.rotation.order = 'YXZ'; l.rotation.y = a; l.rotation.x = 0.55 + 0.12 * (i % 3); l.position.y = 1.78 - 0.04 * (i % 3); } k.ball(0.12, C.leaf, 0, 1.78, 0.5); return k.g; }
  k.cyl(0.2, 0.15, 0.36, f.a, 0, 0.18, 0.5); k.cyl(0.19, 0.19, 0.02, C.woodD, 0, 0.36, 0.5);
  k.ball(0.26, C.leaf, 0, 0.72, 0.5, 1.25); k.ball(0.18, C.leafD, 0.14, 0.96, 0.54, 1.2); k.ball(0.17, C.leaf, -0.15, 0.88, 0.46, 1.2); k.ball(0.14, C.leafD, 0.02, 1.15, 0.5, 1.1); return k.g;
};
const lamp: B = (f, o) => {
  const k = kit(), st = String(o.style);
  if (st === 'arc') {
    k.cyl(0.2, 0.22, 0.12, C.marble, -0.3, 0.06, 0.75);
    const P0 = new THREE.Vector3(-0.3, 0.12, 0.75), P1 = new THREE.Vector3(-0.3, 2.4, 0.7), P2 = new THREE.Vector3(0.28, 1.75, 0.42), pt = (t: number) => P0.clone().multiplyScalar((1 - t) ** 2).addScaledVector(P1, 2 * (1 - t) * t).addScaledVector(P2, t * t);
    let prev = pt(0); for (let i = 1; i <= 10; i++) { const q = pt(i / 10); k.rod(prev.toArray(), q.toArray(), 0.016, f.a, 6); k.ball(0.018, f.a, q.x, q.y, q.z); prev = q; }
    k.cyl(0.16, 0.3, 0.26, C.lamp, P2.x, P2.y - 0.1, P2.z, 18); return k.g;
  }
  if (st === 'tripod') { for (const a of [0, 2.1, 4.2]) { const l = k.cyl(0.015, 0.015, 1.3, f.a, Math.sin(a) * 0.14, 0.64, 0.5 + Math.cos(a) * 0.14, 6); l.rotation.set(Math.cos(a) * 0.18, 0, -Math.sin(a) * 0.18); } k.cyl(0.18, 0.24, 0.3, C.lamp, 0, 1.45, 0.5, 18); return k.g; }
  k.cyl(0.16, 0.18, 0.03, f.a, 0, 0.015, 0.5); k.cyl(0.015, 0.015, 1.4, f.a, 0, 0.72, 0.5, 6); k.cyl(0.16, 0.2, 0.28, C.lamp, 0, 1.55, 0.5); return k.g;
};
const easel: B = (f, o, s) => {
  const k = kit(), r = rng(s * 17 + 3); for (const [x, z, a] of [[-0.22, 0.4, 0.14], [0.22, 0.4, -0.14], [0, 0.75, 0]]) { const l = k.cyl(0.02, 0.02, 1.6, f.a, x, 0.78, z, 6); l.rotation.x = z > 0.7 ? -0.25 : 0.12; l.rotation.z = a; }
  k.add(0.62, 0.02, 0.04, f.b, 0, 0.5, 0.52); k.add(0.64, 0.8, 0.03, C.white, 0, 1.0, 0.5);
  const tex = canvas(128, 160, (c, w, h) => { const hue = Math.floor(r() * 360); c.fillStyle = `hsl(${hue} 60% 75%)`; c.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { c.fillStyle = `hsl(${(hue + 40 * i) % 360} 70% ${40 + r() * 30}%)`; c.beginPath(); c.arc(r() * w, r() * h, 14 + r() * 26, 0, 7); c.fill(); } });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.74), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); p.position.set(0, 1.0, 0.52); k.g.add(p); return k.g;
};
const cheval: B = (f) => {
  const k = kit(); k.add(0.64, 1.5, 0.04, f.a, 0, 0.95, 0.5).rotation.x = -0.1; for (const s of [-1, 1]) k.add(0.05, 0.2, 0.5, f.b, s * 0.34, 0.1, 0.5);
  const tex = canvas(96, 192, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#dcecf6'); g.addColorStop(1, '#9cc0d6'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.moveTo(w * 0.15, h); c.lineTo(w * 0.5, 0); c.lineTo(w * 0.65, 0); c.lineTo(w * 0.3, h); c.fill(); });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 1.4), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); p.position.set(0, 0.95, 0.531); p.rotation.x = -0.1; k.g.add(p); return k.g;
};
const statue: B = (f) => { const k = kit(); k.add(0.5, 0.9, 0.5, C.dark, 0, 0.45, 0.5); k.add(0.56, 0.06, 0.56, f.b, 0, 0.93, 0.5); k.add(0.3, 0.7, 0.2, f.a, 0, 1.31, 0.5); k.ball(0.13, f.a, 0, 1.8, 0.5); k.cyl(0.04, 0.05, 0.1, f.a, 0, 1.68, 0.5, 8); for (const s of [-1, 1]) { const a = k.cyl(0.05, 0.04, 0.55, f.a, s * 0.24, 1.35, 0.5, 8); a.rotation.z = s * 0.25; } return k.g; };
const vase: B = (f) => { const k = kit(); k.cyl(0.14, 0.16, 0.8, C.woodD, 0, 0.4, 0.5); k.cyl(0.18, 0.18, 0.04, f.b, 0, 0.82, 0.5); k.cyl(0.1, 0.16, 0.34, f.a, 0, 1.02, 0.5, 14); k.cyl(0.06, 0.1, 0.1, f.a, 0, 1.24, 0.5, 12); for (let i = 0; i < 5; i++) { const a = i * 1.26; const st = k.cyl(0.01, 0.01, 0.4, C.leafD, Math.sin(a) * 0.05, 1.45, 0.5 + Math.cos(a) * 0.05, 5); st.rotation.set(Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3); k.ball(0.06, mat(['#e86a8a', '#f2c744', '#f4f1ea', '#c8402f', '#e86a8a'][i], 0.1), Math.sin(a) * 0.14, 1.66, 0.5 + Math.cos(a) * 0.14); } return k.g; };
const screen: B = (f) => { const k = kit(); for (let i = 0; i < 4; i++) { const p = k.add(0.46, 1.6, 0.03, i % 2 ? f.a : f.b, -0.69 + i * 0.46, 0.82, 0.5 + (i % 2 ? 0.12 : -0.12)); p.rotation.y = i % 2 ? 0.45 : -0.45; k.add(0.4, 0.4, 0.005, C.brass, -0.69 + i * 0.46, 1.1, 0.5 + (i % 2 ? 0.13 : -0.13)).rotation.y = i % 2 ? 0.45 : -0.45; } return k.g; };
const tank: B = (f) => {
  const k = kit(), r = rng(11); k.add(1.86, 0.7, 0.62, f.b, 0, 0.35, 0.4); k.add(1.88, 0.05, 0.66, f.a, 0, 0.72, 0.4); k.add(1.8, 0.8, 0.56, waterM(), 0, 1.15, 0.4); k.add(1.86, 0.04, 0.62, f.a, 0, 1.58, 0.4); k.add(1.7, 0.06, 0.5, mat('#d8c8a8', 0.1), 0, 0.78, 0.4);
  for (let i = 0; i < 5; i++) { const x = -0.7 + i * 0.35 + r() * 0.1, y = 1.0 + r() * 0.4; k.ball(0.05, lit(['#ff8a3a', '#ffd23a', '#ff5a6a', '#6fd3ff', '#ff8a3a'][i]), x, y, 0.35 + r() * 0.15, 0.7, 1.5); k.add(0.04, 0.05, 0.01, lit('#ff8a3a'), x - 0.07, y, 0.4); }
  for (const x of [-0.6, 0.2, 0.7]) { k.cyl(0.015, 0.02, 0.5, C.leafD, x, 1.05, 0.5, 5); k.ball(0.07, C.leaf, x, 1.3, 0.5, 1.4); } return k.g;
};
const fire: B = (f) => { const k = kit(); k.add(1.9, 1.3, 0.5, f.a, 0, 0.65, 0.3); k.add(1.0, 0.7, 0.06, C.black, 0, 0.5, 0.56); k.add(0.9, 0.06, 0.04, C.fire, 0, 0.2, 0.58); for (const x of [-0.3, 0, 0.3]) k.cyl(0.05, 0.02, 0.28, C.fire, x, 0.37, 0.57, 5); k.add(2.0, 0.08, 0.56, f.b, 0, 1.34, 0.3); k.add(1.5, 1.2, 0.06, f.b, 0, 1.9, 0.12); return k.g; };
const piano: B = (f) => {
  const k = kit(); k.add(1.86, 0.34, 1.0, f.a, 0, 0.9, 1.2); k.add(1.0, 0.34, 0.9, f.a, -0.4, 0.9, 0.55); k.add(1.7, 0.04, 0.6, f.b, 0.05, 1.08, 1.3).rotation.z = 0.12; k.add(1.7, 0.1, 0.3, C.white, 0, 0.76, 1.84); for (let i = 0; i < 14; i++) k.add(0.07, 0.02, 0.17, C.black, -0.75 + i * 0.115, 0.83, 1.8);
  for (const [x, z] of [[-0.8, 0.5], [0.8, 1.0], [-0.8, 1.7]]) k.cyl(0.05, 0.04, 0.76, f.a, x, 0.38, z, 8); k.add(0.7, 0.06, 0.34, C.woodD, 0, 0.5, 2.5 - 0.1).position.z = 1.98; k.add(0.6, 0.04, 0.3, mat('#6e2230'), 0, 0.5, 1.98); return k.g;
};
const pool: B = (f) => {
  const k = kit(); k.add(2.8, 0.16, 1.6, f.a, 0, 0.82, 1.0); k.add(2.5, 0.02, 1.3, C.cloth, 0, 0.91, 1.0); for (const [x, z] of [[-1.28, 0.3], [1.28, 0.3], [-1.28, 1.7], [1.28, 1.7]]) k.add(0.18, 0.8, 0.18, f.a, x, 0.4, z);
  for (const [x, z] of [[-1.25, 0.2], [1.25, 0.2], [-1.25, 1.8], [1.25, 1.8], [0, 0.2], [0, 1.8]]) k.cyl(0.06, 0.06, 0.02, C.black, x, 0.925, z, 8);
  const r = rng(5); for (let i = 0; i < 7; i++) k.ball(0.04, lit(['#ffd23a', '#2f6fe0', '#c8402f', '#6a3fa0', '#f4f1ea', '#3f9a54', '#2a2d38'][i]), -0.5 + (i % 4) * 0.09 + r() * 0.04, 0.95, 0.8 + Math.floor(i / 4) * 0.1); return k.g;
};
const barcart: B = (f) => { const k = kit(); for (const s of [-1, 1]) for (const sz of [0.25, 0.75]) k.add(0.03, 0.9, 0.03, f.a, s * 0.3, 0.45, sz); for (const y of [0.3, 0.85]) k.add(0.66, 0.03, 0.56, C.woodD, 0, y, 0.5); for (const [x, c] of ([[-0.2, '#2f9a54'], [-0.05, '#c8402f'], [0.1, '#d8b04a'], [0.22, '#9fd6ff']] as [number, string][])) k.cyl(0.04, 0.045, 0.26, mat(c, 0.6), x, 1.0, 0.45, 8); k.cyl(0.08, 0.07, 0.1, C.ceramic, 0.15, 0.37, 0.6); return k.g; };
const bike: B = (f) => {
  const k = kit(), fa = f.a, dk = C.dark;
  const R0: [number, number, number] = [0, 0.06, 0.2], BB: [number, number, number] = [0, 0.34, 0.5], ST: [number, number, number] = [0, 0.78, 0.34], HUB: [number, number, number] = [0, 0.36, 0.8], HB: [number, number, number] = [0, 1.0, 0.7], FF: [number, number, number] = [0, 0.06, 0.9];
  k.add(0.56, 0.05, 0.07, dk, 0, 0.03, 0.2); k.add(0.56, 0.05, 0.07, dk, 0, 0.03, 0.9);
  k.rod(R0, BB, 0.035, fa); k.rod(BB, ST, 0.035, fa); k.rod([0, 0.62, 0.4], HUB, 0.035, fa); k.rod(BB, HUB, 0.03, fa); k.rod(HUB, FF, 0.03, fa); k.rod(HUB, HB, 0.032, fa);
  const wheel = k.cyl(0.27, 0.27, 0.07, C.steel, 0, 0.36, 0.8, 24); wheel.rotation.z = Math.PI / 2; const hub = k.cyl(0.07, 0.07, 0.1, dk, 0, 0.36, 0.8, 12); hub.rotation.z = Math.PI / 2;
  k.rod([0, 0.74, 0.34], [0, 0.87, 0.32], 0.03, C.steel); k.add(0.2, 0.06, 0.28, C.black, 0, 0.9, 0.32); k.add(0.11, 0.05, 0.12, C.black, 0, 0.89, 0.52);
  k.add(0.44, 0.03, 0.03, dk, 0, 1.02, 0.7); for (const s of [-1, 1]) { k.rod([s * 0.22, 1.02, 0.7], [s * 0.22, 0.98, 0.84], 0.022, C.black); k.rod([s * 0.2, 1.02, 0.7], [s * 0.2, 1.02, 0.7], 0.02, dk); }
  k.add(0.3, 0.1, 0.08, dk, 0, 1.08, 0.72);
  for (const s of [-1, 1]) { k.cyl(0.03, 0.03, 0.04, dk, s * 0.1, 0.34, 0.5, 8).rotation.z = Math.PI / 2; k.rod([s * 0.1, 0.34, 0.5], [s * 0.17, 0.2 + (s > 0 ? 0.28 : 0), 0.5 + (s > 0 ? -0.02 : 0)], 0.022, dk); k.add(0.1, 0.03, 0.14, C.black, s * 0.19, 0.2 + (s > 0 ? 0.28 : 0), 0.5); }
  return k.g;
};

const rugTex = new Map<string, THREE.Texture>();
function rugMap(style: string, c1: string, c2: string) {
  const key = style + c1 + c2; let t = rugTex.get(key); if (t) return t;
  t = canvas(256, 256, (c, w, h) => {
    c.fillStyle = c1; c.fillRect(0, 0, w, h); c.strokeStyle = c2; c.lineWidth = 10; c.strokeRect(12, 12, w - 24, h - 24); c.lineWidth = 3; c.strokeRect(30, 30, w - 60, h - 60);
    if (style === 'pattern') { c.fillStyle = c2; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.save(); c.translate(w * (i + 0.5) / 4, h * (j + 0.5) / 4); c.rotate(Math.PI / 4); c.fillRect(-14, -14, 28, 28); c.fillStyle = c1; c.fillRect(-6, -6, 12, 12); c.fillStyle = c2; c.restore(); } }
    else if (style === 'shag') { const r = rng(3); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},.08)`; c.fillRect(r() * w, r() * h, 2, 8); } }
    else { c.fillStyle = c2; c.globalAlpha = 0.5; for (let i = 0; i < 5; i++) c.fillRect(50, 60 + i * 30, w - 100, 8); c.globalAlpha = 1; }
  }); rugTex.set(key, t); return t;
}
const rug: B = (f, o) => {
  const k = kit(), w = n(o.w, 2) - 0.12, d = n(o.d, 2) - 0.12, st = String(o.style), m = arch({ map: rugMap(st, f.c1, f.c2), color: '#ffffff', spec: 0 }), h = st === 'shag' ? 0.05 : 0.03;
  if (st === 'round') { const c = k.cyl(w / 2, w / 2, 0.03, m, 0, 0.015, d / 2 + 0.06, 32); c.scale.z = d / w; return k.g; }
  k.add(w, h, d, m, 0, h / 2, d / 2 + 0.06); return k.g;
};

/** pictures: painted canvases in frames, different for every slot they hang in */
const paint = (seed: number, W: number, H: number) => { const r = rng(seed * 97 + 3); return canvas(256, Math.max(64, Math.round(256 * H / W)), (c, cw, ch) => {
  const hue = Math.floor(r() * 360), g = c.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, `hsl(${hue} 70% 68%)`); g.addColorStop(1, `hsl(${(hue + 40) % 360} 80% 82%)`); c.fillStyle = g; c.fillRect(0, 0, cw, ch);
  c.fillStyle = `hsl(${(hue + 180) % 360} 50% 30%)`; c.beginPath(); c.moveTo(0, ch); for (let x = 0; x <= cw; x += cw / 8) c.lineTo(x, ch * (0.55 + r() * 0.3)); c.lineTo(cw, ch); c.fill();
  c.fillStyle = `hsl(${(hue + 60) % 360} 90% 85%)`; c.beginPath(); c.arc(cw * (0.2 + r() * 0.6), ch * 0.28, ch * 0.13, 0, 7); c.fill(); }); };
const art: B = (f, o, seed) => {
  const k = kit(), w = n(o.w, 1) || 1, W = w - 0.3, H = w === 3 ? 1.1 : 0.9; k.add(W + 0.1, H + 0.1, 0.04, f.a, 0, 1.55, 0.03);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: paint(seed, W, H), toneMapped: false })); p.position.set(0, 1.55, 0.056); k.g.add(p); return k.g;
};
const gallery: B = (f, _o, seed) => {
  const k = kit(); for (const [x, y, w, h] of [[-0.9, 1.6, 0.6, 0.8], [-0.1, 1.5, 0.8, 0.6], [0.8, 1.7, 0.6, 0.6], [0.8, 1.15, 0.6, 0.35]]) { k.add(w + 0.08, h + 0.08, 0.04, f.a, x, y, 0.03); const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: paint(seed + Math.round(x * 10), w, h), toneMapped: false })); p.position.set(x, y, 0.056); k.g.add(p); } return k.g;
};
const mirror: B = (f) => {
  const k = kit(); k.add(0.76, 1.16, 0.04, f.a, 0, 1.5, 0.03);
  const tex = canvas(128, 192, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#d8ecf6'); g.addColorStop(1, '#9cc0d6'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.moveTo(w * 0.15, h); c.lineTo(w * 0.45, 0); c.lineTo(w * 0.6, 0); c.lineTo(w * 0.3, h); c.fill(); });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 1.04), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); p.position.set(0, 1.5, 0.056); k.g.add(p); return k.g;
};
const clock: B = (f) => {
  const k = kit(); const rim = k.cyl(0.3, 0.3, 0.05, f.a, 0, 1.7, 0.04); rim.rotation.x = Math.PI / 2;
  const tex = canvas(128, 128, (c) => { c.fillStyle = '#f4f1ea'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#2a2d38'; c.lineWidth = 5; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(64 + Math.sin(a) * 50, 64 - Math.cos(a) * 50); c.lineTo(64 + Math.sin(a) * 58, 64 - Math.cos(a) * 58); c.stroke(); } c.lineWidth = 7; c.beginPath(); c.moveTo(64, 64); c.lineTo(88, 34); c.stroke(); c.lineWidth = 5; c.beginPath(); c.moveTo(64, 64); c.lineTo(56, 20); c.stroke(); });
  const p = new THREE.Mesh(new THREE.CircleGeometry(0.26, 24), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); p.position.set(0, 1.7, 0.067); k.g.add(p); return k.g;
};
const wshelf: B = (f, _o, seed) => {
  const k = kit(), r = rng(seed * 13 + 5); k.add(1.7, 0.04, 0.22, f.a, 0, 1.5, 0.13); for (const s of [-1, 1]) k.add(0.03, 0.16, 0.12, f.b, s * 0.6, 1.4, 0.07);
  let x = -0.7; for (let i = 0; i < 3 + Math.floor(r() * 2); i++) { const kind = Math.floor(r() * 3); if (kind === 0) { const c = 2 + Math.floor(r() * 3); for (let b = 0; b < c; b++) k.add(0.16, 0.04, 0.2, mat(['#c8402f', '#2f6fe0', '#d79b2b', '#3f9a54'][Math.floor(r() * 4)], 0.1), x + 0.1, 1.54 + b * 0.04, 0.13); x += 0.3; } else if (kind === 1) { k.cyl(0.08, 0.06, 0.16, C.pot, x + 0.08, 1.6, 0.13); k.ball(0.1, C.leaf, x + 0.08, 1.74, 0.13, 1.1); x += 0.3; } else { k.cyl(0.05, 0.07, 0.24, mat('#9fd6ff', 0.6), x + 0.07, 1.64, 0.13, 10); x += 0.24; } if (x > 0.6) break; }
  return k.g;
};
const sconce: B = (f) => { const k = kit(); k.add(0.1, 0.3, 0.03, f.a, 0, 1.8, 0.02); k.add(0.03, 0.03, 0.14, f.a, 0, 1.8, 0.09); k.cyl(0.07, 0.11, 0.18, C.lamp, 0, 1.9, 0.17, 12); return k.g; };
const neon: B = (f) => {
  const k = kit(); k.add(1.7, 0.7, 0.04, C.black, 0, 1.7, 0.03);
  const tex = canvas(256, 104, (c, w, h) => { c.fillStyle = '#16121e'; c.fillRect(0, 0, w, h); c.font = '700 64px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ff4fa0'; c.shadowBlur = 16; c.fillStyle = '#ffd0e6'; c.strokeStyle = '#ff4fa0'; c.lineWidth = 4; c.strokeText('HOME', w / 2, h / 2 + 4); c.fillText('HOME', w / 2, h / 2 + 4); });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.65), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); p.position.set(0, 1.7, 0.056); k.g.add(p); void f; return k.g;
};
void lampOn;
export const DECOR: Record<string, B> = { toilet, vanity, shower, bath, washer, plant, lamp, easel, cheval, statue, vase, screen, tank, fire, piano, pool, barcart, bike, rug, art, gallery, mirror, clock, wshelf, sconce, neon };
