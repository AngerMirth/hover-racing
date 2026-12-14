import * as THREE from 'three';
import { toon } from './toon.ts';
import { canvas, rng } from './kit.ts';
import { INK } from './tokens.ts';
import type { WingCtx } from './wing.ts';

/**
 * The inventory wing: the third facility expansion, right of the garage (shifted into place by the diorama). Tall parts racks full of boxes along the back wall, a counter where stock is checked in and out, pallets and drums,
 * a pallet jack and tyres, behind a glazed partition. Same rules as the other wings (own group, baked once, cutaway) and the same view rule: detail only on front (+z) and left (-x) faces.
 */
export const INV_X0 = -27.5, INV_X1 = -20.5;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function buildInventory(k: WingCtx) {
  const { M, HD, HT, box, cyl } = k, W = k.wing, cx = (INV_X0 + INV_X1) / 2, len = INV_X1 - INV_X0, r = rng(83);
  const drum = toon({ color: '#2f6fe0', spec: 0.3 }), drumR = toon({ color: '#c8402f', spec: 0.3 }), cardboard = toon({ color: '#c99a5e', spec: 0.1 }), cardboardD = toon({ color: '#a97a42', spec: 0.1 }), crateT = toon({ color: '#14c4b8', spec: 0.15 }), crateY = toon({ color: '#f2a900', spec: 0.15 }), crateB = toon({ color: '#6a7fa8', spec: 0.15 });
  const boxMats = [cardboard, cardboard, cardboardD, crateT, crateY, crateB, M.cream];
  const plane = (w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true; W.add(m); return m; };

  // ---------- floor (sealed concrete), plinth, back wall with a small window
  const slab = canvas(512, 512, (c, w, h) => { c.fillStyle = '#8a92a2'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1100; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '230,236,248' : '30,36,52'},${0.04 + r() * 0.07})`; c.fillRect(r() * w, r() * h, 2 + r() * 9, 2); } c.strokeStyle = 'rgba(30,36,52,.4)'; c.lineWidth = 4; c.strokeRect(0, 0, w, h); });
  slab.wrapS = slab.wrapT = THREE.RepeatWrapping;
  const fl = box(len, 0.5, HD * 2, toon({ map: slab, color: '#ffffff', spec: 0 }), cx, -0.25, 0); { const a = (fl.geometry as THREE.BoxGeometry).attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * 2.5, a.getY(i) * 3.2); }
  box(len + 0.15, 0.55, HD * 2 + 0.3, M.plinth, cx - 0.075, -0.8, 0); box(len + 0.19, 0.06, HD * 2 + 0.30, M.trim, cx - 0.095, -0.5, 0);
  box(len, HT, 0.3, M.wall, cx, HT / 2, -HD, true); box(len - 0.1, 1.15, 0.34, M.wain, cx + 0.03, 0.58, -HD + 0.04); box(len - 0.2, 0.08, 0.36, M.trim, cx - 0.06, 1.18, -HD + 0.06); box(len + 0.4, 0.14, 0.4, M.trim, cx - 0.22, HT + 0.07, -HD);
  for (const x of [-26.6, -22.6]) { box(0.28, 0.36, 1.7, M.steel, x, HT - 0.05, -HD + 0.85); box(0.3, 0.06, 1.7, M.trim, x, HT + 0.16, -HD + 0.85); }
  box(len - 0.2, 0.2, 0.18, M.steel, cx, HT - 0.4, -2.9); k.lamp(-25.8, -2.9); k.lamp(-22.2, -2.9);
  // the department sign above the racks (painted): dark plate, big yellow lettering, inked
  const sign = plane(3.4, 0.62, k.lit(canvas(1024, 190, (c, w, h) => { c.fillStyle = '#23283a'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2a900'; c.font = '800 118px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('INVENTORY', w / 2, h / 2 + 6); c.strokeStyle = INK; c.lineWidth = 14; c.strokeRect(0, 0, w, h); }), 1.2), -24.4, 4.35, -HD + 0.17); k.flat.push(sign);
  const wx = -21.6; plane(1.2, 1.3, new THREE.MeshBasicMaterial({ map: k.skyTex, toneMapped: false }), wx, 3.0, -HD + 0.17); box(1.4, 0.1, 0.14, M.steel, wx, 2.3, -HD + 0.2); box(1.4, 0.1, 0.14, M.steel, wx, 3.7, -HD + 0.2); for (const x of [wx - 0.65, wx + 0.65]) box(0.1, 1.5, 0.14, M.steel, x, 3.0, -HD + 0.2);

  // ---------- partition to the garage (doorway z 1.4..3.0)
  const px = INV_X0 + 0.1;
  for (const [z0, z1] of [[-HD + 0.15, 1.4], [3.0, HD - 0.1]] as const) {
    const l = z1 - z0, zc = (z0 + z1) / 2; box(0.2, 1.0, l, M.wain, px, 0.5, zc); box(0.24, 0.06, l, M.trim, px, 1.03, zc);
    const glass = box(0.05, 1.4, l, M.glass, px, 1.75, zc); glass.castShadow = false; box(0.12, 0.09, l, M.steel, px, 2.5, zc);
    for (let z = z0; z <= z1 + 0.01; z += l / Math.max(1, Math.round(l / 1.6))) box(0.1, 1.5, 0.1, M.steel, px, 1.75, z);
  }

  // ---------- parts racks along the back wall: steel uprights and shelf boards, boxes of mixed size and colour on every level
  const rz = -HD + 0.62, ups = [-27.1, -24.9, -22.7], levels = [0.32, 1.22, 2.12, 3.02];
  for (const x of ups) { box(0.1, 3.5, 0.1, M.steelL, x, 1.75, rz - 0.3); box(0.1, 3.5, 0.1, M.steelL, x, 1.75, rz + 0.3); }
  for (let b = 0; b < 2; b++) {
    const x0 = ups[b] + 0.1, x1 = ups[b + 1] - 0.1;
    for (const y of levels) {
      box(x1 - x0 + 0.2, 0.06, 0.66, M.steel, (x0 + x1) / 2, y, rz);
      let x = x0 + 0.04; while (x < x1 - 0.3) { const w = 0.38 + r() * 0.3, h = 0.3 + r() * 0.4, d = 0.42 + r() * 0.16; if (x + w > x1) break; const m = boxMats[Math.floor(r() * boxMats.length)]; box(w, h, d, m, x + w / 2, y + 0.03 + h / 2, rz + 0.04 + (0.5 - d) * 0.1); if (r() < 0.45 && h < 0.5) box(w * 0.85, 0.28, d * 0.85, boxMats[Math.floor(r() * boxMats.length)], x + w / 2, y + 0.03 + h + 0.14, rz + 0.04); x += w + 0.06 + r() * 0.12; }
    }
  }
  // aisle markings: yellow bay outlines for pallets, painted into one decal
  const decal = plane(6.4, 3.6, k.lit(canvas(960, 540, (c, w, h) => { c.strokeStyle = '#f2a900'; c.lineWidth = 9; c.setLineDash([46, 24]); for (const [x, y, ww, hh] of [[40, 40, 330, 270], [500, 40, 330, 270]]) c.strokeRect(x, y, ww, hh); c.setLineDash([]); c.fillStyle = 'rgba(242,169,0,.9)'; for (let i = 0; i < 18; i++) c.fillRect(i * 54, h - 36, 30, 14); }, ), 1.05, true), cx - 0.1, 0.014, -0.7, -Math.PI / 2); k.flat.push(decal);

  // ---------- pallets: boxes stacked high, blue drums, and tyres
  const pallet = (x: number, z: number, rot = 0) => { box(1.15, 0.12, 0.95, M.wood, x, 0.07, z).rotation.y = rot; };
  pallet(-25.0, -1.5); for (const [dx, dz, y] of [[-0.27, -0.2, 0], [0.27, -0.2, 0], [-0.27, 0.22, 0], [0.27, 0.22, 0], [-0.27, -0.2, 0.46], [0.27, 0.22, 0.46]] as const) box(0.5, 0.44, 0.4, boxMats[Math.floor(r() * boxMats.length)], -25.0 + dx, 0.15 + y + 0.22, -1.5 + dz);
  pallet(-22.7, -1.55); for (const [dx, dz, m] of [[-0.28, -0.2, drum], [0.28, -0.2, drumR], [-0.28, 0.24, drumR], [0.28, 0.24, drum]] as const) cyl(0.24, 0.24, 0.78, m, -22.7 + dx, 0.13 + 0.39, -1.55 + dz, 14);
  for (let i = 0; i < 4; i++) { const t = cyl(0.4, 0.4, 0.26, M.rubber, -26.7, 0.14 + i * 0.27, -1.4, 18); t.rotation.y = i; }
  // pallet jack: two forks, a deck and a tilted handle
  box(0.1, 0.08, 0.95, M.steel, -24.1, 0.06, 1.0); box(0.1, 0.08, 0.95, M.steel, -23.7, 0.06, 1.0); box(0.5, 0.2, 0.2, crateY, -23.9, 0.2, 1.5); const hd = cyl(0.025, 0.025, 1.0, M.dark, -23.9, 0.7, 1.65, 6); hd.rotation.x = -0.45;

  // ---------- the stores counter: drawers on its front, a scanner, a laptop seen from behind
  const qx = -22.0, qz = 0.7;
  box(2.1, 0.95, 0.6, M.steel, qx, 0.48, qz); box(2.2, 0.06, 0.7, M.wood, qx, 0.98, qz); for (const dx of [-0.65, 0, 0.65]) { box(0.6, 0.62, 0.02, M.steelL, qx + dx, 0.42, qz + 0.31); box(0.26, 0.04, 0.03, M.dark, qx + dx, 0.6, qz + 0.33); }
  box(0.5, 0.02, 0.36, M.dark, qx - 0.35, 1.02, qz); box(0.48, 0.32, 0.025, M.dark, qx - 0.35, 1.2, qz + 0.18).rotation.x = -0.2; box(0.16, 0.16, 0.1, M.red, qx + 0.5, 1.1, qz + 0.1); box(0.3, 0.02, 0.22, M.cream, qx + 0.75, 1.02, qz - 0.1).rotation.y = 0.3;
  cyl(0.17, 0.14, 0.4, M.dark, -20.9, 0.2, -3.5);

  return {
    /** the clerk stands behind the counter facing the camera; the loader stands by the pallet with his back to the camera */
    clerk: { x: qx, z: qz - 0.7, yaw: 0, look: v3(qx - 0.35, 1.1, qz + 0.4) },
    loader: { x: -25.0, z: -0.55, yaw: Math.PI, look: v3(-25.0, 0.9, -1.5) },
    centre: v3(cx, 1.1, 0),
  };
}
