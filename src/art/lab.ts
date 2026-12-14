import * as THREE from 'three';
import { arch } from './toon.ts';
import { canvas, rng } from './kit.ts';
import { INK } from './tokens.ts';
import type { WingCtx } from './wing.ts';
import { blueprintBoard, tableTexture } from './clutter.ts';

/**
 * The R&D lab: the fourth expansion, an upper floor above the inventory wing (right of the garage). Blueprint wall, a test rig with an engine, a scale model under glass, a server rack and
 * a lab bench. Same rules as the other wings; the upper floor covers only the back of its stack (z -4.6..-0.2) and a glass wall overlooks the garage. Built at its final x; the diorama lifts it.
 */
export const LAB_X0 = 6.5, LAB_X1 = 13.5;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UZ1 = -0.2;

export function buildLab(k: WingCtx) {
  const { M, HD, HT, box, cyl } = k, W = k.wing, cx = (LAB_X0 + LAB_X1) / 2, len = LAB_X1 - LAB_X0, r = rng(97), DEP = UZ1 + HD, zc = (UZ1 - HD) / 2;
  const glow = new THREE.MeshBasicMaterial({ color: '#7be0ff', toneMapped: false }), led = [0, 1, 2].map((i) => new THREE.MeshBasicMaterial({ color: ['#5be37a', '#ffb21e', '#7be0ff'][i], toneMapped: false }));
  const plane = (w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true; W.add(m); return m; };

  // ---------- floor (pale epoxy with a teal border), plinth, back wall, window
  const epoxy = canvas(512, 512, (c, w, h) => { c.fillStyle = '#c9d2de'; c.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '60,76,104'},${0.04 + r() * 0.06})`; c.fillRect(r() * w, r() * h, 2 + r() * 8, 2); } c.strokeStyle = 'rgba(60,76,104,.35)'; c.lineWidth = 3; c.strokeRect(0, 0, w, h); });
  epoxy.wrapS = epoxy.wrapT = THREE.RepeatWrapping;
  const fl = box(len, 0.5, DEP, arch({ map: epoxy, color: '#ffffff', spec: 0.1 }), cx, -0.25, zc); { const a = (fl.geometry as THREE.BoxGeometry).attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * 3, a.getY(i) * 3); }
  box(len + 0.15, 0.55, DEP + 0.3, M.plinth, cx - 0.075, -0.8, zc); box(len + 0.19, 0.07, DEP + 0.34, M.trim, cx - 0.095, -0.5, zc);
  box(len, HT, 0.3, M.wall, cx, HT / 2, -HD, true); box(len - 0.1, 1.15, 0.34, M.wain, cx + 0.03, 0.58, -HD + 0.04); box(len - 0.2, 0.08, 0.36, M.trim, cx - 0.06, 1.18, -HD + 0.06); box(len + 0.4, 0.14, 0.4, M.trim, cx - 0.22, HT + 0.07, -HD);
  for (const x of [7.8, 11.6]) { box(0.28, 0.36, 1.7, M.steel, x, HT - 0.05, -HD + 0.85); box(0.3, 0.06, 1.7, M.trim, x, HT + 0.16, -HD + 0.85); }
  box(len - 0.2, 0.2, 0.18, M.steel, cx, HT - 0.4, -2.9); k.lamp(8.6, -2.9); k.lamp(11.8, -2.9);
  const wx = 12.5; plane(1.3, 1.3, new THREE.MeshBasicMaterial({ map: k.skyTex, toneMapped: false }), wx, 3.0, -HD + 0.17); box(1.5, 0.1, 0.14, M.steel, wx, 2.3, -HD + 0.2); box(1.5, 0.1, 0.14, M.steel, wx, 3.7, -HD + 0.2); for (const x of [wx - 0.7, wx + 0.7]) box(0.1, 1.5, 0.14, M.steel, x, 3.0, -HD + 0.2);
  // glass wall on the side that overlooks the garage
  const px = LAB_X0 + 0.1, z0 = -HD + 0.15, l = UZ1 - z0, zm = (z0 + UZ1) / 2;
  box(0.2, 1.0, l, M.wain, px, 0.5, zm); box(0.24, 0.06, l, M.trim, px, 1.03, zm); const glass = box(0.05, 2.3, l, M.glass, px, 2.2, zm); glass.castShadow = false; box(0.12, 0.09, l, M.steel, px, 3.4, zm);
  for (let z = z0; z <= UZ1 + 0.01; z += l / Math.round(l / 1.6)) box(0.1, 2.4, 0.1, M.steel, px, 2.2, z);

  // ---------- blueprint wall with a frame, and the lab bench beneath it (drawers on its front, a painted top)
  const bx = 9.2, by = 2.8, bw = 3.2, bh = 1.8; box(bw + 0.24, bh + 0.24, 0.12, M.steel, bx, by, -HD + 0.14); const bp = plane(bw, bh, k.lit(canvas(1024, 576, blueprintBoard), 1.25), bx, by, -HD + 0.215); k.flat.push(bp);
  box(3.2, 0.8, 0.55, M.steel, bx, 0.4, -HD + 0.5); box(3.3, 0.06, 0.62, M.cream, bx, 0.83, -HD + 0.5); for (const dx of [-1.0, 0, 1.0]) { box(0.92, 0.5, 0.02, M.steelL, bx + dx, 0.42, -HD + 0.79); box(0.3, 0.04, 0.03, M.dark, bx + dx, 0.5, -HD + 0.81); }
  const top = plane(3.2, 0.52, k.lit(canvas(1800, 300, tableTexture), 1.2), bx, 0.865, -HD + 0.5, -Math.PI / 2); k.flat.push(top);

  // ---------- test rig: a frame with an engine on it, a glowing intake and a red cowl ring
  const rx = 11.7, rz = -1.9;
  box(1.6, 0.1, 1.3, M.steel, rx, 0.05, rz); for (const [dx, dz] of [[-0.7, -0.55], [0.7, -0.55], [-0.7, 0.55], [0.7, 0.55]]) box(0.08, 1.3, 0.08, M.steelL, rx + dx, 0.7, rz + dz);
  box(1.6, 0.08, 0.08, M.steelL, rx, 1.34, rz + 0.55); box(1.6, 0.08, 0.08, M.steelL, rx, 1.34, rz - 0.55); box(0.08, 0.08, 1.1, M.steelL, rx - 0.7, 1.34, rz); box(0.08, 0.08, 1.1, M.steelL, rx + 0.7, 1.34, rz);
  const eng = cyl(0.34, 0.34, 1.1, M.steelL, rx, 0.95, rz); eng.rotation.z = Math.PI / 2; const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.07, 8, 20), M.red); ring.rotation.y = Math.PI / 2; ring.position.set(rx - 0.4, 0.95, rz); ring.castShadow = true; W.add(ring);
  const fan = cyl(0.26, 0.26, 0.06, glow, rx - 0.58, 0.95, rz); fan.rotation.z = Math.PI / 2; fan.castShadow = false; const cowl = cyl(0.4, 0.34, 0.3, M.dark, rx + 0.45, 0.95, rz); cowl.rotation.z = Math.PI / 2;

  // ---------- a scale model of the car on a pedestal under a glass case
  const mx = 7.9, mz = -1.4;
  cyl(0.38, 0.44, 0.85, M.dark, mx, 0.43, mz); box(0.95, 0.1, 0.34, M.red, mx, 0.95, mz); box(0.45, 0.14, 0.2, M.cream, mx + 0.1, 1.05, mz); box(0.1, 0.22, 0.4, M.red, mx - 0.4, 1.05, mz); box(0.4, 0.05, 0.1, M.steelL, mx + 0.5, 0.95, mz); for (const dz of [-0.2, 0.2]) cyl(0.07, 0.07, 0.3, M.teal, mx - 0.1, 0.9, mz + dz).rotation.z = Math.PI / 2;
  const dome = box(1.15, 0.55, 0.6, M.glass, mx, 1.15, mz); dome.castShadow = false;

  // ---------- server rack with rows of status lights on its front
  box(0.75, 2.3, 0.7, M.dark, 13.0, 1.15, -3.9); for (let i = 0; i < 9; i++) { box(0.62, 0.08, 0.02, M.steel, 13.0, 0.35 + i * 0.22, -3.54); for (let j = 0; j < 4; j++) box(0.05, 0.04, 0.02, led[(i + j) % 3], 12.8 + j * 0.1, 0.35 + i * 0.22, -3.53); }
  void INK;
  return {
    /** the lead stands at the blueprint wall with her back to the camera; the technician stands at the test rig facing away from it */
    lead: { x: 9.2, z: -3.2, yaw: Math.PI, look: v3(9.2, 2.6, -HD + 0.3) },
    tech: { x: rx, z: rz + 1.0, yaw: Math.PI, look: v3(rx, 1.0, rz) },
    centre: v3(cx, 1.1, 0),
  };
}
