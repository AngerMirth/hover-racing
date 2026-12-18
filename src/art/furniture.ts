import * as THREE from 'three';
import { canvas, rng } from './kit.ts';
import { COLOURS, def, type Opts } from '../home/catalogue.ts';
import { C, inked, glassM, kit, lampOn, lit, mat, mirrored, type Cols, type K } from './fkit.ts';
import { DECOR } from './furniture2.ts';

/**
 * Furniture for the home, built from toon boxes (the diorama's language). Every builder returns a group in the item's own frame: x along its back edge (centred), z out toward its front, y up,
 * filling the cells of its footprint (src/home/catalogue.ts) a few centimetres short of the edge so neighbours do not touch. The home places each one with `pose` (src/home/grid.ts) and bakes everything.
 * Rule for these models: two faces on the same plane must not overlap (that is what flickers), so parts that meet are inset or offset by a couple of centimetres.
 * One builder serves many catalogue items: `o` carries the style and size, so a basic, a designer and a Chesterfield sofa are one function with different proportions.
 */
type B = (f: Cols, o: Opts, seed: number) => THREE.Group;
const n = (v: unknown, d = 0) => (typeof v === 'number' ? v : d);

/** sofas and armchairs. `chaise` adds the long corner section: one more cell forward at the right-hand end (mirror the item for a left-hand one) */
const sofa: B = (f, o) => {
  const k = kit(), w = n(o.w, 2), st = String(o.style), W = w - 0.1, ch = !!o.chaise;
  const P = { basic: { d: 0.84, arm: 0.1, leg: 0.17, seat: 0.17, bh: 0.3, bt: 0.14, armTop: 0.5 }, classic: { d: 0.92, arm: 0.16, leg: 0, seat: 0.2, bh: 0.35, bt: 0.22, armTop: 0.51 }, designer: { d: 0.98, arm: 0.2, leg: 0.13, seat: 0.24, bh: 0.38, bt: 0.2, armTop: 0.55 }, chester: { d: 0.96, arm: 0.2, leg: 0.08, seat: 0.24, bh: 0.5, bt: 0.2, armTop: 0.74 } }[st as 'basic'] ?? { d: 0.92, arm: 0.16, leg: 0, seat: 0.2, bh: 0.35, bt: 0.22, armTop: 0.51 };
  const { d, arm, leg, seat, bh, bt, armTop } = P, top = leg + seat, inner = W / 2 - arm, legM = st === 'designer' ? C.woodD : st === 'chester' ? C.brass : C.dark;
  if (leg) { for (const sx of [-1, 1]) for (const z of [0.1, d - 0.1]) k.add(0.05, leg, 0.05, legM, sx * (W / 2 - 0.1), leg / 2, z); k.add(W - 0.06, 0.04, d - 0.06, C.dark, 0, leg - 0.02, d / 2); }
  else k.add(W - 0.08, 0.18, d - 0.06, C.woodD, 0, 0.12, d / 2);
  const cushions = st === 'designer' ? w : 1, cw = (W - 2 * arm) / cushions;
  for (let i = 0; i < cushions; i++) k.add(cw - (cushions > 1 ? 0.03 : 0), seat, d - 0.22, f.a, -inner + cw * (i + 0.5), leg + seat / 2 + (leg ? 0.02 : 0.1), d / 2 + 0.1);
  k.add(W - 0.02, top + bh - (leg + 0.05), bt, f.a, 0, (top + bh + leg + 0.05) / 2, bt / 2 + 0.02);
  if (st === 'classic') k.add(W - 2 * arm - 0.06, 0.28, 0.1, f.b, 0, 0.55, 0.27);
  if (st === 'designer') for (let i = 0; i < cushions; i++) { const c = k.add(cw - 0.06, 0.32, 0.14, f.b, -inner + cw * (i + 0.5), top + 0.22, 0.3); c.rotation.x = -0.22; }
  if (st === 'chester') { for (let r = 0; r < 3; r++) for (let c = 0; c < Math.round(w * 2.2) ; c++) k.add(0.035, 0.035, 0.012, C.black, -W / 2 + 0.3 + c * ((W - 0.6) / Math.max(1, Math.round(w * 2.2) - 1)), top + 0.12 + r * 0.14, bt + 0.032); k.cyl(0.07, 0.07, W - 0.1, f.b, 0, top + bh, bt / 2 + 0.06).rotation.z = Math.PI / 2; }
  for (const e of [-1, 1]) {
    const long = ch && e === 1, len = long ? d + 0.96 : d - 0.02, h = st === 'chester' ? armTop - 0.12 - leg : armTop - leg - 0.05;
    k.add(arm, h, len, f.b, e * (W / 2 - arm / 2), leg + 0.05 + h / 2, len / 2 + 0.01);
    if (st === 'chester') { const r = k.cyl(0.1, 0.1, len, f.b, e * (W / 2 - arm / 2), armTop - 0.1, len / 2 + 0.01); r.rotation.x = Math.PI / 2; }
  }
  if (ch) {
    const x1 = W / 2 - arm, x0 = w / 2 - 0.98, cx = (x0 + x1) / 2, cwid = x1 - x0;
    if (leg) { for (const sx of [x0 + 0.05, x1 - 0.05]) k.add(0.05, leg, 0.05, legM, sx, leg / 2, d + 0.9); k.add(cwid, 0.04, 0.98, C.dark, cx, leg - 0.02, d + 0.46); } else k.add(cwid + 0.04, 0.18, 1.0, C.woodD, cx, 0.12, d + 0.47);
    k.add(cwid, seat, 0.96, f.a, cx, leg + seat / 2 + (leg ? 0.02 : 0.1), d + 0.46);
  }
  return k.g;
};
const wing: B = (f, o, s) => { const g = sofa(f, { style: 'classic', w: 1 }, s), k = kit(), W = 0.9; k.add(W - 0.04, 0.98, 0.14, f.a, 0, 0.5, 0.12); for (const e of [-1, 1]) k.add(0.1, 0.46, 0.34, f.b, e * (W / 2 - 0.09), 0.78, 0.26); void o; g.add(k.g); return g; };
const egg: B = (f) => { const k = kit(); k.cyl(0.3, 0.3, 0.03, C.dark, 0, 0.015, 0.5); k.cyl(0.05, 0.05, 0.4, C.dark, 0, 0.22, 0.5, 8); { const sm = (f.b as THREE.MeshToonMaterial).clone(); sm.side = THREE.DoubleSide; const sh = new THREE.Mesh(new THREE.SphereGeometry(0.43, 22, 14, Math.PI * 0.9, Math.PI * 1.2, 0, Math.PI * 0.86), sm); sh.position.set(0, 0.82, 0.48); sh.scale.set(1, 1.12, 0.9); sh.castShadow = sh.receiveShadow = true; k.g.add(sh); } k.ball(0.3, f.a, 0, 0.42, 0.58, 0.5, 1, 0.9); k.ball(0.2, f.a, 0, 0.5, 0.7, 0.5, 1.3, 1); return k.g; };
const bean: B = (f) => { const k = kit(); k.ball(0.42, f.a, 0, 0.3, 0.5, 0.72); k.ball(0.28, f.b, 0, 0.5, 0.42, 0.6, 1, 0.9); return k.g; };
const pouf: B = (f) => { const k = kit(); k.cyl(0.33, 0.35, 0.38, f.a, 0, 0.19, 0.5); k.cyl(0.29, 0.29, 0.03, f.b, 0, 0.405, 0.5); return k.g; };
const stool: B = (f) => { const k = kit(); k.cyl(0.2, 0.2, 0.05, f.a, 0, 0.5, 0.5); for (const a of [0, 2.1, 4.2]) k.cyl(0.02, 0.025, 0.48, C.woodD, Math.sin(a) * 0.13, 0.24, 0.5 + Math.cos(a) * 0.13, 6); return k.g; };
const ottoman: B = (f) => { const k = kit(); k.add(0.8, 0.4, 0.8, f.a, 0, 0.2, 0.5); k.add(0.74, 0.04, 0.74, f.b, 0, 0.42, 0.5); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(0.03, 0.02, 0.06, C.brass, sx * 0.33, 0.03, 0.5 + sz * 0.33, 6); return k.g; };
const bench: B = (f) => { const k = kit(); k.add(1.8, 0.1, 0.42, f.a, 0, 0.42, 0.5); k.add(1.8, 0.05, 0.38, f.b, 0, 0.35, 0.5); for (const s of [-1, 1]) k.add(0.06, 0.4, 0.36, C.woodD, s * 0.8, 0.2, 0.5); return k.g; };
const chaise: B = (f) => { const k = kit(); k.add(1.86, 0.18, 0.8, C.woodD, 0, 0.12, 0.5); k.add(1.84, 0.2, 0.78, f.a, 0, 0.3, 0.5); k.add(0.2, 0.6, 0.8, f.a, -0.82, 0.5, 0.5); k.add(0.5, 0.26, 0.74, f.b, -0.6, 0.52, 0.5).rotation.z = -0.5; return k.g; };

