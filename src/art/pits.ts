import * as THREE from 'three';
import { arch } from './toon.ts';
import { canvas, rng } from './kit.ts';
import { INK } from './tokens.ts';
import { BRANDS, TEAM_IDS, brandMaterial, type Brand } from './brands.ts';
import type { WingCtx } from './wing.ts';

/**
 * The trackside garage and pit lane: what stands around the team's garage bay on a race weekend, laid out like the pit lane you race down (race/pit.ts, race/view.ts, race/venue.ts).
 * From the garages outwards: the crews' apron, a row of numbered boxes (all alike but yours), the dashed line and the fast lane, the pit wall with its light masts, then the circuit and
 * its barrier. The garage itself is the same bay as at the facility (the diorama keeps it), in the middle of the row, with the next teams' garages either side. World coordinates, baked
 * once. View rule as everywhere: detail on the front (+z) and left (-x) faces only, so the garage on the left is cut down low to keep yours in sight.
 */
export const PITS = { x0: -22, x1: 22, z0: -6.6, z1: 24.4 };
const G = -0.5;
const FX0 = -21.6, FX1 = 21.6, FZ0 = 4.95, FZ1 = 23.8;
/** where things lie across the lane, garage side first */
const LANE = { apron: 7.3, box: [7.35, 10.55] as const, fast: 11.3, outer: 14.05, wall: 14.6 }, BOX_L = 9.4, BOX_P = 10.3; // a box's length and the spacing of the row

