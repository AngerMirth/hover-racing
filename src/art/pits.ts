import * as THREE from 'three';
import { arch } from './toon.ts';
import { canvas, rng } from './kit.ts';
import { INK } from './tokens.ts';
import type { WingCtx } from './wing.ts';

/**
 * The trackside garage and pit lane: what stands around the team's garage bay on a race weekend. The garage itself is the same bay as at the facility (the diorama keeps it); this adds
 * the pit apron with its ramp, the pit wall with a timing post, the pit-lane gantry, tyre stacks and equipment, a hospitality tent, two neighbouring garages, and the circuit beyond the wall
 * (track, kerbs, verge, barrier, flags). World coordinates, baked once. View rule as everywhere: detail on the front (+z) and left (-x) faces only.
 */
export const PITS = { x0: -22, x1: 22, z0: -6.6, z1: 24.4 };
const G = -0.5;
const FX0 = -21.6, FX1 = 21.6, FZ0 = 4.95, FZ1 = 23.8;

export function buildPits(k: WingCtx) {
  const { M, box, cyl } = k, W = k.wing, r = rng(97);
  const pave = arch({ color: '#9aa2b2', spec: 0 }), paveD = arch({ color: '#7d8596', spec: 0 }), concrete = arch({ color: '#b9bfcc', spec: 0.1 }), orange = arch({ color: '#f07a24', spec: 0.3 }), white = arch({ color: '#eef0f4', spec: 0.3 });
  const redM = arch({ color: '#c8402f', spec: 0.4 }), cobalt = arch({ color: '#2f6fe0', spec: 0.4 }), plum = arch({ color: '#6a3fa0', spec: 0.4 }), safety = arch({ color: '#f2a900', spec: 0.3 }), tent = arch({ color: '#f1e4c4', spec: 0.1 });
  const glow = new THREE.MeshBasicMaterial({ color: '#7ff3e8', toneMapped: false }), lampM = new THREE.MeshBasicMaterial({ color: '#ffe9a8', toneMapped: false });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; W.add(o); return o; };
  const plane = (w: number, h: number, mat: THREE.Material, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = true; W.add(m); k.flat.push(m); return m; };

  // ---------- base slab and the painted ground: pit lane, then the circuit
  const sw = PITS.x1 - PITS.x0, sd = PITS.z1 - PITS.z0;
  box(sw, 1.2, sd, pave, 0, G - 0.6, (PITS.z0 + PITS.z1) / 2);
  box(sw + 0.2, 0.14, 0.3, M.steelL, 0, G + 0.04, PITS.z1 - 0.15); box(0.3, 0.14, sd, M.steelL, PITS.x0 + 0.15, G + 0.04, (PITS.z0 + PITS.z1) / 2);
  box(sw, 0.1, 0.12, M.trim, 0, G - 0.55, PITS.z1 + 0.02); box(0.12, 0.1, sd, M.trim, PITS.x0 - 0.02, G - 0.55, (PITS.z0 + PITS.z1) / 2);
  const S = 47, px = (x: number) => (x - FX0) * S, pz = (z: number) => (z - FZ0) * S, cw = Math.round((FX1 - FX0) * S), ch = Math.round((FZ1 - FZ0) * S);
  const ground = canvas(cw, ch, (c, w, h) => {
    c.fillStyle = '#3d4250'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4800; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '10,12,20'},${0.025 + r() * 0.05})`; c.fillRect(r() * w, r() * h, 2 + r() * 7, 2 + r() * 3); }
    // pit lane: working lane (yellow edge) and fast lane (white edge), our box, neighbouring boxes
    c.fillStyle = '#343845'; c.fillRect(0, pz(10.5), w, pz(14.2) - pz(10.5));
    c.fillStyle = '#f2a900'; c.fillRect(0, pz(10.5) - 3, w, 6); c.fillStyle = '#eef0f4'; c.fillRect(0, pz(14.2) - 3, w, 5);
    c.strokeStyle = '#eef0f4'; c.lineWidth = 5; c.strokeRect(px(-4.6), pz(7.5), 9.2 * S, 2.8 * S);
    c.strokeStyle = 'rgba(238,240,244,.8)'; c.strokeRect(px(7.4), pz(7.5), 6.0 * S, 2.8 * S); c.strokeRect(px(14.4), pz(7.5), 6.0 * S, 2.8 * S);
    c.fillStyle = 'rgba(238,240,244,.85)'; c.font = '800 44px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BOX', px(0), pz(8.9));
    c.fillText('PIT LANE  80', px(-14), pz(12.35)); c.fillText('PIT LANE  80', px(14), pz(12.35));
    // the route from the garage ramp to the box
    c.strokeStyle = '#7ff3e8'; c.lineWidth = 8; c.setLineDash([26, 20]); c.beginPath(); c.moveTo(px(-1.8), pz(7.3)); c.lineTo(px(-1.8), pz(8.3)); c.stroke(); c.setLineDash([]);
    // kerbs and the circuit: red and white at both edges, dashed centre line, a chequered start line
    for (const [z0, z1] of [[15.9, 16.35], [21.45, 21.9]] as const) for (let x = FX0; x < FX1; x += 1.2) { c.fillStyle = ((x - FX0) / 1.2) % 2 < 1 ? '#c8402f' : '#eef0f4'; c.fillRect(px(x), pz(z0), 1.2 * S + 1, (z1 - z0) * S); }
    c.fillStyle = '#464b59'; c.fillRect(0, pz(16.35), w, pz(21.45) - pz(16.35));
    for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '10,12,20'},${0.02 + r() * 0.04})`; c.fillRect(r() * w, pz(16.35) + r() * (pz(21.45) - pz(16.35)), 2 + r() * 6, 2); }
    c.fillStyle = '#eef0f4'; for (let x = FX0 + 0.6; x < FX1; x += 3.2) c.fillRect(px(x), pz(18.9) - 3, 1.6 * S, 6);
    c.fillStyle = '#eef0f4'; c.fillRect(0, pz(16.35), w, 4); c.fillRect(0, pz(21.45) - 4, w, 4);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#eef0f4' : '#23283a'; c.fillRect(px(-9) + j * 0.5 * S, pz(16.35) + i * (5.1 / 8) * S, 0.5 * S, (5.1 / 8) * S); }
    // verge
    c.fillStyle = '#5fae62'; c.fillRect(0, pz(21.9), w, h - pz(21.9)); for (let i = 0; i < 90; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(10,50,20,.1)'; c.fillRect(r() * w, pz(21.9) + r() * (h - pz(21.9)), 12 + r() * 30, 6 + r() * 8); }
  });
  const gm = new THREE.Mesh(new THREE.PlaneGeometry(FX1 - FX0, FZ1 - FZ0), k.lit(ground, 1.0)); gm.rotation.x = -Math.PI / 2; gm.position.set(0, G + 0.012, (FZ0 + FZ1) / 2); gm.receiveShadow = true; W.add(gm); k.flat.push(gm);

  // ---------- the garage ramp (bay floor falls to the pit lane)
  const prof = new THREE.Shape(); prof.moveTo(0, 0); prof.lineTo(2.4, G); prof.lineTo(0, G); prof.closePath();
  const rg = new THREE.ExtrudeGeometry(prof, { depth: 7.6, bevelEnabled: false }); rg.rotateY(-Math.PI / 2); rg.translate(2.2, 0, 4.78);
  mesh(rg, arch({ color: '#aab2c2', spec: 0.1 }), 0, 0, 0);
  for (const x of [2.3, -5.5]) box(0.16, 0.12, 2.4, M.trim, x, -0.2, 6.0);

  // ---------- pit wall with sponsor panel, glass screen, and the team's timing post
  box(sw - 0.6, 1.1, 0.8, concrete, 0, G + 0.55, 14.8); box(sw - 0.6, 0.08, 0.9, redM, 0, G + 1.12, 14.8);
  const hoard = canvas(2048, 128, (c, w, h) => { c.fillStyle = '#23283a'; c.fillRect(0, 0, w, h); const names = ['HOVER RACING', 'FERRO GRID', 'SKYLINE AIR', 'PRISM MEDIA']; c.font = '800 70px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < 4; i++) { c.fillStyle = ['#f2a900', '#eef0f4', '#7ff3e8', '#f07a24'][i]; c.fillText(names[i], (i + 0.5) * w / 4, h / 2); } c.fillStyle = '#c8402f'; c.fillRect(0, 0, w, 8); c.strokeStyle = INK; c.lineWidth = 6; c.strokeRect(2, 2, w - 4, h - 4); });
  plane(sw - 1.0, 0.8, k.lit(hoard, 1.15), 0, G + 0.62, 15.21);
  box(sw - 0.8, 0.9, 0.04, M.glass, 0, G + 1.62, 14.4).castShadow = false; for (let x = -20.5; x <= 20.6; x += 4.1) box(0.08, 1.0, 0.08, M.steel, x, G + 1.6, 14.4);
  // timing post: platform, three screens facing the lane, canopy on poles, stools
  box(4.6, 0.3, 1.9, M.dark, 11.2, G + 1.25, 14.6); box(4.7, 0.06, 2.0, M.trim, 11.2, G + 1.42, 14.6);
  const scr = k.lit(canvas(512, 256, (c, w, h) => { c.fillStyle = '#10212a'; c.fillRect(0, 0, w, h); c.fillStyle = '#7ff3e8'; for (let i = 0; i < 6; i++) c.fillRect(24, 28 + i * 34, 90 + r() * 260, 14); c.fillStyle = '#f2a900'; c.fillRect(420, 30, 60, 190); }), 1.3);
  for (const dx of [-1.5, 0, 1.5]) { box(1.3, 0.8, 0.1, M.dark, 11.2 + dx, G + 2.2, 15.1); plane(1.18, 0.66, scr, 11.2 + dx, G + 2.2, 15.16); }
  for (const dx of [-2.2, 2.2]) for (const dz of [-0.8, 0.8]) cyl(0.06, 0.06, 2.6, M.steel, 11.2 + dx, G + 2.7, 14.6 + dz, 8);
  box(5.2, 0.12, 2.6, white, 11.2, G + 4.0, 14.6); box(5.3, 0.08, 2.7, redM, 11.2, G + 3.92, 14.6);
  for (const dx of [-1.2, 0.4, 1.8]) { cyl(0.2, 0.2, 0.06, M.dark, 11.2 + dx, G + 1.95, 14.3, 10); cyl(0.04, 0.04, 0.5, M.steel, 11.2 + dx, G + 1.7, 14.3, 6); }

  // ---------- pit-lane gantry with a sign, speed signs, light poles
  for (const x of [-19.4, -9.6]) { box(0.3, 4.6, 0.3, M.steel, x, G + 2.3, 6.2); box(0.5, 0.2, 0.5, M.dark, x, G + 0.1, 6.2); }
  box(10.6, 0.7, 0.3, M.dark, -14.5, G + 4.4, 6.2); box(10.8, 0.08, 0.34, safety, -14.5, G + 4.78, 6.2);
  plane(10.2, 0.56, k.lit(canvas(1024, 56, (c, w, h) => { c.fillStyle = '#10212a'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2a900'; c.font = '800 44px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PIT LANE   SPEED LIMIT 80', w / 2, h / 2 + 2); }), 1.2), -14.5, G + 4.4, 6.37);
  const pole = (x: number, z: number, h = 5.6, arm = 1.3) => { cyl(0.1, 0.14, h, M.steel, x, G + h / 2, z, 8); box(0.34, 0.3, 0.34, M.dark, x, G + 0.15, z); const a = box(arm, 0.1, 0.1, M.steel, x, G + h, z - arm / 2 + 0.1); a.rotation.y = Math.PI / 2; box(0.42, 0.12, 0.7, M.dark, x, G + h - 0.04, z - arm); box(0.34, 0.05, 0.56, lampM, x, G + h - 0.12, z - arm); };
  for (const [x, z] of [[-20.6, 10.2], [5.6, 10.2], [20.6, 10.2]]) pole(x, z);

  // ---------- tyre stacks, trolleys, charging cart, cones
  const tyre = (x: number, z: number, n: number) => { for (let i = 0; i < n; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.15, 8, 16), M.rubber); t.rotation.x = Math.PI / 2; t.position.set(x, G + 0.16 + i * 0.28, z); t.castShadow = true; t.receiveShadow = true; W.add(t); } cyl(0.2, 0.2, 0.2 + n * 0.26, M.steelL, x, G + 0.1 + n * 0.13, z, 8); };
  tyre(-8.2, 7.6, 4); tyre(-9.2, 7.3, 3); tyre(-10.2, 7.7, 4); tyre(6.4, 7.7, 3); tyre(5.7, 7.3, 4);
  for (const [x, z] of [[-7.0, 6.6], [4.4, 6.4]]) { box(1.0, 0.1, 0.7, M.steel, x, G + 0.4, z); for (const dx of [-0.4, 0.4]) for (const dz of [-0.26, 0.26]) cyl(0.07, 0.07, 0.08, M.rubber, x + dx, G + 0.08, z + dz, 8); box(0.08, 0.7, 0.7, M.steel, x - 0.5, G + 0.7, z); box(0.9, 0.35, 0.5, redM, x, G + 0.62, z); }
  box(1.0, 0.9, 0.7, M.teal, -11.4, G + 0.45, 6.4); box(0.9, 0.06, 0.04, glow, -11.4, G + 0.8, 6.77); box(0.1, 0.8, 0.1, M.dark, -11.9, G + 1.3, 6.4);
  for (const [x, z] of [[-4.9, 7.5], [4.9, 7.5], [4.9, 10.3]]) { mesh(new THREE.ConeGeometry(0.2, 0.55, 10), orange, x, G + 0.28, z); mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.1, 10), white, x, G + 0.32, z, false); }

  // ---------- hospitality tent on the left, with a table and chairs
  for (const [x, z] of [[-19.5, -0.8], [-13.5, -0.8], [-19.5, 3.4], [-13.5, 3.4]]) cyl(0.07, 0.07, 2.6, M.steelL, x, G + 1.3, z, 8);
  const roof = box(6.6, 0.1, 4.6, tent, -16.5, G + 2.75, 1.3); roof.rotation.x = 0.06; box(6.7, 0.18, 0.12, redM, -16.5, G + 2.62, 3.65); box(0.12, 0.18, 4.7, redM, -19.85, G + 2.62, 1.3);
  box(2.4, 0.08, 1.0, M.wood, -16.5, G + 0.78, 1.4); for (const dx of [-1.0, 1.0]) box(0.08, 0.78, 0.8, M.dark, -16.5 + dx, G + 0.38, 1.4);
  for (const [x, z] of [[-17.3, 2.5], [-15.7, 2.5], [-17.3, 0.3], [-15.7, 0.3]]) { box(0.5, 0.06, 0.5, M.teal, x, G + 0.5, z); box(0.5, 0.5, 0.06, M.teal, x, G + 0.78, z + (z > 1.4 ? 0.22 : -0.22)); box(0.06, 0.5, 0.06, M.dark, x, G + 0.25, z); }

  // ---------- neighbouring garages on the right (fronts only matter: painted door, number, team colour)
  const door = (col: string, n: string) => k.lit(canvas(640, 560, (c, w, h) => {
    c.fillStyle = '#e6e1d2'; c.fillRect(0, 0, w, h); c.fillStyle = col; c.fillRect(0, 0, w, 120); c.fillStyle = '#eef0f4'; c.font = 'italic 800 84px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, w / 2, 62);
    c.fillStyle = '#23283a'; c.fillRect(40, 160, w - 80, h - 180); c.fillStyle = '#4a5262'; for (let y = 160; y < 300; y += 22) c.fillRect(40, y, w - 80, 14);
    c.fillStyle = col; c.fillRect(40, h - 40, w - 80, 14); c.strokeStyle = INK; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8);
  }), 1.15);
  const garage = (cx: number, col: THREE.Material, colHex: string, n: string) => { box(6.0, 5.2, 9.0, M.wall, cx, 2.6, 0); box(6.2, 0.2, 9.2, M.trim, cx, 5.3, 0); plane(5.6, 4.9, door(colHex, n), cx, 2.55, 4.52); box(5.6, 0.06, 0.2, col, cx, 0.05, 4.62); };
  garage(10.4, cobalt, '#2f6fe0', '14'); garage(17.4, plum, '#6a3fa0', '22');

  // ---------- barrier and fence on the far side of the circuit, flags on the verge, a start gantry beyond
  for (let x = -21; x < 21; x += 2.0) { box(1.94, 0.55, 0.5, ((x + 21) / 2) % 2 < 1 ? redM : white, x + 1, G + 0.3, 22.6); }
  box(sw - 0.6, 0.06, 0.12, M.steel, 0, G + 1.9, 22.9); for (let x = -20.5; x <= 20.6; x += 3.0) box(0.06, 1.4, 0.06, M.steel, x, G + 1.2, 22.9);
  for (const x of [-16, -6, 4, 14]) { cyl(0.05, 0.05, 4.2, M.steelL, x, G + 2.1, 22.3, 8); const f = box(1.3, 0.8, 0.04, [safety, redM, cobalt, white][((x + 16) / 10) | 0], x + 0.7, G + 3.7, 22.3); f.rotation.y = 0.1; }
  void paveD; void plum;
}
