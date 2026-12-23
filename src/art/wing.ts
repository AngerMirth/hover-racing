import * as THREE from 'three';
import { arch } from './toon.ts';
import { canvas, rng } from './kit.ts';
import { INK } from './tokens.ts';
import { rugTexture, tableTexture, vendingFront } from './clutter.ts';

/**
 * The staff wing: the first facility expansion. A lounge, kitchenette and meeting table beside the garage, on the open left side, behind a low glazed partition. Pure presentation:
 * built into its own group that the diorama shows or hides (the facility level), baked like the room. Only the back wall stands; the left and front stay open (cutaway), as in the garage.
 */
export const WING_X0 = -13.5, WING_X1 = -6.5;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export interface WingCtx {
  wing: THREE.Group; M: Record<string, THREE.Material>; HD: number; HT: number;
  box: (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, uv?: boolean) => THREE.Mesh;
  cyl: (rt: number, rb: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg?: number) => THREE.Mesh;
  lit: (map: THREE.Texture, gain?: number, alpha?: boolean) => THREE.Material;
  skyTex: THREE.Texture; lamp: (x: number, z: number) => void; flat: THREE.Object3D[];
  /** the player's car number (the pit lane paints it on their box) */ num?: number;
}

export function buildWing(k: WingCtx) {
  const { M, HD, HT, box, cyl } = k, W = k.wing, cx = (WING_X0 + WING_X1) / 2, len = WING_X1 - WING_X0, r = rng(23);
  const orange = arch({ color: '#e8742a', spec: 0.2 }), orangeL = arch({ color: '#f59a4a', spec: 0.2 }), leaf = arch({ color: '#3f9a58', spec: 0.1 }), leafL = arch({ color: '#6cc47a', spec: 0.1 }), pot = arch({ color: '#c8402f', spec: 0.2 });
  const plane = (w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true; W.add(m); return m; };

  // ---------- floor (warm wood), plinth, back wall with a window
  const floorTex = canvas(512, 512, (c, w, h) => { c.fillStyle = '#b58656'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 128) { c.fillStyle = 'rgba(60,34,12,.5)'; c.fillRect(0, y, w, 4); for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(60,34,12,.4)'; c.fillRect(((i * 131 + y * 3) % w), y, 3, 128); } } for (let i = 0; i < 380; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,235,200' : '70,40,14'},${0.04 + r() * 0.08})`; c.fillRect(r() * w, r() * h, 20 + r() * 80, 2); } });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  const fl = box(len, 0.5, HD * 2, arch({ map: floorTex, color: '#ffffff', spec: 0 }), cx, -0.25, 0); { const a = (fl.geometry as THREE.BoxGeometry).attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * 3.5, a.getY(i) * 4.6); }
  box(len + 0.15, 0.55, HD * 2 + 0.3, M.plinth, cx - 0.075, -0.8, 0); box(len + 0.19, 0.06, HD * 2 + 0.30, M.trim, cx - 0.095, -0.5, 0);
  box(len, HT, 0.3, M.wall, cx, HT / 2, -HD, true); box(len - 0.1, 1.15, 0.34, M.wain, cx + 0.03, 0.58, -HD + 0.04); box(len - 0.2, 0.08, 0.36, M.trim, cx - 0.06, 1.18, -HD + 0.06); box(len + 0.4, 0.14, 0.4, M.trim, cx - 0.22, HT + 0.07, -HD);
  const win = plane(3.0, 1.45, new THREE.MeshBasicMaterial({ map: k.skyTex, toneMapped: false }), -11.2, 2.9, -HD + 0.17);
  for (const y of [2.9 - 0.77, 2.9 + 0.77]) box(3.2, 0.1, 0.14, M.steel, -11.2, y, -HD + 0.2); for (const x of [-11.2 - 1.55, -11.2 + 1.55, -11.2]) box(0.1, 1.55, 0.14, M.steel, x, 2.9, -HD + 0.2); void win;
  // roof stubs and a lamp rail, like the garage
  for (const x of [-12.2, -8.6]) { box(0.28, 0.36, 1.7, M.steel, x, HT - 0.05, -HD + 0.85); box(0.3, 0.06, 1.7, M.trim, x, HT + 0.16, -HD + 0.85); }
  box(len - 0.2, 0.2, 0.18, M.steel, cx, HT - 0.4, -2.9); k.lamp(-11.6, -2.9); k.lamp(-8.4, -2.9);

  // ---------- low glazed partition with a doorway (z 1.4..3.0), between the garage and the wing
  const px = WING_X1 - 0.1;
  for (const [z0, z1] of [[-HD + 0.15, 1.4], [3.0, HD - 0.1]] as const) {
    const l = z1 - z0, zc = (z0 + z1) / 2; box(0.2, 1.0, l, M.wain, px, 0.5, zc); box(0.24, 0.06, l, M.trim, px, 1.03, zc);
    const glass = box(0.05, 1.4, l, M.glass, px, 1.75, zc); glass.castShadow = false; box(0.12, 0.09, l, M.steel, px, 2.5, zc);
    for (let z = z0; z <= z1 + 0.01; z += l / Math.max(1, Math.round(l / 1.6))) box(0.1, 1.5, 0.1, M.steel, px, 1.75, z);
  }

  // ---------- lounge: sofa on the back wall, rug and coffee table
  const rug = plane(3.4, 2.2, k.lit(canvas(1024, 660, rugTexture), 1.3), -11.2, 0.018, -2.8, -Math.PI / 2); k.flat.push(rug);
  box(2.3, 0.42, 0.75, orange, -11.2, 0.23, -3.8); box(2.3, 0.6, 0.25, orange, -11.2, 0.72, -4.3); for (const x of [-11.75, -10.65]) { box(1.05, 0.12, 0.7, orangeL, x, 0.52, -3.8); box(1.0, 0.42, 0.16, orangeL, x, 0.72, -4.1).rotation.x = -0.12; }
  for (const x of [-12.5, -9.9]) box(0.25, 0.64, 0.95, orange, x, 0.34, -3.9);
  box(1.1, 0.06, 0.65, M.wood, -11.2, 0.36, -2.7); for (const [dx, dz] of [[-0.45, -0.25], [0.45, -0.25], [-0.45, 0.25], [0.45, 0.25]]) box(0.06, 0.34, 0.06, M.dark, -11.2 + dx, 0.17, -2.7 + dz);
  cyl(0.07, 0.065, 0.12, M.cream, -11.4, 0.45, -2.7); cyl(0.07, 0.065, 0.12, M.red, -10.9, 0.45, -2.6); box(0.3, 0.02, 0.22, M.blue, -11.1, 0.4, -2.85).rotation.y = 0.3;

  // ---------- vending machine (painted front), kitchenette counter with a coffee machine, and a fridge
  box(1.0, 1.95, 0.8, M.dark, -13.0, 0.98, -4.05); const vf = plane(0.88, 1.6, k.lit(canvas(384, 700, vendingFront), 1.3), -13.0, 1.0, -3.645); k.flat.push(vf);
  box(2.0, 0.88, 0.65, M.cream, -8.5, 0.44, -4.12); box(2.1, 0.06, 0.72, M.wood, -8.5, 0.91, -4.1); for (const x of [-9.1, -8.5, -7.9]) box(0.5, 0.5, 0.02, M.wain, x, 0.45, -3.79);
  box(0.46, 0.52, 0.4, M.dark, -9.0, 1.2, -4.2); box(0.1, 0.1, 0.1, M.red, -8.9, 1.32, -3.98); cyl(0.04, 0.04, 0.1, M.steelL, -9.0, 1.02, -3.95); cyl(0.07, 0.065, 0.12, M.cream, -9.0, 0.98, -3.9);
  cyl(0.13, 0.15, 0.3, M.steelL, -8.2, 1.09, -4.15); cyl(0.07, 0.065, 0.12, M.teal, -7.8, 0.99, -3.95); box(0.5, 0.02, 0.35, M.dark, -8.1, 0.95, -3.95);
  box(2.1, 0.75, 0.4, M.wood, -8.5, 2.6, -4.25); for (const x of [-9.2, -8.5, -7.8]) box(0.62, 0.62, 0.02, M.wain, x, 2.6, -4.03);
  box(0.8, 1.8, 0.7, M.steelL, -7.0, 0.9, -4.1); box(0.78, 0.04, 0.02, M.dark, -7.0, 1.2, -3.74); box(0.05, 0.4, 0.04, M.dark, -6.72, 1.5, -3.72); box(0.05, 0.4, 0.04, M.dark, -6.72, 0.7, -3.72);

  // ---------- meeting table with painted top and six chairs
  const tx = -9.9, tz = 0.5;
  box(2.3, 0.07, 1.05, M.cream, tx, 0.77, tz); const top = plane(2.3, 1.05, k.lit(canvas(1400, 640, tableTexture), 1.2), tx, 0.808, tz, -Math.PI / 2); k.flat.push(top);
  for (const [dx, dz] of [[-1.05, -0.45], [1.05, -0.45], [-1.05, 0.45], [1.05, 0.45]]) box(0.07, 0.74, 0.07, M.steel, tx + dx, 0.37, tz + dz);
  for (const [dx, dz, side] of [[-0.75, 0.95, 1], [0, 0.95, 1], [0.75, 0.95, 1], [-0.75, -0.0 - 0.95, -1], [0, -0.95, -1], [0.75, -0.95, -1]] as const) {
    const cxp = tx + dx, czp = tz + dz + (side < 0 ? 0 : 0); cyl(0.04, 0.04, 0.42, M.dark, cxp, 0.21, czp); box(0.46, 0.06, 0.46, M.teal, cxp, 0.46, czp); box(0.46, 0.5, 0.06, M.teal, cxp, 0.78, czp + side * 0.2);
  }

  // ---------- plants
  for (const [x, z] of [[-9.8, -4.0], [-13.0, 3.7], [-7.1, 3.8]] as const) { cyl(0.22, 0.17, 0.4, pot, x, 0.2, z); for (const [dx, dy, dz, s, m] of [[0, 0.78, 0, 0.3, leaf], [-0.14, 0.62, 0.08, 0.2, leafL], [0.15, 0.7, -0.06, 0.22, leafL]] as const) { const o = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), m); o.position.set(x + dx, dy, z + dz); o.castShadow = true; o.receiveShadow = true; W.add(o); } }

  // a notice on the partition's door frame and a team photo wall above the counter: kept out; the wing stays readable at this camera distance
  void INK;
  return {
    /** where the two staff stand and what they look at */
    engineer: { x: -8.45, z: 0.4, yaw: -Math.PI / 2, look: v3(tx, 0.9, tz) },
    barista: { x: -8.6, z: -3.4, yaw: Math.PI, look: v3(-8.6, 1.2, -4.1) },
    centre: v3(cx, 1.1, 0),
  };
}