function table(k: K, o: Opts, f: Cols, cz = 0.5) {
  const w = n(o.w, 1), d = n(o.d, 0.6), h = n(o.h, 0.42), st = String(o.style), th = 0.05;
  if (st === 'round') { k.cyl(w / 2, w / 2, 0.04, f.a, 0, h - 0.02, cz, 20); k.cyl(0.05, 0.05, h - 0.04, f.b, 0, (h - 0.04) / 2, cz, 8); k.cyl(w / 3, w / 3, 0.03, f.b, 0, 0.015, cz, 16); return; }
  if (st === 'block') { k.add(w, h - 0.06, d, f.a, 0, (h - 0.06) / 2 + 0.06, cz); k.add(w - 0.2, 0.06, d - 0.2, f.b, 0, 0.03, cz); return; }
  if (st === 'glass') { k.add(w, 0.03, d, glassM(), 0, h - 0.015, cz); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(0.03, h - 0.03, 0.03, C.brass, sx * (w / 2 - 0.05), (h - 0.03) / 2, cz + sz * (d / 2 - 0.05)); k.add(w - 0.1, 0.025, d - 0.1, f.a, 0, 0.14, cz); return; }
  if (st === 'console') { k.add(w, th, d, f.a, 0, h - th / 2, d / 2 + 0.05); for (const s of [-1, 1]) k.add(0.04, h - th, d - 0.04, f.b, s * (w / 2 - 0.08), (h - th) / 2, d / 2 + 0.05); k.add(w - 0.2, 0.03, d - 0.06, f.b, 0, 0.25, d / 2 + 0.05); lampOn(k, -w / 2 + 0.3, h, d / 2 + 0.05); k.cyl(0.06, 0.04, 0.2, mat('#9fd6ff', 0.6), w / 2 - 0.3, h + 0.1, d / 2 + 0.05, 10); return; }
  k.add(w, th, d, f.a, 0, h - th / 2, cz); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(0.05, h - th, 0.05, f.b, sx * (w / 2 - 0.06), (h - th) / 2, cz + sz * (d / 2 - 0.06));
}
const tableB: B = (f, o) => { const k = kit(); table(k, o, f); if (o.style === 'legs' && n(o.w) > 1.2) k.add(0.5, 0.03, 0.34, C.dark, -0.2, n(o.h) + 0.015, 0.5); return k.g; };
const tvB: B = (f, o) => {
  const k = kit(), st = String(o.style), w = st === 'basic' || st === 'classic' ? 2 : 3;
  const sm = new THREE.MeshBasicMaterial({ color: '#14161e', toneMapped: false }); k.g.userData.screens = [sm];
  const tv = (tw: number, th: number, y: number, z: number) => { k.add(tw, th, 0.05, C.dark, 0, y, z); k.add(tw - 0.08, th - 0.08, 0.005, sm, 0, y, z + 0.028); };
  if (st === 'basic') { k.add(1.8, 0.04, 0.4, f.a, 0, 0.4, 0.3); for (const s of [-1, 1]) k.add(0.04, 0.4, 0.38, f.b, s * 0.85, 0.2, 0.3); tv(0.9, 0.55, 0.72, 0.28); k.add(0.1, 0.06, 0.1, C.dark, 0, 0.45, 0.28); }
  else if (st === 'classic') { k.add(1.92, 0.5, 0.42, f.a, 0, 0.27, 0.23); for (const x of [-0.48, 0.48]) k.add(0.03, 0.1, 0.02, C.steel, x, 0.34, 0.45); tv(1.3, 0.76, 1.06, 0.2); k.add(0.2, 0.3, 0.05, C.dark, 0, 0.68, 0.2); }
  else if (st === 'wall') { k.add(w - 0.1, 0.36, 0.4, f.a, 0, 0.5, 0.25); k.add(w - 0.14, 0.04, 0.42, f.b, 0, 0.7, 0.25); tv(2.1, 1.2, 1.45, 0.06); for (const x of [-1, 1]) k.add(0.04, 0.6, 0.04, C.dark, x * 1.3, 1.45, 0.06); }
  else { k.add(w - 0.1, 0.56, 0.5, f.a, 0, 0.3, 0.28); k.add(w - 0.06, 0.04, 0.54, f.b, 0, 0.6, 0.28); for (const x of [-1, 1]) { k.add(0.04, 0.58, 0.04, C.brass, x * 0.6, 0.3, 0.56); k.add(0.2, 0.9, 0.2, C.black, x * 1.25, 0.45, 0.3); k.cyl(0.07, 0.07, 0.03, C.steel, x * 1.25, 0.9, 0.3 + 0.1); } tv(2.2, 1.28, 1.35, 0.12); }
  void w; return k.g;
};
function chair(k: K, x: number, z: number, f: Cols, yaw: number, st: string) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; k.g.add(g);
  const add = (w: number, h: number, d: number, m: THREE.Material, px: number, py: number, pz: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); };
  add(0.4, 0.05, 0.4, f.a, 0, 0.45, 0); add(0.4, st === 'designer' ? 0.5 : 0.4, 0.05, f.a, 0, st === 'designer' ? 0.72 : 0.68, -0.18);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(st === 'basic' ? 0.025 : 0.04, 0.43, st === 'basic' ? 0.025 : 0.04, st === 'basic' ? C.steel : C.woodD, sx * 0.17, 0.215, sz * 0.17);
}
/** a table with chairs tucked in on every side, every chair facing the table (its back to the outside) */
const dining: B = (f, o) => {
  const k = kit(), st = String(o.style), seats = n(o.seats, 4), zc = 1;
  if (st === 'round') { k.cyl(0.58, 0.58, 0.04, f.a, 0, 0.72, zc, 24); k.cyl(0.1, 0.16, 0.7, f.b, 0, 0.35, zc, 12); k.cyl(0.35, 0.35, 0.03, f.b, 0, 0.015, zc, 16); for (const [x, z, y] of [[0, 0.28, 0], [0, 1.72, Math.PI], [-0.72, 1, Math.PI / 2], [0.72, 1, -Math.PI / 2]]) chair(k, x, z, { ...f, a: C.ceramic }, y, 'designer'); return k.g; }
  const tw = seats === 6 ? 2.0 : seats === 4 ? 1.3 : 0.7, td = seats === 2 ? 0.7 : 0.8;
  k.add(tw, 0.05, td, f.a, 0, 0.725, zc); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(st === 'designer' ? 0.07 : 0.05, 0.7, st === 'designer' ? 0.07 : 0.05, f.b, sx * (tw / 2 - 0.07), 0.35, zc + sz * (td / 2 - 0.07));
  const cf: Cols = { ...f, a: st === 'basic' ? C.woodL : f.b }, xs = seats === 6 ? [-0.6, 0, 0.6] : seats === 4 ? [-0.35, 0.35] : [0];
  for (const x of xs) { chair(k, x, zc - td / 2 - 0.04, cf, 0, st); chair(k, x, zc + td / 2 + 0.04, cf, Math.PI, st); }
  return k.g;
};
const deskB: B = (f, o) => {
  const k = kit(), st = String(o.style), ell = st === 'exec', W = ell ? 2.9 : 1.9, h = st === 'stand' ? 1.05 : 0.74, scr = (x: number, y: number, z: number, w = 0.6) => { k.add(w, 0.36, 0.03, C.dark, x, y, z); k.add(w - 0.06, 0.3, 0.005, C.screen, x, y, z + 0.022); k.add(0.04, 0.16, 0.04, C.dark, x, y - 0.2, z); };
  if (st === 'basic') { k.add(1.5, 0.04, 0.6, f.a, 0, 0.72, 0.4); for (const s of [-1, 1]) k.add(0.04, 0.7, 0.04, f.b, s * 0.7, 0.35, 0.65); k.add(0.04, 0.7, 0.04, f.b, -0.7, 0.35, 0.15); k.add(0.04, 0.7, 0.04, f.b, 0.7, 0.35, 0.15); scr(0, 1.0, 0.2, 0.5); k.add(0.36, 0.012, 0.12, C.dark, 0, 0.745, 0.5); return k.g; }
  k.add(W, 0.05, 0.72, f.a, 0, h, 0.4); if (st === 'stand') { for (const s of [-1, 1]) { k.add(0.06, h, 0.06, f.b, s * 0.85, h / 2, 0.4); k.add(0.06, 0.04, 0.6, f.b, s * 0.85, 0.02, 0.4); } scr(-0.35, h + 0.3, 0.2); scr(0.35, h + 0.3, 0.2); k.add(0.4, 0.015, 0.14, C.dark, 0, h + 0.03, 0.5); return k.g; }
  for (const s of [-1, 1]) k.add(0.05, h - 0.02, 0.66, f.b, s * (W / 2 - 0.05), h / 2, 0.4);
  if (ell) { k.add(0.86, 0.05, 1.0, f.a, W / 2 - 0.47, h, 1.26); k.add(0.05, h - 0.02, 0.96, f.b, W / 2 - 0.9, h / 2, 1.26); for (const dz of [0.3, 0.5, 0.7]) k.add(0.4, 0.14, 0.01, C.dark, -0.9, 0.4 + dz * 0.3, 0.77); scr(-0.45, h + 0.3, 0.2); scr(0.25, h + 0.3, 0.2); k.add(0.4, 0.015, 0.14, C.dark, -0.1, h + 0.03, 0.5); lampOn(k, -1.25, h + 0.03, 0.2); return k.g; }
  scr(0, 1.06, 0.2); k.add(0.4, 0.015, 0.14, C.dark, 0, 0.77, 0.5); lampOn(k, 0.75, 0.76, 0.2); return k.g;
};
const deskChair: B = (f, o) => {
  const k = kit(), st = String(o.style); k.cyl(0.26, 0.26, 0.03, C.dark, 0, 0.06, 0.5, 5); k.cyl(0.03, 0.03, 0.3, C.dark, 0, 0.22, 0.5, 6);
  if (st === 'basic') { k.add(0.42, 0.06, 0.4, f.a, 0, 0.42, 0.5); k.add(0.38, 0.36, 0.05, f.a, 0, 0.68, 0.32); return k.g; }
  if (st === 'gaming') { k.add(0.5, 0.1, 0.46, f.a, 0, 0.44, 0.5); k.add(0.46, 0.7, 0.1, f.a, 0, 0.82, 0.3); k.add(0.2, 0.18, 0.12, f.b, 0, 1.28, 0.3); for (const s of [-1, 1]) { k.add(0.08, 0.4, 0.1, f.b, s * 0.27, 0.62, 0.31); k.add(0.06, 0.05, 0.3, C.dark, s * 0.28, 0.62, 0.5); } return k.g; }
  if (st === 'exec') { k.add(0.52, 0.12, 0.5, f.a, 0, 0.44, 0.5); k.add(0.5, 0.8, 0.12, f.a, 0, 0.9, 0.29); k.add(0.48, 0.1, 0.1, f.b, 0, 1.32, 0.29); for (const s of [-1, 1]) { k.add(0.06, 0.05, 0.34, f.b, s * 0.29, 0.62, 0.5); k.add(0.04, 0.2, 0.04, C.dark, s * 0.29, 0.52, 0.5); } return k.g; }
  k.add(0.46, 0.08, 0.44, f.a, 0, 0.42, 0.5); k.add(0.44, 0.5, 0.07, f.a, 0, 0.72, 0.3); return k.g;
};
/** bookshelves: open books, cubes or a glazed cabinet; `rich` adds a crown and a brass rail */
const shelf: B = (f, o, seed) => {
  const k = kit(), r = rng(seed * 31 + 7), w = n(o.w, 1), st = String(o.style), cols = ['#c8402f', '#2f6fe0', '#d79b2b', '#3f9a54', '#6a3fa0', '#efe3c8', '#2a2d38'], iw = w - 0.12, H = st === 'cube' ? 1.0 : o.rich ? 2.4 : 2.0, rows = st === 'cube' ? 2 : o.rich ? 5 : 4, rh = (H - 0.04) / rows;
  k.add(iw, H, 0.04, f.b, 0, H / 2, 0.04); for (const s of [-1, 1]) k.add(0.04, H, 0.36, f.a, s * (w / 2 - 0.04), H / 2, 0.2); for (let i = 0; i <= rows; i++) k.add(iw, 0.035, 0.34, f.a, 0, 0.02 + i * rh, 0.2);
  if (st === 'cube') { for (let c = 1; c < w; c++) k.add(0.03, rh, 0.34, f.a, -iw / 2 + c * iw / w, 0.02 + rh * 1.5, 0.2); for (let i = 0; i < 3; i++) { const x = -iw / 2 + 0.2 + r() * (iw - 0.5), y = 0.04 + (i % 2) * rh; k.add(0.2, 0.2, 0.2, mat(cols[Math.floor(r() * cols.length)], 0.1), x, y + 0.12, 0.2); } return k.g; }
  if (st === 'glass') { k.add(iw, H - 0.1, 0.02, glassM(), 0, H / 2, 0.39); for (let i = 0; i < rows; i++) for (let j = 0; j < 2; j++) { const y = 0.04 + i * rh; if (r() < 0.8) k.cyl(0.06, 0.05, 0.2, mat(['#9fd6ff', '#f0a0c0', '#f6f4ee', '#d8b04a'][Math.floor(r() * 4)], 0.6), -0.18 + j * 0.34, y + 0.13, 0.2, 10); } k.add(iw + 0.04, 0.04, 0.4, f.b, 0, H + 0.02, 0.2); return k.g; }
  for (let i = 0; i < rows; i++) { let x = -iw / 2 + 0.03; while (x < iw / 2 - 0.12) { const bw = 0.05 + r() * 0.05, bh = Math.min(rh - 0.06, 0.28 + r() * 0.12); k.add(bw, bh, 0.24, mat(cols[Math.floor(r() * cols.length)], 0.1), x + bw / 2, 0.04 + i * rh + bh / 2 + 0.02, 0.2); x += bw + 0.005; if (r() < 0.12) x += 0.18; } }
  if (o.rich) { k.add(w + 0.06, 0.08, 0.42, f.b, 0, H + 0.04, 0.2); k.add(0.02, H - 0.1, 0.02, C.brass, w / 2 + 0.03, H / 2, 0.4); }
  return k.g;
};
const wardrobe: B = (f, o) => {
  const k = kit(), nn = n(o.n, 1), w = nn - 0.08, st = String(o.style), H = st === 'basic' ? 2.0 : 2.3;
  k.add(w, H, 0.6, f.a, 0, H / 2 + 0.03, 0.32);
  if (st === 'mirror') { const t = canvas(64, 128, (c, cw, ch) => { const g = c.createLinearGradient(0, 0, cw, ch); g.addColorStop(0, '#dcecf6'); g.addColorStop(1, '#9cc0d6'); c.fillStyle = g; c.fillRect(0, 0, cw, ch); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.moveTo(cw * 0.2, ch); c.lineTo(cw * 0.55, 0); c.lineTo(cw * 0.72, 0); c.lineTo(cw * 0.37, ch); c.fill(); });
    for (let i = 0; i < nn; i++) { const x = -w / 2 + (i + 0.5) * (w / nn), p = new THREE.Mesh(new THREE.PlaneGeometry(w / nn - 0.06, H - 0.2), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); p.position.set(x, H / 2 + 0.03, 0.625); k.g.add(p); if (i) k.add(0.03, H - 0.1, 0.02, f.b, x - w / nn / 2, H / 2 + 0.03, 0.63); } }
  else for (let i = 0; i < nn; i++) { const x = -w / 2 + (i + 0.5) * (w / nn); if (i) k.add(0.02, H - 0.2, 0.02, C.dark, x - w / nn / 2, H / 2 + 0.03, 0.63); k.add(0.03, 0.34, 0.04, st === 'basic' ? C.steel : C.dark, x + (i % 2 ? 0.08 : -0.08), 1.2, 0.64); }
  if (st !== 'basic') { k.add(w + 0.04, 0.06, 0.64, f.b, 0, H + 0.06, 0.32); k.add(w + 0.04, 0.1, 0.64, f.b, 0, 0.05, 0.32); }
  return k.g;
};
const dresser: B = (f, o) => {
  const k = kit(), nn = n(o.n, 2), st = String(o.style), w = nn - 0.12, H = st === 'tall' ? 1.3 : st === 'small' ? 0.7 : st === 'sideboard' ? 0.78 : 0.8, dp = st === 'small' || st === 'tall' ? 0.45 : 0.5;
  if (st === 'sideboard') { for (const sx of [-1, 1]) for (const sz of [0.12, 0.42]) k.add(0.05, 0.2, 0.05, C.brass, sx * (w / 2 - 0.1), 0.1, sz); k.add(w, H - 0.2, dp, f.a, 0, 0.2 + (H - 0.2) / 2, 0.27); for (let i = 1; i < 3; i++) k.add(0.02, H - 0.3, 0.02, C.dark, -w / 2 + i * w / 3, 0.2 + (H - 0.2) / 2, 0.53); for (let i = 0; i < 3; i++) k.add(0.03, 0.12, 0.03, C.brass, -w / 2 + (i + 0.5) * w / 3 + 0.12, 0.5, 0.54); k.add(w + 0.04, 0.04, dp + 0.04, f.b, 0, H + 0.02, 0.27); return k.g; }
  k.add(w, H, dp, f.a, 0, H / 2 + 0.02, 0.27); k.add(w + 0.04, 0.04, dp + 0.04, f.b, 0, H + 0.04, 0.27);
  const drawers = st === 'tall' ? 5 : 3; for (let i = 0; i < drawers; i++) { const y = 0.12 + (i + 0.5) * ((H - 0.14) / drawers); if (i) k.add(w - 0.06, 0.012, 0.012, C.dark, 0, y - (H - 0.14) / drawers / 2, dp + 0.03); for (let c = 0; c < nn; c++) k.add(0.1, 0.03, 0.03, C.steel, -w / 2 + (c + 0.5) * w / nn, y, dp + 0.045); }
  if (st === 'classic') { k.add(0.3, 0.4, 0.03, f.b, 0.45, 1.06, 0.12); lampOn(k, -0.5, H + 0.06, 0.25); }
  return k.g;
};
const counter: B = (f, o) => {
  const k = kit(), nn = n(o.n, 2), st = String(o.style), w = nn - 0.06, top = st === 'premium' ? C.marble : C.top, corner = !!o.corner;
  k.add(w, 0.86, 0.62, f.a, 0, 0.45, 0.33); k.add(w + 0.04, 0.05, 0.66, top, 0, 0.9, 0.34);
  for (let i = 0; i < nn; i++) { const x = -w / 2 + (i + 0.5) * (w / nn); if (i) k.add(0.02, 0.7, 0.02, C.dark, x - w / nn / 2, 0.45, 0.64); if (st !== 'premium') k.add(0.03, st === 'basic' ? 0.1 : 0.14, 0.03, C.steel, x + 0.1, 0.78, 0.65); else k.add(0.5, 0.02, 0.02, C.brass, x, 0.88, 0.65); }
  const sx = -w / 2 + 0.38; k.add(0.5, 0.02, 0.4, C.dark, sx, 0.93, 0.34); k.cyl(0.012, 0.012, 0.22, st === 'premium' ? C.brass : C.steel, sx, 1.03, 0.12, 6); k.add(0.02, 0.02, 0.12, st === 'premium' ? C.brass : C.steel, sx, 1.13, 0.17);
  if (nn > 1) for (const [x, z] of [[0.2, 0.22], [0.5, 0.22], [0.2, 0.46], [0.5, 0.46]]) k.cyl(0.1, 0.1, 0.015, st === 'premium' ? C.black : C.dark, w / 2 - 0.75 + x, 0.93, z);
  if (corner) { const x = w / 2 - 0.33; k.add(0.62, 0.86, 1.12, f.a, x, 0.45, 1.2); k.add(0.66, 0.05, 1.12, top, x, 0.9, 1.23); k.add(0.03, 0.14, 0.03, C.steel, x - 0.12, 0.78, 1.77); }
  return k.g;
};
const island: B = (f, o) => {
  const k = kit(), big = !!o.big, w = big ? 2.9 : 1.9, d = big ? 0.9 : 0.7, z = big ? 0.62 : 0.4;
  k.add(w, 0.86, d, f.a, 0, 0.45, z); k.add(w + 0.1, 0.05, d + 0.12, C.marble, 0, 0.9, z + 0.02); for (let i = 1; i < (big ? 4 : 3); i++) k.add(0.02, 0.7, 0.02, C.dark, -w / 2 + i * w / (big ? 4 : 3), 0.45, z + d / 2 + 0.01);
  const ns = big ? 4 : 2; for (let i = 0; i < ns; i++) { const x = -w / 2 + (i + 0.5) * (w / ns), zz = z + d / 2 + 0.32; k.cyl(0.17, 0.17, 0.05, mat('#2a2d38', 0.3), x, 0.62, zz); k.cyl(0.02, 0.02, 0.6, C.steel, x, 0.3, zz, 6); k.cyl(0.14, 0.14, 0.02, C.steel, x, 0.01, zz); }
  if (big) { k.add(0.5, 0.02, 0.4, C.dark, -0.9, 0.93, z); k.cyl(0.012, 0.012, 0.22, C.brass, -0.9, 1.03, z - 0.15, 6); }
  return k.g;
};
/** a fridge with doors that really open (they are separate, inked pieces; `userData.doors` holds their pivots and the way each swings) */
const fridge: B = (f, o) => {
  const k = kit(), st = String(o.style), dbl = st === 'double', W = dbl ? 1.84 : 0.84, H = st === 'small' ? 1.2 : 1.9, fl = !!o.flip;
  k.add(W, H, 0.6, f.a, 0, H / 2, 0.33);
  k.add(W - 0.12, H - 0.16, 0.02, C.white, 0, H / 2, 0.635);
  const shelves = st === 'small' ? [0.35, 0.75] : [0.4, 0.8, 1.2, 1.6];
  const prods = ['#d84a3a', '#f2c744', '#3f9a54', '#9fd6ff', '#f4f1ea'];
  shelves.forEach((y, n) => { k.add(W - 0.16, 0.02, 0.3, C.steel, 0, y, 0.5); for (let c = 0; c < (dbl ? 7 : 3); c++) k.cyl(0.035, 0.035, 0.12, mat(prods[(c + n) % prods.length], 0.4), -(W - 0.3) / 2 + c * ((W - 0.3) / Math.max(1, (dbl ? 6 : 2))), y + 0.07, 0.45 + (c % 2) * 0.08, 8); });
  const doors: { pivot: THREE.Group; dir: number }[] = [];
  const door = (hx: number, width: number, dir: number, y0: number, y1: number) => {
    const piv = new THREE.Group(); piv.position.set(hx, 0, 0.66); k.g.add(piv);
    const slab = inked(new THREE.Mesh(new THREE.BoxGeometry(width - 0.02, y1 - y0, 0.05), f.a)); slab.position.set(-dir * width / 2, (y0 + y1) / 2, 0.0); slab.castShadow = slab.receiveShadow = true; piv.add(slab);
    const hnd = new THREE.Mesh(new THREE.BoxGeometry(0.03, Math.min(0.5, (y1 - y0) * 0.5), 0.04), C.dark); hnd.position.set(-dir * (width - 0.1), (y0 + y1) / 2 + (y1 - y0) * 0.15, 0.04); piv.add(hnd);
    doors.push({ pivot: piv, dir });
  };
  if (dbl) { door(-W / 2, W / 2, -1, 0.04, H - 0.02); door(W / 2, W / 2, 1, 0.04, H - 0.02); }
  else if (st === 'small') door(fl ? W / 2 : -W / 2, W, fl ? 1 : -1, 0.04, H - 0.02);
  else door(fl ? W / 2 : -W / 2, W, fl ? 1 : -1, 0.04, H - 0.02);
  k.g.userData.doors = doors; return k.g;
};
const bed: B = (f, o) => {
  const k = kit(), w = n(o.w, 1), st = String(o.style), bw = w - 0.08, z0 = 0.04, hb = st === 'basic' ? 0.7 : st === 'classic' ? 0.95 : 1.15;
  if (st === 'basic') { for (const sx of [-1, 1]) { k.add(0.04, 0.3, 1.94, C.steel, sx * (bw / 2 - 0.02), 0.2, z0 + 0.97); k.add(0.04, 0.7, 0.04, C.steel, sx * (bw / 2 - 0.02), 0.35, z0 + 0.04); k.add(0.04, 0.35, 0.04, C.steel, sx * (bw / 2 - 0.02), 0.18, z0 + 1.9); } k.add(bw - 0.08, 0.025, 1.9, C.dark, 0, 0.25, z0 + 0.97); k.add(bw - 0.04, 0.04, 0.04, C.steel, 0, 0.55, z0 + 0.04); }
  else { k.add(bw, 0.3, 1.94, st === 'uph' || st === 'poster' ? C.woodD : C.woodD, 0, 0.2, z0 + 0.97); k.add(bw, hb, st === 'uph' ? 0.14 : 0.08, st === 'uph' ? f.a : C.wood, 0, hb / 2 + 0.16, z0 + (st === 'uph' ? 0.07 : 0.04)); if (st === 'uph') k.add(bw - 0.12, hb - 0.3, 0.03, f.b, 0, hb / 2 + 0.2, z0 + 0.155); }
  k.add(bw - 0.1, 0.24, 1.84, C.sheet, 0, 0.47, z0 + 1.0); k.add(bw - 0.08, 0.27, 1.1, f.a, 0, 0.48, z0 + 1.36); k.add(bw - 0.08, 0.06, 0.2, f.b, 0, 0.65, z0 + 0.8);
  for (let i = 0; i < w; i++) { const x = w === 1 ? 0 : (-bw / 2 + (i + 0.5) * (bw / w)), p = k.add(w === 1 ? 0.6 : bw / w - 0.12, 0.14, 0.42, C.white, x, 0.64, z0 + 0.38); p.rotation.x = -0.12; }
  if (st === 'poster') { for (const sx of [-1, 1]) for (const sz of [0.06, 1.98]) k.add(0.08, 2.1, 0.08, C.woodD, sx * (bw / 2 - 0.05), 1.05, sz); for (const sx of [-1, 1]) k.add(0.04, 0.04, 1.96, f.b, sx * (bw / 2 - 0.05), 2.08, 1.02); k.add(bw - 0.1, 0.04, 0.04, f.b, 0, 2.08, 0.06); k.add(bw - 0.1, 0.04, 0.04, f.b, 0, 2.08, 1.98); }
  return k.g;
};
const night: B = (f, o) => {
  const k = kit(), st = String(o.style);
  if (st === 'basic') { k.add(0.42, 0.04, 0.36, f.a, 0, 0.48, 0.25); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(0.03, 0.46, 0.03, f.b, sx * 0.18, 0.23, 0.25 + sz * 0.14); lampOn(k, 0, 0.5, 0.25); return k.g; }
  if (st === 'designer') { k.cyl(0.24, 0.24, 0.46, f.a, 0, 0.25, 0.3, 20); k.cyl(0.25, 0.25, 0.02, C.brass, 0, 0.48, 0.3, 20); for (const a of [0, 2.1, 4.2]) k.cyl(0.015, 0.015, 0.06, C.brass, Math.sin(a) * 0.16, 0.02, 0.3 + Math.cos(a) * 0.16, 6); lampOn(k, 0, 0.5, 0.3); return k.g; }
  k.add(0.5, 0.5, 0.46, f.a, 0, 0.27, 0.25); k.add(0.44, 0.02, 0.01, C.dark, 0, 0.35, 0.49); k.add(0.1, 0.02, 0.02, C.steel, 0, 0.44, 0.5); lampOn(k, 0, 0.52, 0.25); return k.g;
};

const BUILD: Record<string, B> = { sofa, wing, egg, bean, pouf, stool, ottoman, bench, chaise, table: tableB, tv: tvB, dining, desk: deskB, chair: deskChair, shelf, wardrobe, dresser, counter, island, fridge, bed, night, ...DECOR };
/** a model of catalogue item `id` in colourway `colour` (an index into its tint's list); `seed` varies books and paintings; `flip` mirrors it left to right */
export function buildItem(id: string, colour = 0, seed = 0, flip = false): THREE.Group {
  const d = def(id), b = d && BUILD[d.model]; if (!d || !b) return kit().g;
  const list = COLOURS[d.tint], c = list[((colour % list.length) + list.length) % list.length];
  const g = b({ a: mat(c.c1), b: mat(c.c2), c1: c.c1, c2: c.c2 }, d.model === 'fridge' ? { ...d.o, flip } : d.o, seed);
  return flip && d.layer !== 'wall' && d.model !== 'tv' && d.model !== 'fridge' ? mirrored(g) : g;
}
void lit;
