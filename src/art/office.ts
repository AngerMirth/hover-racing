import * as THREE from 'three';
import { toon } from './toon.ts';
import { canvas, rng } from './kit.ts';
import type { WingCtx } from './wing.ts';
import { strategyBoard } from './clutter.ts';

/**
 * The office wing: the second facility expansion, left of the staff wing. A team manager's standing desk, a strategy wall (season plan, ladder, sticky notes, empty sponsor slots),
 * filing and a water cooler, behind a glazed partition. Same rules as the staff wing: its own group, baked once, cutaway (only the back wall stands). Detail always goes on faces the
 * camera can see (the front, +z, and the left, -x), never on the right or back faces.
 */
export const OFFICE_X0 = -20.5, OFFICE_X1 = -13.5;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** the upper floor covers only the back of the stack (z -4.6..-0.2), so the ground floor below stays visible from the fixed camera */
const UZ1 = -0.2;

export function buildOffice(k: WingCtx) {
  const { M, HD, HT, box, cyl } = k, W = k.wing, cx = (OFFICE_X0 + OFFICE_X1) / 2, len = OFFICE_X1 - OFFICE_X0, r = rng(61);
  const leaf = toon({ color: '#3f9a58', spec: 0.1 }), leafL = toon({ color: '#6cc47a', spec: 0.1 }), pot = toon({ color: '#2f6fe0', spec: 0.2 }), blueGlass = toon({ color: '#9fd8ff', spec: 0.4 });
  const plane = (w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true; W.add(m); return m; };

  // ---------- floor (slate-blue carpet), plinth, back wall with a window
  const carpet = canvas(512, 512, (c, w, h) => { c.fillStyle = '#4a5a7a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '200,215,240' : '16,24,44'},${0.05 + r() * 0.08})`; c.fillRect(r() * w, r() * h, 3 + r() * 10, 2); } c.strokeStyle = 'rgba(16,24,44,.3)'; c.lineWidth = 3; for (let x = 0; x < w; x += 128) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 128) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } });
  carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping; const carpetC = toon({ map: carpet, color: '#ffffff', spec: 0 });
  const DEP = UZ1 + HD, zc = (UZ1 - HD) / 2; const fl = box(len, 0.5, DEP, carpetC, cx, -0.25, zc); { const a = (fl.geometry as THREE.BoxGeometry).attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * 3.5, a.getY(i) * 3.0); }
  box(len + 0.15, 0.55, DEP + 0.3, M.plinth, cx - 0.075, -0.8, zc); box(len + 0.19, 0.07, DEP + 0.34, M.trim, cx - 0.095, -0.5, zc);
  box(len, HT, 0.3, M.wall, cx, HT / 2, -HD, true); box(len - 0.1, 1.15, 0.34, M.wain, cx + 0.03, 0.58, -HD + 0.04); box(len - 0.2, 0.08, 0.36, M.trim, cx - 0.06, 1.18, -HD + 0.06); box(len + 0.4, 0.14, 0.4, M.trim, cx - 0.22, HT + 0.07, -HD);
  const wx = -19.3; plane(2.1, 1.5, new THREE.MeshBasicMaterial({ map: k.skyTex, toneMapped: false }), wx, 2.9, -HD + 0.17);
  for (const y of [2.9 - 0.8, 2.9 + 0.8]) box(2.3, 0.1, 0.14, M.steel, wx, y, -HD + 0.2); for (const x of [wx - 1.1, wx + 1.1, wx]) box(0.1, 1.6, 0.14, M.steel, x, 2.9, -HD + 0.2);
  for (const x of [-19.4, -15.8]) { box(0.28, 0.36, 1.7, M.steel, x, HT - 0.05, -HD + 0.85); box(0.3, 0.06, 1.7, M.trim, x, HT + 0.16, -HD + 0.85); }
  box(len - 0.2, 0.2, 0.18, M.steel, cx, HT - 0.4, -2.9); k.lamp(-18.6, -2.9); k.lamp(-15.4, -2.9);

  // ---------- a glass wall along the side that overlooks the garage (the garage is open to its roof): wainscot, tall glazing, a top rail and posts
  const px = OFFICE_X1 - 0.1, z0 = -HD + 0.15, l = UZ1 - z0, zm = (z0 + UZ1) / 2;
  box(0.2, 1.0, l, M.wain, px, 0.5, zm); box(0.24, 0.06, l, M.trim, px, 1.03, zm); const glass = box(0.05, 2.3, l, M.glass, px, 2.2, zm); glass.castShadow = false; box(0.12, 0.09, l, M.steel, px, 3.4, zm);
  for (let z = z0; z <= UZ1 + 0.01; z += l / Math.round(l / 1.6)) box(0.1, 2.4, 0.1, M.steel, px, 2.2, z);

  // ---------- the strategy wall: a thick frame in 3D with the painted board inside it
  const bx = -15.8, by = 2.75, bw = 3.2, bh = 1.8;
  box(bw + 0.24, bh + 0.24, 0.12, M.steel, bx, by, -HD + 0.14); const board = plane(bw, bh, k.lit(canvas(1024, 576, strategyBoard), 1.25), bx, by, -HD + 0.215); k.flat.push(board);
  box(bw + 0.2, 0.06, 0.2, M.trim, bx, by - bh / 2 - 0.16, -HD + 0.22);

  // ---------- credenza under the board: drawers on the front, a plant and a printer on top
  box(3.1, 0.8, 0.55, M.steel, bx, 0.4, -HD + 0.5); box(3.2, 0.06, 0.62, M.wood, bx, 0.83, -HD + 0.5);
  for (const dx of [-1.0, 0, 1.0]) { box(0.92, 0.5, 0.02, M.steelL, bx + dx, 0.42, -HD + 0.79); box(0.3, 0.04, 0.03, M.dark, bx + dx, 0.5, -HD + 0.81); }
  box(0.6, 0.3, 0.42, M.cream, bx + 0.9, 1.04, -HD + 0.5); box(0.45, 0.03, 0.05, M.dark, bx + 0.9, 1.0, -HD + 0.72);
  cyl(0.18, 0.14, 0.3, pot, bx - 1.1, 1.02, -HD + 0.5); for (const [dx, dy, s, m] of [[0, 1.4, 0.26, leaf], [-0.12, 1.28, 0.17, leafL], [0.13, 1.34, 0.18, leafL]] as const) { const o = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), m); o.position.set(bx - 1.1 + dx, dy, -HD + 0.5); o.castShadow = true; W.add(o); }

  // ---------- the manager's standing desk: the person stands behind it facing the camera; the laptop shows its back
  const dx0 = -17.7, dz0 = -1.8;
  box(2.1, 0.07, 0.9, M.wood, dx0, 0.96, dz0); box(0.07, 0.92, 0.8, M.steel, dx0 - 0.95, 0.46, dz0); box(0.07, 0.92, 0.8, M.steel, dx0 + 0.95, 0.46, dz0); box(1.9, 0.5, 0.04, M.steel, dx0, 0.62, dz0 - 0.38);
  box(0.58, 0.02, 0.4, M.dark, dx0 - 0.1, 1.01, dz0 + 0.02); box(0.56, 0.38, 0.025, M.dark, dx0 - 0.1, 1.22, dz0 + 0.2).rotation.x = -0.2; box(0.54, 0.34, 0.01, M.steelL, dx0 - 0.1, 1.22, dz0 + 0.21).rotation.x = -0.2;
  box(0.34, 0.02, 0.26, M.blue, dx0 + 0.6, 1.01, dz0 + 0.1).rotation.y = 0.25; box(0.26, 0.02, 0.2, M.cream, dx0 + 0.5, 1.02, dz0 - 0.18).rotation.y = -0.2; cyl(0.07, 0.065, 0.12, M.red, dx0 + 0.85, 1.06, dz0 + 0.2);
  // two visitor chairs facing the desk (their backs to the camera, seats toward the desk)
  for (const cxp of [-18.4, -17.0]) { const cz = -0.65; cyl(0.04, 0.04, 0.42, M.dark, cxp, 0.21, cz); box(0.46, 0.06, 0.46, M.red, cxp, 0.46, cz); box(0.46, 0.5, 0.06, M.red, cxp, 0.78, cz + 0.2); }

  // ---------- water cooler, filing cabinets, bin and plants
  box(0.5, 0.9, 0.45, M.steelL, -14.3, 0.45, -3.95); box(0.4, 0.04, 0.02, M.dark, -14.3, 0.7, -3.71); cyl(0.17, 0.17, 0.45, blueGlass, -14.3, 1.13, -3.95); cyl(0.17, 0.2, 0.08, M.steelL, -14.3, 0.94, -3.95);
  for (const x of [-20.0, -19.35]) { box(0.6, 1.3, 0.55, M.steel, x, 0.65, -4.0); for (const y of [0.35, 0.75, 1.1]) { box(0.5, 0.26, 0.02, M.steelL, x, y, -3.71); box(0.2, 0.04, 0.03, M.dark, x, y + 0.04, -3.69); } }
  cyl(0.17, 0.14, 0.4, M.dark, -13.9, 0.2, -0.6);
  for (const [x, z] of [[-20.1, -0.55], [-14.3, -0.6]] as const) { cyl(0.22, 0.17, 0.4, pot, x, 0.2, z); for (const [dx, dy, dz, s, m] of [[0, 0.78, 0, 0.3, leaf], [-0.14, 0.62, 0.08, 0.2, leafL], [0.15, 0.7, -0.06, 0.22, leafL]] as const) { const o = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), m); o.position.set(x + dx, dy, z + dz); o.castShadow = true; o.receiveShadow = true; W.add(o); } }
  return {
    /** the manager stands behind the desk facing the camera; the planner stands at the strategy wall with her back to the camera */
    manager: { x: dx0, z: dz0 - 0.75, yaw: 0, look: v3(dx0 - 0.1, 1.15, dz0 + 0.3) },
    planner: { x: bx + 0.4, z: -HD + 1.5, yaw: Math.PI, look: v3(bx, 2.4, -HD + 0.3) },
    centre: v3(cx, 1.1, 0),
  };
}