export function buildPits(k: WingCtx) {
  const { M, box, cyl } = k, W = k.wing, r = rng(97), mine = k.num ?? 47;
  const pave = arch({ color: '#9aa2b2', spec: 0 }), concrete = arch({ color: '#b9bfcc', spec: 0.1 }), wallM = arch({ color: '#d8d0c0', spec: 0.1 }), wallTop = arch({ color: '#c9c2d2', spec: 0.1 }), shade = arch({ color: '#3a4054', spec: 0.1 });
  const orange = arch({ color: '#f07a24', spec: 0.3 }), white = arch({ color: '#eef0f4', spec: 0.3 }), redM = arch({ color: '#c8402f', spec: 0.4 }), steelD = arch({ color: '#2a2f44', spec: 0.3 });
  const glow = new THREE.MeshBasicMaterial({ color: '#7ff3e8', toneMapped: false }), lampM = new THREE.MeshBasicMaterial({ color: '#fff6d8', toneMapped: false });
  const team = new Map<string, THREE.Material>(), tm = (c: string) => team.get(c) ?? team.set(c, arch({ color: c, spec: 0.3 })).get(c)!;
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; W.add(o); return o; };
  const plane = (w: number, h: number, mat: THREE.Material, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = true; W.add(m); k.flat.push(m); return m; };
  const sign = (b: Brand, w: number, h: number, x: number, y: number, z: number) => plane(w, h, brandMaterial(b, 512, Math.round((512 * h) / w)), x, y, z);
  // the row: your box in the middle, the next cars' either side
  const row = [-2, -1, 0, 1, 2].map((i) => ({ i, x: i * BOX_P, num: i === 0 ? mine : [8, 31, 0, 14, 22][i + 2] }));

  // ---------- base slab and the painted ground: the lane, then the circuit
  const sw = PITS.x1 - PITS.x0, sd = PITS.z1 - PITS.z0;
  box(sw, 1.2, sd, pave, 0, G - 0.6, (PITS.z0 + PITS.z1) / 2);
  box(sw + 0.2, 0.14, 0.3, M.steelL, 0, G + 0.04, PITS.z1 - 0.15); box(0.3, 0.14, sd, M.steelL, PITS.x0 + 0.15, G + 0.04, (PITS.z0 + PITS.z1) / 2);
  box(sw, 0.1, 0.12, M.trim, 0, G - 0.55, PITS.z1 + 0.02); box(0.12, 0.1, sd, M.trim, PITS.x0 - 0.02, G - 0.55, (PITS.z0 + PITS.z1) / 2);
  const S = 47, px = (x: number) => (x - FX0) * S, pz = (z: number) => (z - FZ0) * S, cw = Math.round((FX1 - FX0) * S), ch = Math.round((FZ1 - FZ0) * S);
  const ground = canvas(cw, ch, (c, w, h) => {
    const band = (z0: number, z1: number, col: string) => { c.fillStyle = col; c.fillRect(0, pz(z0), w, pz(z1) - pz(z0)); };
    const speck = (z0: number, z1: number, n: number) => { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '10,12,20'},${0.02 + r() * 0.04})`; c.fillRect(r() * w, pz(z0) + r() * (pz(z1) - pz(z0)), 2 + r() * 6, 2); } };
    // the lane: the same slabs, edge lines, apron and dashed fast-lane line as on the circuit
    band(FZ0, LANE.outer, '#626b84'); c.fillStyle = '#59627a'; for (let x = FX0; x < FX1; x += 6) c.fillRect(px(x), pz(FZ0), 3 * S, pz(LANE.outer) - pz(FZ0));
    c.fillStyle = 'rgba(255,243,214,.2)'; c.fillRect(0, pz(FZ0), w, pz(LANE.apron) - pz(FZ0)); c.fillStyle = INK; c.fillRect(0, pz(LANE.apron) - 3, w, 6);
    speck(FZ0, LANE.outer, 2200);
    c.fillStyle = '#ffc23d'; for (let x = FX0; x < FX1; x += 2.3) c.fillRect(px(x), pz(LANE.fast) - 5, 1.25 * S, 10);
    for (const z of [FZ0 + 0.12, LANE.outer - 0.22]) { c.fillStyle = INK; c.fillRect(0, pz(z) - 3, w, 16); c.fillStyle = '#fff3d6'; c.fillRect(0, pz(z), w, 10); }
    // the boxes: a dark pad, a cream frame and a number; yours solid teal
    for (const b of row) {
      const x0 = px(b.x - BOX_L / 2), y0 = pz(LANE.box[0]), bw = BOX_L * S, bh = (LANE.box[1] - LANE.box[0]) * S, you = b.i === 0;
      c.globalAlpha = you ? 0.95 : 0.45; c.fillStyle = you ? '#19e6d2' : INK; c.fillRect(x0 + 6, y0 + 6, bw - 12, bh - 12); c.globalAlpha = 1;
      c.strokeStyle = '#fff3d6'; c.lineWidth = 9; c.strokeRect(x0 + 7, y0 + 7, bw - 14, bh - 14); c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(x0 + 1.5, y0 + 1.5, bw - 3, bh - 3);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      const word = (t: string, x: number, size: number) => { c.font = `italic 700 ${size}px 'Chakra Petch','Arial Narrow',sans-serif`; c.lineWidth = 10; c.strokeStyle = INK; c.strokeText(t, x, y0 + bh / 2 + 4); c.fillStyle = '#fff3d6'; c.fillText(t, x, y0 + bh / 2 + 4); };
      word(String(b.num), x0 + bw * (you ? 0.3 : 0.5), 104); if (you) word('YOU', x0 + bw * 0.68, 84);
    }
    // the circuit: run-off hatching, asphalt slabs, yellow edges, lane dashes, the start line
    for (const [z0, z1] of [[15.05, 16.5], [21.1, 22.35]] as const) { band(z0, z1, '#a9b4c8'); c.save(); c.beginPath(); c.rect(0, pz(z0), w, pz(z1) - pz(z0)); c.clip(); c.strokeStyle = '#d9604c'; c.lineWidth = 14; const hh = pz(z1) - pz(z0); for (let x = -hh; x < w + hh; x += 90) { c.beginPath(); c.moveTo(x, pz(z1)); c.lineTo(x + hh, pz(z0)); c.stroke(); } c.restore(); }
    band(16.5, 21.1, '#5a6479'); c.fillStyle = '#515b70'; for (let x = FX0; x < FX1; x += 12) c.fillRect(px(x), pz(16.5), 6 * S, pz(21.1) - pz(16.5));
    speck(16.5, 21.1, 2000);
    c.fillStyle = '#ffc23d'; for (const z of [16.6, 20.85]) c.fillRect(0, pz(z), w, 0.15 * S);
    c.fillStyle = '#fff3d6'; for (let x = FX0 + 0.6; x < FX1; x += 3) for (const z of [18.05, 19.55]) c.fillRect(px(x), pz(z) - 3, 1.4 * S, 6);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#eef0f4' : '#23283a'; c.fillRect(px(-9) + j * 0.5 * S, pz(16.75) + i * (4.1 / 8) * S, 0.5 * S, (4.1 / 8) * S); }
    band(22.35, FZ1, '#8d86a0');
  });
  const gm = new THREE.Mesh(new THREE.PlaneGeometry(FX1 - FX0, FZ1 - FZ0), k.lit(ground, 1.0)); gm.rotation.x = -Math.PI / 2; gm.position.set(0, G + 0.012, (FZ0 + FZ1) / 2); gm.receiveShadow = true; W.add(gm); k.flat.push(gm);

  // ---------- your garage's ramp (the bay floor falls to the apron), and its board above the back wall
  const ramp = (x0: number, x1: number) => { const prof = new THREE.Shape(); prof.moveTo(0, 0); prof.lineTo(2.4, G); prof.lineTo(0, G); prof.closePath(); const g = new THREE.ExtrudeGeometry(prof, { depth: x1 - x0, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(x1, 0, 4.78); mesh(g, arch({ color: '#aab2c2', spec: 0.1 }), 0, 0, 0); for (const x of [x0 - 0.1, x1 + 0.1]) box(0.16, 0.12, 2.4, M.trim, x, -0.2, 6.0); };
  ramp(-5.4, 2.2);
  const board = k.lit(canvas(1024, 160, (c, w, h) => {
    c.fillStyle = '#14c4b8'; c.fillRect(0, 0, w, h); c.fillStyle = INK; c.fillRect(0, h - 26, w, 26); c.fillStyle = '#f2a900'; c.fillRect(0, h - 26, w, 9);
    c.fillStyle = '#fff3d6'; c.fillRect(26, 18, 190, 100); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `italic 700 80px 'Chakra Petch',sans-serif`; c.fillText(String(mine), 121, 72, 170);
    c.font = `italic 700 74px 'Chakra Petch',sans-serif`; c.fillText('YOUR GARAGE', 620, 72, 720); c.strokeStyle = INK; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8);
  }), 1.15);
  for (const x of [-2.9, 2.9]) box(0.2, 0.6, 0.2, M.steel, x, 5.45, -4.75); box(7.55, 1.3, 0.12, M.dark, 0, 6.22, -4.82); plane(7.4, 1.16, board, 0, 6.22, -4.74);

  // ---------- the next garages to the right, built as on the circuit: dark door, team header and sign, pillars, and the paddock club over the top
  const garage = (cx: number, id: string, w = 7.0) => {
    const b = BRANDS[id];
    box(w, 5.2, 9.0, concrete, cx, 2.6, 0); box(w - 1.0, 3.5, 0.1, steelD, cx, 1.75, 4.52); for (let y = 2.5; y < 3.5; y += 0.3) box(w - 1.1, 0.14, 0.08, shade, cx, y, 4.58);
    box(w - 0.6, 1.15, 0.2, tm(b.c1), cx, 4.45, 4.6); box(w - 0.6, 0.2, 0.22, tm(b.c2), cx, 3.82, 4.62); box(w - 1.2, 0.14, 0.2, lampM, cx, 3.62, 4.66);
    sign(b, w - 1.4, 0.95, cx, 4.48, 4.72);
    // the paddock club over the door, set back so the team's header below stays in view
    box(w, 0.3, 9.2, concrete, cx, 5.36, 0.1); box(w, 0.08, 0.1, M.steel, cx, 6.3, 4.6); for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 4) box(0.07, 0.8, 0.07, M.steel, cx + x, 5.9, 4.6); box(w - 0.1, 0.7, 0.05, M.glass, cx, 5.9, 4.57).castShadow = false;
    box(w, 1.8, 7.0, steelD, cx, 6.4, -1.1); box(w - 0.4, 1.3, 0.1, M.glass, cx, 6.45, 2.45); for (let x = -w / 2 + 0.2; x <= w / 2; x += 2.2) box(0.12, 1.8, 0.14, M.dark, cx + x, 6.4, 2.48);
    box(w + 0.1, 0.3, 7.8, white, cx, 7.45, -0.7); box(w, 0.5, 0.14, tm(b.c1), cx, 7.35, 3.25); box(w, 0.1, 0.16, tm(b.c2), cx, 7.05, 3.26);
  };
  garage(10.9, TEAM_IDS[0]); garage(18.2, TEAM_IDS[1], 6.8);
  for (const x of [7.0, 14.55, 21.8]) box(0.6, 5.5, 0.6, concrete, x, 2.75, 4.7);

  // ---------- the garage to the left, cut down low so yours stays in sight: floor, back and side walls in team colour, its sign, bench and spares
  const lb = BRANDS[TEAM_IDS[2]], lx = -14.5, lw = 13.8;
  box(lw, 0.5, 9.0, arch({ color: '#666e85', spec: 0.1 }), lx, -0.25, 0.1); box(lw - 0.3, 0.02, 0.14, tm(lb.c1), lx, 0.01, 4.35);
  box(lw, 1.5, 0.3, concrete, lx, 0.75, -4.4); box(lw, 0.25, 0.34, tm(lb.c1), lx, 1.62, -4.4); box(0.3, 1.5, 4.0, concrete, lx - lw / 2 + 0.15, 0.75, -2.4); box(0.34, 0.25, 4.0, tm(lb.c1), lx - lw / 2 + 0.15, 1.62, -2.4);
  sign(lb, 6.0, 0.95, lx, 0.85, -4.22);
  ramp(-19.0, -10.4);
  box(3.4, 0.12, 1.1, M.wood, -17.6, 0.9, -3.4); for (const dx of [-1.5, 1.5]) box(0.12, 0.85, 0.9, M.dark, -17.6 + dx, 0.43, -3.4);
  box(1.6, 1.3, 0.8, tm(lb.c1), -9.6, 0.65, -3.6); for (let y = 0.3; y < 1.2; y += 0.28) box(1.4, 0.05, 0.04, M.steelL, -9.6, y, -3.18);
  box(0.5, 5.5, 0.6, concrete, -7.05, 2.75, -4.4); box(0.6, 1.5, 0.6, concrete, -7.05, 0.75, 4.55);

  // ---------- spares and equipment (hover cars: emitter discs, not wheels)
  const emitters = (x: number, z: number, n: number, y = G) => { box(1.1, 0.08, 1.1, M.steel, x, y + 0.04, z); for (let i = 0; i < n; i++) { cyl(0.46, 0.46, 0.16, M.dark, x, y + 0.18 + i * 0.26, z, 16); const t = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 6, 20), glow); t.rotation.x = Math.PI / 2; t.position.set(x, y + 0.27 + i * 0.26, z); t.castShadow = false; W.add(t); } };
  emitters(-8.9, 5.9, 3); emitters(-9.9, 6.6, 2); emitters(5.3, 5.9, 2); emitters(-12.6, -1.6, 3, 0); emitters(-11.2, -1.9, 2, 0);
  for (const [x, z] of [[-6.6, 6.1], [3.8, 6.0]]) { box(1.0, 0.1, 0.7, M.steel, x, G + 0.4, z); box(0.9, 0.5, 0.6, redM, x, G + 0.72, z); for (const dx of [-0.4, 0.4]) for (const dz of [-0.26, 0.26]) cyl(0.07, 0.07, 0.3, M.rubber, x + dx, G + 0.16, z + dz, 8); box(0.08, 0.7, 0.7, M.steel, x - 0.5, G + 1.0, z); }
  box(1.0, 0.9, 0.7, M.teal, -7.8, G + 0.45, 5.6); box(0.9, 0.06, 0.04, glow, -7.8, G + 0.8, 5.97); box(0.1, 0.8, 0.1, M.dark, -8.3, G + 1.3, 5.6);
  for (const x of [-BOX_L / 2, BOX_L / 2]) { mesh(new THREE.ConeGeometry(0.2, 0.55, 10), orange, x, G + 0.28, LANE.apron - 0.15); mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.1, 10), white, x, G + 0.32, LANE.apron - 0.15, false); }

  // ---------- crews on the apron beside their boxes, in their team's colours
  const person = (x: number, z: number, b: Brand) => {
    mesh(new THREE.CapsuleGeometry(0.11, 0.5, 3, 8), M.dark, x - 0.13, G + 0.36, z); mesh(new THREE.CapsuleGeometry(0.11, 0.5, 3, 8), M.dark, x + 0.13, G + 0.36, z);
    mesh(new THREE.CapsuleGeometry(0.27, 0.42, 4, 10), tm(b.c1), x, G + 1.07, z); for (const d of [-0.36, 0.36]) mesh(new THREE.CapsuleGeometry(0.09, 0.45, 3, 8), tm(b.c1), x + d, G + 1.02, z);
    mesh(new THREE.SphereGeometry(0.25, 14, 10), tm(b.c2), x, G + 1.66, z); box(0.34, 0.11, 0.08, M.dark, x, G + 1.66, z + 0.22);
  };
  for (const [x, id] of [[8.2, 0], [13.2, 0], [16.6, 1], [19.9, 1], [-13.4, 2], [-8.9, 2], [-19.2, 3]] as const) person(x, LANE.apron - 0.9 - r() * 0.3, BRANDS[TEAM_IDS[id]]);

  // ---------- the pit wall: plain concrete with a pale deck the masts stand on, sponsor panels on the circuit side
  box(sw - 0.6, 1.1, 0.8, wallM, 0, G + 0.55, LANE.wall); box(sw - 0.6, 0.1, 0.92, wallTop, 0, G + 1.13, LANE.wall); box(sw - 0.6, 0.06, 0.1, steelD, 0, G + 1.2, LANE.wall - 0.42);
  const hoard = canvas(2048, 128, (c, w, h) => { const names = ['HOVER RACING', 'FERRO GRID', 'SKYLINE AIR', 'PRISM MEDIA'], cols = ['#23283a', '#2f6fe0', '#1f4a6e', '#6a3fa0']; c.font = 'italic 800 68px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < 4; i++) { c.fillStyle = cols[i]; c.fillRect((w / 4) * i, 0, w / 4, h); c.fillStyle = '#fff3d6'; c.fillText(names[i], (w / 4) * (i + 0.5), h / 2 + 4, w / 4 - 30); c.strokeStyle = INK; c.lineWidth = 8; c.strokeRect((w / 4) * i, 0, w / 4, h); } });
  plane(sw - 1.0, 0.82, k.lit(hoard, 1.15), 0, G + 0.6, LANE.wall + 0.41);
  const mast = (x: number) => { box(0.22, 3.8, 0.22, steelD, x, G + 3.0, LANE.wall); box(0.55, 0.2, 0.55, M.dark, x, G + 1.28, LANE.wall); box(1.7, 0.6, 0.3, steelD, x, G + 5.1, LANE.wall); plane(1.5, 0.42, lampM, x, G + 5.1, LANE.wall + 0.16); };
  mast(9.5); // only on the right: one on the left would stand across your own box

  // ---------- barrier and catch fence on the far side of the circuit, with flags
  for (let x = -21; x < 21; x += 2.0) box(1.94, 0.55, 0.5, ((x + 21) / 2) % 2 < 1 ? redM : white, x + 1, G + 0.3, 22.7);
  box(sw - 0.6, 0.06, 0.12, M.steel, 0, G + 1.9, 23.0); for (let x = -20.5; x <= 20.6; x += 3.0) box(0.06, 1.4, 0.06, M.steel, x, G + 1.2, 23.0);
  [-16, -6, 4, 14].forEach((x, i) => { const b = BRANDS[TEAM_IDS[i + 3]]; cyl(0.05, 0.05, 4.2, M.steelL, x, G + 2.1, 23.3, 8); box(1.3, 0.8, 0.04, tm(b.c1), x + 0.7, G + 3.7, 23.3).rotation.y = 0.1; });
}
