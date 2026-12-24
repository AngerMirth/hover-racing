import * as THREE from 'three';
import { arch, bake } from './toon.ts';
import { canvas, rng } from './kit.ts';
import { benchTexture, cartCutout, cratesCutout, toolWall } from './clutter.ts';
import { buildWing } from './wing.ts';
import { buildOffice } from './office.ts';
import { buildInventory } from './inventory.ts';
import { buildLab } from './lab.ts';
import { buildSite, buildYard } from './site.ts';
import { buildPits } from './pits.ts';
import { INK, PALETTE } from './tokens.ts';
import { type ArmGoal } from './figure.ts';
import { createPerson } from './person.ts';
import { actor, type Actor } from './podium.ts';
import type { AvatarLook } from './people.ts';
import { advancePhase } from './gait.ts';
import type { HairStyle } from './people.ts';
import { GESTURES, blink, flyby, glance, hash, idleGesture, gesturePose, lampSway, sun, type Gesture } from './life.ts';
import type { Look, Mood } from './mechanic.ts';

/**
 * The workshop as a living 3D diorama (visual direction: claude/3d_diorama_direction.md): a fixed, near-isometric camera looking into a cutaway team facility (back and right
 * walls standing, roof opened to its trusses), built from the same toon materials and inked outlines as the cars. The player only observes; the mechanic keeps a station beside the car and
 * tasks and reacts to what the player does. The room is a presentation layer: what she does comes from the game state handed in (`setContext`) and from the player's actions.
 * Same public surface as the 2D `workshopArt`, so the app can switch between them.
 */
const V = THREE.Vector3, v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HW = 6.5, HD = 4.6, HT = 5.2;
/** The championship monitor: the screen app/standscreen.ts paints, its width on the wall, and the frame round it as a share of the screen. */
export const SCREEN_W = 1100, SCREEN_H = 1000;
const MON_W = 2.45;
export const MON_BEZEL = { x: 0.14 / MON_W, y: (0.14 * SCREEN_W) / (MON_W * SCREEN_H) };
/** where the car sits and the angle of the view, so the 'front quarter / side / rear' chips keep their meaning */
export const DIO = { car: v3(-0.5, 0, 0.5), az: Math.atan2(-0.68, 0.95), elev: 0.56, dist: 25, target: v3(0.1, 1.15, 0.2), fov: 22 };

type Task = 'idle' | 'tablet' | 'inspect' | 'bench' | 'screen' | 'watch' | 'chest';
export interface Context { /** race weekend garage stage: the mechanic prepares the car */ garage: boolean }
type Spot = { x: number; z: number; yaw: number };

export function createDiorama(scene: THREE.Scene, key: THREE.DirectionalLight, carNumber?: number) {
  const root = new THREE.Group(), room = new THREE.Group(); root.add(room); scene.add(root);
  const r = rng(11);
  // ---------- textures and materials
  const tile = (draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, size = 512) => { const t = canvas(size, size, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const floorTex = tile((c, w, h) => { c.fillStyle = '#6f7684'; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '20,24,40'},${0.03 + r() * 0.05})`; c.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 4); } c.strokeStyle = '#3d4352'; c.lineWidth = 5; c.strokeRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 3; c.strokeRect(8, 8, w - 16, h - 16); });
  const wallTex = tile((c, w, h) => { c.fillStyle = '#dbc9a3'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += w / 2) { c.fillStyle = 'rgba(120,96,60,.28)'; c.fillRect(x, 0, 4, h); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(x + 4, 0, 3, h); } for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(90,70,40,${0.02 + r() * 0.04})`; c.fillRect(r() * w, r() * h, 3, 2 + r() * 12); } });
  const M = {
    floor: arch({ map: floorTex, color: '#ffffff', spec: 0 }), wall: arch({ map: wallTex, color: '#ffffff', spec: 0 }), wain: arch({ color: '#2c6f78', spec: 0.15 }), trim: arch({ color: '#f2a900', spec: 0.4 }),
    steel: arch({ color: '#59647a', spec: 0.6 }), steelL: arch({ color: '#aab4c4', spec: 0.8 }), dark: arch({ color: '#2a2d38', spec: 0.4 }), wood: arch({ color: '#a8743f', spec: 0.15 }), red: arch({ color: '#c8402f', spec: 0.5 }),
    plinth: arch({ color: '#3b4152', spec: 0.2 }), teal: arch({ color: '#14c4b8', spec: 0.4 }), cream: arch({ color: '#f1e4c4', spec: 0.2 }), rubber: arch({ color: '#23252e', spec: 0.1 }), blue: arch({ color: '#2f6fe0', spec: 0.4 }),
    glass: new THREE.MeshToonMaterial({ color: '#9fd6ff', transparent: true, opacity: 0.38 }), plum: arch({ color: '#6a3fa0', spec: 0.3 }),
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = room, uv = false) => {
    const g = new THREE.BoxGeometry(w, h, d); if (uv) { const a = g.attributes.uv, sx = Math.max(w, d) / 2, sy = h / 2; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * sx, a.getY(i) * sy); }
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
  };
  const cylM = (rt: number, rb: number, h: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = room, seg = 14) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };
  const animated = new Set<THREE.Object3D>();

  // ---------- floor, plinth, walls
  floorTex.repeat.set(HW, HD);
  const fl = box(HW * 2, 0.5, HD * 2, M.floor, 0, -0.25, 0, room, false); { const a = (fl.geometry as THREE.BoxGeometry).attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * HW, a.getY(i) * HD); }
  box(HW * 2 + 0.3, 0.55, HD * 2 + 0.3, M.plinth, 0, -0.8, 0); box(HW * 2 + 0.34, 0.07, HD * 2 + 0.34, M.trim, 0, -0.5, 0);
  const DX0 = -4.9, DX1 = -1.7, DH = 3.5; // roller door opening in the back wall
  const wall = (w: number, h: number, d: number, x: number, y: number, z: number, parent: THREE.Object3D = room) => box(w, h, d, M.wall, x, y, z, parent, true);
  wall(DX0 + HW, HT, 0.3, (DX0 - HW) / 2, HT / 2, -HD); wall(HW - DX1, HT, 0.3, (HW + DX1) / 2, HT / 2, -HD); wall(DX1 - DX0, HT - DH, 0.3, (DX0 + DX1) / 2, DH + (HT - DH) / 2, -HD);
  // right wall with a window (z 0.6..3.6, y 1.3..3.4) and the screen bay. It lives in its own group: from facility level 2 the inventory wing stands to its right and the wall is taken away
  const rw = new THREE.Group(); root.add(rw);
  const WZ0 = 0.6, WZ1 = 3.6, WY0 = 1.3, WY1 = 3.4;
  wall(0.3, HT, HD - WZ1 + 0.0, HW, HT / 2, (WZ1 + HD) / 2, rw); wall(0.3, HT, WZ0 + HD, HW, HT / 2, (-HD + WZ0) / 2, rw); wall(0.3, WY0, WZ1 - WZ0, HW, WY0 / 2, (WZ0 + WZ1) / 2, rw); wall(0.3, HT - WY1, WZ1 - WZ0, HW, WY1 + (HT - WY1) / 2, (WZ0 + WZ1) / 2, rw);
  const glass = box(0.06, WY1 - WY0, WZ1 - WZ0, M.glass, HW, (WY0 + WY1) / 2, (WZ0 + WZ1) / 2, rw); glass.castShadow = false;
  for (const z of [WZ0 + (WZ1 - WZ0) / 3, WZ0 + (WZ1 - WZ0) * 2 / 3]) box(0.12, WY1 - WY0, 0.07, M.steel, HW - 0.02, (WY0 + WY1) / 2, z, rw); box(0.12, 0.07, WZ1 - WZ0, M.steel, HW - 0.02, (WY0 + WY1) / 2, (WZ0 + WZ1) / 2, rw);
  for (const [y, h] of [[WY0, 0.1], [WY1, 0.1]] as const) box(0.2, h, WZ1 - WZ0 + 0.2, M.steel, HW - 0.04, y, (WZ0 + WZ1) / 2, rw);
  // wainscot and coping
  box(0.34, 1.15, HD * 2 - 0.1, M.wain, HW - 0.04, 0.58, 0, rw); box(DX0 + HW - 0.05, 1.15, 0.34, M.wain, (DX0 - HW) / 2, 0.58, -HD + 0.04); box(HW - DX1, 1.15, 0.34, M.wain, (HW + DX1) / 2, 0.58, -HD + 0.04);
  box(0.4, 0.14, HD * 2 + 0.4, M.trim, HW, HT + 0.07, 0, rw); box(HW * 2 + 0.4, 0.14, 0.4, M.trim, 0, HT + 0.07, -HD);
  box(0.36, 0.08, HD * 2, M.trim, HW - 0.06, 1.18, 0, rw); box(HW * 2 - 0.2, 0.08, 0.36, M.trim, -0.1, 1.18, -HD + 0.06);
  // backdrops seen through the door and the window: golden-hour sky and a skyline
  const skyTex = canvas(512, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#6bb8ff'); g.addColorStop(0.55, '#ffd9a0'); g.addColorStop(1, '#f3b27a'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#fff4d8'; c.beginPath(); c.arc(w * 0.78, h * 0.5, 26, 0, 7); c.fill(); for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.ellipse(60 + i * 120 + r() * 30, 50 + r() * 60, 40, 11, 0, 0, 7); c.fill(); } c.fillStyle = '#7d6aa8'; let x = 0; while (x < w) { const bw = 18 + r() * 34, bh = 30 + r() * 70; c.fillRect(x, h - bh, bw, bh); x += bw + 2; } c.fillStyle = '#5b4a85'; x = 8; while (x < w) { const bw = 14 + r() * 24, bh = 18 + r() * 40; c.fillRect(x, h - bh, bw, bh); x += bw + 6; } });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false })); back.position.set(-3.3, 0.3, -HD - 2.5); room.add(back);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.8), new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false })); side.rotation.y = -Math.PI / 2; side.position.set(HW + 0.6, 2.1, 1.7); room.add(side);
  // door frame and the rolling door (slats lowered by an amount that changes each visit)
  box(0.22, DH + 0.1, 0.4, M.steel, DX0, DH / 2, -HD + 0.05); box(0.22, DH + 0.1, 0.4, M.steel, DX1, DH / 2, -HD + 0.05); box(DX1 - DX0 + 0.4, 0.3, 0.4, M.steel, (DX0 + DX1) / 2, DH + 0.1, -HD + 0.05);
  const slats = new THREE.Group(); room.add(slats); animated.add(slats);
  const slatMat = arch({ color: '#9aa7bb', spec: 0.7 }); for (let i = 0; i < 12; i++) box(DX1 - DX0 - 0.1, 0.27, 0.08, slatMat, (DX0 + DX1) / 2, DH - 0.15 - i * 0.29, -HD + 0.08, slats);
  box(DX1 - DX0 - 0.1, 0.14, 0.2, M.trim, (DX0 + DX1) / 2, 0, -HD + 0.08, slats).position.y = DH - 12 * 0.29 - 0.02;
  // ---------- roof opened to its trusses, with hanging lamps
  // only the rafters that stay behind the action: stubs from the back and right walls, and one rail along the back for the lamps
  for (const x of [-4.4, -0.3, 3.8]) { box(0.28, 0.36, 1.7, M.steel, x, HT - 0.05, -HD + 0.85); box(0.3, 0.06, 1.7, M.trim, x, HT + 0.16, -HD + 0.85); }
  for (const z of [-2.2, 1.0, 3.6]) box(1.5, 0.2, 0.18, M.steel, HW - 0.75, HT - 0.4, z);
  box(HW * 2 - 0.2, 0.2, 0.18, M.steel, -0.1, HT - 0.4, -2.9);
  cylM(0.1, 0.1, HW * 2, M.steelL, 0, HT - 0.7, -HD + 0.35).rotation.z = Math.PI / 2;
  const lampG: { g: THREE.Group; ph: number }[] = [];
  const makeLamp = (x: number, z: number, parent: THREE.Object3D = room) => {
    const g = new THREE.Group(); g.position.set(x, HT - 0.25, z); parent.add(g); animated.add(g);
    cylM(0.012, 0.012, 1.0, M.dark, 0, -0.5, 0, g, 5); const shade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.3, 18, 1, true), arch({ color: '#f2a900', spec: 0.5, side: THREE.DoubleSide })); shade.position.y = -1.1; shade.castShadow = false; g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff2c4', toneMapped: false })); bulb.position.y = -1.14; g.add(bulb); lampG.push({ g, ph: x + z });
  };
  for (const [x, z] of [[-3.6, -2.9], [1.75, -2.9], [3.8, -2.9]] as const) makeLamp(x, z);
  // ---------- back wall furniture: pegboard, banner, shelf, workbench
  // painted clutter (art/clutter.ts): the tool wall above the bench, the bench top, and two flat standing cut-outs. Textures are lit by the same toon ramp as the room; `gain` lifts the paint to match.
  const lit = (map: THREE.Texture, gain = 1.35, alpha = false) => { const m = arch({ map, color: '#ffffff', spec: 0 }); m.color.setScalar(gain); if (alpha) m.alphaTest = 0.5; return m; };
  const pegM = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.76), lit(canvas(1792, 900, toolWall), 1.6)); pegM.position.set(3.6, 2.5, -HD + 0.17); pegM.receiveShadow = true; room.add(pegM); box(3.5, 0.08, 0.1, M.trim, 3.6, 3.38, -HD + 0.2); box(3.5, 0.08, 0.1, M.trim, 3.6, 1.62, -HD + 0.2);
  const flat: THREE.Object3D[] = [];
  const benchM = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.85), lit(canvas(2048, 486, benchTexture), 1.25)); benchM.rotation.x = -Math.PI / 2; benchM.position.set(3.2, 1.026, -HD + 0.65); benchM.receiveShadow = true; room.add(benchM); flat.push(benchM);
  const shadowTex = canvas(128, 64, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(14,16,38,.5)'); g.addColorStop(1, 'rgba(14,16,38,0)'); c.fillStyle = g; c.save(); c.scale(1, h / w); c.fillRect(0, 0, w, w); c.restore(); });
  const cutout = (draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, pw: number, ph: number, wm: number, x: number, z: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = DIO.az; room.add(g); const hm = (wm * ph) / pw;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wm, hm), lit(canvas(pw, ph, draw), 1.35, true)); m.position.y = hm / 2; m.receiveShadow = true; g.add(m);
    const sd = new THREE.Mesh(new THREE.PlaneGeometry(wm * 1.5, wm * 0.55), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false })); sd.rotation.x = -Math.PI / 2; sd.position.set(wm * 0.22, 0.014, -wm * 0.12); g.add(sd); flat.push(g);
  };
  cutout(cartCutout, 384, 440, 1.15, 2.1, -2.8); cutout(cratesCutout, 384, 420, 1.3, -1.2, -3.85);
  const banner = canvas(512, 128, (c, w, h) => { c.fillStyle = '#c8402f'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2a900'; c.fillRect(0, h - 16, w, 16); c.fillStyle = '#fff3d6'; c.font = "italic 700 58px 'Chakra Petch', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FEEDER LEAGUE', w / 2, h / 2 - 6); });
  const banM = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ map: banner, toneMapped: false })); banM.position.set(-6.0 + 0.0, 4.15, -HD + 0.18); banM.position.set(0.9, 4.35, -HD + 0.18); room.add(banM); box(2.7, 0.7, 0.05, M.dark, 0.9, 4.35, -HD + 0.14);
  // workbench along the back wall, right part
  box(3.6, 0.12, 0.85, M.wood, 3.2, 0.96, -HD + 0.65); box(3.6, 0.8, 0.8, M.steel, 3.2, 0.48, -HD + 0.65); for (const x of [1.6, 3.2, 4.8]) box(0.9, 0.5, 0.02, M.dark, x, 0.55, -HD + 1.07);
  const vice = box(0.3, 0.2, 0.3, M.red, 4.5, 1.12, -HD + 0.6); void vice; box(0.12, 0.08, 0.5, M.steelL, 4.5, 1.26, -HD + 0.6);
  const mug = cylM(0.07, 0.065, 0.13, M.cream, 1.9, 1.08, -HD + 0.45); mug.userData.mug = true;
  // parts shelving on the back wall (left of the bench) and a rack beside the door
  for (const y of [1.3, 2.2, 3.1]) box(1.5, 0.07, 0.5, M.steel, -5.65, y, -HD + 0.38);
  for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) { box(0.5, 0.45, 0.4, (i + k) % 2 ? M.teal : M.blue, -6.0 + k * 0.7, 1.55 + i * 0.9, -HD + 0.4); }
  // right wall: telemetry screen on the wall (animated) and a parts cabinet
  const scrCan = document.createElement('canvas'); scrCan.width = 512; scrCan.height = 256; const scrTex = new THREE.CanvasTexture(scrCan); scrTex.colorSpace = THREE.SRGBColorSpace;
  const scrM = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.35), new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false })); scrM.rotation.y = -Math.PI / 2; scrM.position.set(HW - 0.24, 2.4, -2.4); room.add(scrM); animated.add(scrM);
  box(0.12, 1.5, 2.85, M.dark, HW - 0.14, 2.4, -2.4); for (const z of [-3.7, -1.1]) box(0.14, 1.7, 0.14, M.steel, HW - 0.18, 0.85, z);
  box(0.8, 2.0, 1.1, M.steel, HW - 0.55, 1.0, 4.0 - 0.7 + 0.0); box(0.82, 0.06, 1.12, M.trim, HW - 0.55, 2.02, 3.3);
  // engine on a stand against the right wall
  box(1.2, 0.1, 0.9, M.steel, 5.5, 0.55, 0.4 - 1.9); box(0.12, 0.55, 0.12, M.steel, 5.1, 0.28, -1.6 + 0.0); box(0.12, 0.55, 0.12, M.steel, 5.9, 0.28, -1.6);
  // ---------- floor props: tyres, crates, cable, bay marking
  for (let i = 0; i < 4; i++) { const t = cylM(0.4, 0.4, 0.26, M.rubber, 5.2, 0.14 + i * 0.27, 3.0, room, 18); t.rotation.y = i; }
  box(0.8, 0.6, 0.8, M.wood, 5.4, 0.3, 1.6 + 0.0).rotation.y = 0.2; box(0.6, 0.5, 0.6, M.wood, -5.5, 0.25, -2.6).rotation.y = -0.3;
  const bay = canvas(1024, 512, (c, w, h) => { c.strokeStyle = '#ffb21e'; c.lineWidth = 14; c.setLineDash([60, 28]); c.strokeRect(14, 14, w - 28, h - 28); c.setLineDash([]); c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 4; c.strokeRect(34, 34, w - 68, h - 68); });
  const bayM = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 4.2), new THREE.MeshBasicMaterial({ map: bay, transparent: true, depthWrite: false, toneMapped: false })); bayM.rotation.x = -Math.PI / 2; bayM.position.set(DIO.car.x, 0.03, DIO.car.z); bayM.rotation.z = 0; room.add(bayM);
  // variable floor item (changes each visit): bucket, crate, coil or nothing
  const items = [0, 1, 2].map((k) => { const g = new THREE.Group(); g.position.set(-3.4 + k * 0.01, 0, -1.6 + 1.9 * k * 0.15); room.add(g); animated.add(g); if (k === 0) { cylM(0.2, 0.16, 0.34, M.blue, 0, 0.17, 0, g); } else if (k === 1) box(0.5, 0.3, 0.4, M.wood, 0, 0.15, 0, g); else { const t = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 16), M.dark); t.rotation.x = Math.PI / 2; t.position.y = 0.06; g.add(t); } return g; });
  bake(room, new Set([...animated, ...flat, bayM, back, side, pegM, banM])); bake(rw, new Set());
  // ---------- the staff wing (facility level 1): its own group, baked once, shown or hidden by `setLevel`
  const wing = new THREE.Group(); wing.visible = false; root.add(wing);
  const wingInfo = buildWing({ wing, M, HD, HT, box: (w, h, d, m, x, y, z, uv) => box(w, h, d, m, x, y, z, wing, uv), cyl: (rt, rb, h, m, x, y, z, seg) => cylM(rt, rb, h, m, x, y, z, wing, seg), lit, skyTex, lamp: (x, z) => makeLamp(x, z, wing), flat });
  bake(wing, new Set([...animated, ...flat]));
  // ---------- the facility around the garage (testing levels 0-4). Ground floor: staff wing left, inventory right (the garage's right wall is taken away). Upper floor, set back so the ground floor stays visible:
  // office above the staff wing, R&D lab above the inventory wing. Each is built at its own coordinates, baked, then moved into place.
  const UP = 6.3; // floor level of the upper storey (the slab sits on the 5.2 m ground wings)
  const ctxFor = (g: THREE.Group): Parameters<typeof buildOffice>[0] => ({ wing: g, num: carNumber, M, HD, HT, box: (w, h, d, m, x, y, z, uv) => box(w, h, d, m, x, y, z, g, uv), cyl: (rt, rb, h, m, x, y, z, seg) => cylM(rt, rb, h, m, x, y, z, g, seg), lit, skyTex, lamp: (x, z) => makeLamp(x, z, g), flat });
  const mkWing = <T,>(build: (k: Parameters<typeof buildOffice>[0]) => T, dx: number, dy: number) => { const g = new THREE.Group(); g.visible = false; root.add(g); const info = build(ctxFor(g)); bake(g, new Set([...animated, ...flat])); g.position.set(dx, dy, 0); return { g, info }; };
  const officeW = mkWing(buildOffice, 7, UP), stores = mkWing(buildInventory, 34, 0), labW = mkWing(buildLab, 0, UP);
  const siteW = mkWing(buildSite, 0, 0), yardW = mkWing(buildYard, 0, 0), pitsW = mkWing(buildPits, 0, 0); siteW.g.visible = true;
  const office = officeW.g, storesG = stores.g, lab = labW.g;
  // glass lifts outside the left end of the staff stack and the right end of the inventory stack, reaching the upper floors (static cabs for now)
  const mkLift = (x: number, z: number) => {
    const g = new THREE.Group(); g.visible = false; root.add(g);
    for (const [dx, dz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) box(0.1, UP + 0.6, 0.1, M.steelL, x + dx, (UP + 0.6) / 2, z + dz, g);
    for (const y of [0.05, UP + 0.6]) { box(1.2, 0.1, 1.2, M.steel, x, y, z, g); }
    for (const y of [2.1, 4.2]) { box(1.2, 0.06, 0.06, M.steel, x, y, z + 0.55, g); box(0.06, 0.06, 1.2, M.steel, x - 0.55, y, z, g); }
    const gl1 = box(1.1, UP, 0.04, M.glass, x, UP / 2 + 0.1, z + 0.55, g); gl1.castShadow = false; const gl2 = box(0.04, UP, 1.1, M.glass, x - 0.55, UP / 2 + 0.1, z, g); gl2.castShadow = false;
    box(0.9, 1.15, 0.9, M.teal, x, 0.65, z, g); box(0.5, 0.95, 0.02, M.cream, x, 0.62, z + 0.46, g); box(0.1, 0.1, 0.04, M.trim, x + 0.32, 1.25, z + 0.47, g);
    box(1.2, 0.1, 1.2, M.steelL, x, UP - 0.05, z, g);
    bake(g, new Set()); return g;
  };
  const liftL = mkLift(-14.15, -1.6), liftR = mkLift(14.15, -1.6);
  // ---------- the championship monitor on the back wall, between the roller door and the tool wall. The garage bay is the same at the facility and trackside, so it is in both scenes. Click it for the standings.
  const MON = v3(-0.1, 2.75, -HD + 0.17), monW = MON_W, monH = (monW * SCREEN_H) / SCREEN_W; // the screen's own shape, so flying it up only makes it bigger
  const monCan = document.createElement('canvas'); monCan.width = SCREEN_W * 1.2; monCan.height = SCREEN_H * 1.2; const monTex = new THREE.CanvasTexture(monCan); monTex.colorSpace = THREE.SRGBColorSpace; monTex.anisotropy = 8;
  // its own materials: while it is off the wall it is drawn over everything (and the room behind it dims)
  const monitor = new THREE.Group(); monitor.position.copy(MON); root.add(monitor);
  const monDark = (M.dark as THREE.Material).clone(); monDark.transparent = true;
  const monBody = new THREE.Mesh(new THREE.BoxGeometry(monW + 0.14, monH + 0.14, 0.1), monDark); monBody.castShadow = true;
  const monFace = new THREE.Mesh(new THREE.PlaneGeometry(monW, monH), new THREE.MeshBasicMaterial({ map: monTex, toneMapped: false, transparent: true })); monFace.position.z = 0.056;
  monitor.add(monBody, monFace);
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#06080c', transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false })); veil.visible = false; veil.renderOrder = 998; root.add(veil);
  /** `k` 0 = on the wall, 1 = right up to the camera, covering `rect` (fractions of the canvas, top left origin). */
  const flyMonitor = (camera: THREE.PerspectiveCamera, k: number, rect: { x: number; y: number; w: number; h: number }) => {
    const off = k > 0.001; veil.visible = off; monBody.castShadow = !off;
    for (const [o, order] of [[monBody, 999], [monFace, 1000]] as const) { o.renderOrder = off ? order : 0; const m = o.material as THREE.Material; m.depthTest = !off; }
    if (!off) { monitor.position.copy(MON); monitor.quaternion.identity(); monitor.scale.set(1, 1, 1); return; }
    camera.updateMatrixWorld(); const fwd = camera.getWorldDirection(v3()), D = camera.near * 1.6 + 1;
    // the point at depth D seen at (u, v), fractions of the canvas
    const at = (u: number, v: number, depth: number) => { const d = v3(u * 2 - 1, 1 - v * 2, 0.5).unproject(camera).sub(camera.position); return camera.position.clone().addScaledVector(d, depth / d.dot(fwd)); };
    const mid = at(rect.x + rect.w / 2, rect.y + rect.h / 2, D), wide = at(rect.x, rect.y + rect.h / 2, D).distanceTo(at(rect.x + rect.w, rect.y + rect.h / 2, D)), tall = at(rect.x + rect.w / 2, rect.y, D).distanceTo(at(rect.x + rect.w / 2, rect.y + rect.h, D));
    const e = k * k * (3 - 2 * k);
    monitor.position.lerpVectors(MON, mid, e); monitor.position.y += Math.sin(e * Math.PI) * 0.6; monitor.quaternion.identity().slerp(camera.quaternion, e);
    monitor.scale.set(1 + (wide / (monW + 0.14) - 1) * e, 1 + (tall / (monH + 0.14) - 1) * e, 1);
    veil.position.copy(at(0.5, 0.5, D * 1.05)); veil.quaternion.copy(camera.quaternion); const vh = 2 * D * 1.05 * Math.tan((camera.fov * Math.PI) / 360); veil.scale.set(vh * camera.aspect * 2.2, vh * 2.2, 1); (veil.material as THREE.MeshBasicMaterial).opacity = 0.62 * e;
  };
  // ---------- the animated parts left unbaked: lamps, the screen's backdrop plane, the flying craft, dust
  const craft = new THREE.Group(); { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.35, 4, 8), arch({ color: '#c8402f' })); b.rotation.z = Math.PI / 2; craft.add(b); const gl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), new THREE.MeshBasicMaterial({ color: '#7be0ff', toneMapped: false })); gl.position.x = -0.22; craft.add(gl); } craft.visible = false; room.add(craft);
  const N = 36, dp = new Float32Array(N * 3), dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dp, 3)), new THREE.PointsMaterial({ color: '#fff2c4', size: 0.06, transparent: true, opacity: 0.55, depthWrite: false })); dust.frustumCulled = false; room.add(dust);

  // ---------- the mechanic
  const mech = createPerson(); root.add(mech.group); const figH = 1.12; mech.group.scale.setScalar(figH);
  const clickable = mech.hit;
  let carObj: THREE.Object3D | null = null;
  const C = () => carObj ? carObj.position : DIO.car;
  /** one station beside the car; the actions below all happen in place (no walking: it did not read naturally yet) */
  const STATION = (): Spot => ({ x: C().x + 3.4, z: C().z + 0.7, yaw: Math.atan2(-3.4, -0.7) });
  const SPOT: Record<Task, () => Spot> = { idle: STATION, tablet: STATION, inspect: STATION, bench: STATION, screen: STATION, watch: STATION, chest: STATION };
  const DUR: Record<Task, [number, number]> = { idle: [6, 11], tablet: [9, 16], inspect: [8, 14], bench: [10, 18], screen: [7, 12], watch: [5, 9], chest: [7, 12] };
  // ---------- state
  let t0 = 0, lastT = 0, seed = 1, reduced = false, ctx: Context = { garage: false }, mood: Mood = 'focused', gest: { name: Gesture; t: number } | null = null, asideV = 0, asideT = 0, doorOpen = 0.4, mugOn = true;
  let task: Task = 'idle', mode: 'doing' | 'walking' = 'doing', until = 8, route: { x: number; z: number }[] = [], pos = { x: 2.9, z: 1.2, yaw: 0 }, phase = 0, speed = 0, taskN = 0, lookReq: { to: string; until: number } | null = null, forced: Task | null = null, greetUntil = 0;
  const pick = (): Task => {
    const w: Record<Task, number> = ctx.garage ? { idle: 0.5, tablet: 3, inspect: 2.2, bench: 0, screen: 0, watch: 0, chest: 0 } : { idle: 1.3, tablet: 2.4, inspect: 1.5, bench: 0, screen: 0, watch: 0, chest: 0 };
    let sum = 0; const ks = Object.keys(w) as Task[]; for (const k of ks) if (k !== task) sum += w[k];
    let x = hash(seed * 31 + taskN * 7 + 3) * sum; for (const k of ks) { if (k === task || !w[k]) continue; x -= w[k]; if (x <= 0) return k; } return 'idle';
  };
  const begin = (k: Task, now: number) => { task = k; taskN++; mode = 'doing'; route = []; until = now + DUR[k][0] + hash(seed * 13 + taskN) * (DUR[k][1] - DUR[k][0]); };
  const setAt = (k: Task) => { task = k; const s = SPOT[k](); pos = { x: s.x, z: s.z, yaw: s.yaw }; mode = 'doing'; route = []; };
  const lookPoint = (name: string): THREE.Vector3 | null => {
    const c = C(); switch (name) { case 'car': return v3(c.x, 0.9, c.z); case 'viewer': return viewerPt; case 'door': return v3(-3.3, 2.2, -HD); case 'lamp': return v3(-0.3, 4.2, -1.0); case 'floor': return v3(pos.x + 0.3, 0.1, pos.z + 0.8); case 'tablet': return null; case 'tool': return null; default: return null; }
  };
  const viewerPt = v3(); const hp = v3(), tmp = v3();
  const dir = (yaw: number) => v3(Math.sin(yaw), 0, Math.cos(yaw));
  const armsFor = (k: Task, now: number): { l: ArmGoal; r: ArmGoal; lean: number; look: THREE.Vector3 | null } => {
    const c = C(), s = SPOT[k]();
    switch (k) {
      case 'tablet': return { l: { kind: 'tablet' }, r: { kind: 'tablet' }, lean: 0.04, look: hp.set(pos.x, 1.15, pos.z).addScaledVector(dir(pos.yaw), 0.6) };
      case 'inspect': { const sw = Math.sin(now * 0.4) * 1.1; return { l: { kind: 'cross' }, r: { kind: 'cross' }, lean: 0.03, look: v3(c.x + sw * 0.6, 0.9, c.z + sw) }; }
      case 'bench': return { l: { kind: 'tool' }, r: { kind: 'tool' }, lean: 0.22, look: v3(pos.x + Math.sin(now * 0.4) * 0.5, 1.0, -HD + 0.7) };
      case 'chest': return { l: { kind: 'tool' }, r: { kind: 'tool' }, lean: 0.2, look: v3(-5.6, 0.9, 1.2) };
      case 'screen': return { l: { kind: 'hip' }, r: { kind: 'world', at: v3(HW - 0.35, 1.75 + Math.sin(now * 0.7) * 0.12, -2.4 + Math.sin(now * 0.45) * 0.5) }, lean: 0.03, look: v3(HW, 2.1, -2.4) };
      case 'watch': return { l: { kind: 'cross' }, r: { kind: 'cross' }, lean: 0, look: v3(-3.3, 2.0, -HD) };
      default: return { l: Math.sin(now * 0.05 + seed) > 0 ? { kind: 'cross' } : { kind: 'hip' }, r: Math.sin(now * 0.05 + seed) > 0 ? { kind: 'cross' } : { kind: 'hip' }, lean: 0, look: hash(Math.floor(now / 6.5) + seed) < 0.7 ? v3(c.x, 1, c.z) : null };
    }
    void s;
  };
  const drawScreen = (t: number) => {
    const c = scrCan.getContext('2d')!, w = 512, h = 256; c.fillStyle = '#10141c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2a3a4c'; c.lineWidth = 1; for (let x = 0; x < w; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    c.fillStyle = '#f2a900'; c.font = "700 16px 'Chakra Petch', sans-serif"; c.fillText('TELEMETRY', 14, 24); c.fillStyle = '#6fd3ff'; for (let i = 0; i < 12; i++) { const v = 0.3 + 0.6 * Math.abs(Math.sin(t * 0.9 + i * 1.3)) * (0.6 + 0.4 * Math.sin(t * 0.3 + i)); c.fillRect(14 + i * 20, 130 - v * 80, 14, v * 80); }
    c.strokeStyle = '#7be0b8'; c.lineWidth = 3; c.beginPath(); for (let x = 0; x < 230; x += 4) { const y = 190 + Math.sin(x * 0.05 + t * 1.2) * 20 + Math.sin(x * 0.13 + t * 0.6) * 10; x ? c.lineTo(270 + x, y) : c.moveTo(270 + x, y); } c.stroke();
    c.fillStyle = '#ff6b3d'; for (let i = 0; i < 4; i++) c.fillRect(270, 40 + i * 24, 40 + 150 * (0.5 + 0.5 * Math.sin(t * 0.5 + i * 2)), 10); scrTex.needsUpdate = true;
  };
  drawScreen(0);
  let screenAt = -1, lookAtCache: THREE.Vector3 | null = null; void lookAtCache;
  // ---------- after a race: the owner and perhaps the rival drop into the trackside garage, and the mechanic stops to talk
  const GUEST = { owner: [-2.75, 1.55], mechanic: [-1.45, 2.55], rival: [1.55, 2.6] } as const;
  let guests: { who: 'owner' | 'rival'; p: Actor; seed: number }[] | null = null, wide: { tx: number; ty: number; tz: number; f: number } | null = null;
  // ---------- staff in the wing: each keeps a station and cycles through idle actions (no walking)
  let lvlT = 0, lvlV = 0; const tv = v3();
  type Station = { x: number; z: number; yaw: number; look: THREE.Vector3; y?: number };
  const place = (st: Station, dx: number, dy: number): Station => ({ ...st, x: st.x + dx, y: dy, look: st.look.clone().add(v3(dx, dy, 0)) });
  const mkStaff = (lvl: number, look: Look, short: boolean | HairStyle, st: Station, sd: number, kind: 'table' | 'counter') => {
    const fig = createPerson({ look, short: short === true, hair: typeof short === 'string' ? short : undefined }); fig.group.scale.setScalar(figH); fig.group.position.set(st.x, st.y ?? 0, st.z); fig.group.rotation.y = st.yaw; fig.group.visible = false; root.add(fig.group); fig.group.traverse((o) => { o.castShadow = false; }); fig.setDetail('low'); // staff in the wings cast no shadow: it halves their cost (the mechanic keeps hers)
    return {
      fig, lvl,
      update(t: number, dt: number) {
        const slot = reduced ? 0 : Math.floor((t + sd * 3.1) / 9), h = hash(slot * 7 + sd), pose = h < 0.45 ? 0 : h < 0.75 ? 1 : 2;
        let l: ArmGoal = { kind: 'cross' }, r: ArmGoal = { kind: 'cross' }, lk: THREE.Vector3 | null = st.look, lean = 0;
        if (kind === 'table') { if (pose === 0) { l = r = { kind: 'tablet' }; lean = 0.04; lk = tv.set(st.x, (st.y ?? 0) + 1.1, st.z).addScaledVector(dir(st.yaw), 0.6); } else if (pose === 2) { l = r = { kind: 'hip' }; lk = hash(slot + sd) < 0.5 ? viewerPt : st.look; } }
        else if (pose === 0) { l = r = { kind: 'tool' }; lean = 0.1; } else if (pose === 2) { l = r = { kind: 'hip' }; lk = hash(slot + sd) < 0.5 ? viewerPt : st.look; }
        fig.animate({ t, dt, seed: sd, speed: 0, phase: 0, lean, armL: l, armR: r, look: lk, mood: 'focused', blink: blink(t, sd), gesture: reduced ? null : idleGesture(t, sd) });
      },
    };
  };
  const staff = [
    mkStaff(1, { skin: '#e2b48f', shade: '#c4946f', suit: '#46506a', suitD: '#343c52', hi: '#6fd3ff', hair: '#3a2a1c', hairD: '#5a4634', hairHi: '#c9ced8', iris: '#2f4f7a' }, 'quiff', wingInfo.engineer, 71, 'table'),
    mkStaff(1, { skin: '#8a5a3c', shade: '#6e432b', suit: '#7a3f4a', suitD: '#5c2f38', hi: '#f2a900', hair: '#161420', hairD: '#2e2a3a', hairHi: '#c9ced8', iris: '#3a2a1c' }, 'pony', wingInfo.barista, 113, 'counter'),
    // inventory (ground floor, right of the garage): a clerk behind the counter facing the camera, a loader at the pallets with his back to it
    mkStaff(2, { skin: '#7a5236', shade: '#5f3e28', suit: '#5a6a3a', suitD: '#445129', hi: '#f2a900', hair: '#14101a', hairD: '#2a2432', hairHi: '#c9ced8', iris: '#3a2a1c' }, 'curly', place(stores.info.clerk, 34, 0), 211, 'table'),
    mkStaff(2, { skin: '#e8b890', shade: '#c9966c', suit: '#8a5a2a', suitD: '#6c4420', hi: '#6fd3ff', hair: '#5a4634', hairD: '#7a6248', hairHi: '#c9ced8', iris: '#2f4f7a' }, 'crop', place(stores.info.loader, 34, 0), 241, 'table'),
    // office (upper floor above the staff wing): a manager behind the standing desk, a planner at the strategy wall
    mkStaff(3, { skin: '#c68a62', shade: '#a86f4b', suit: '#2f5a66', suitD: '#234550', hi: '#f2a900', hair: '#2a2018', hairD: '#43362a', hairHi: '#c9ced8', iris: '#3a2a1c' }, 'side', place(officeW.info.manager, 7, UP), 151, 'table'),
    mkStaff(3, { skin: '#f0c9a8', shade: '#d4a984', suit: '#5a3f7a', suitD: '#432e5c', hi: '#6fd3ff', hair: '#7a3a22', hairD: '#9a5236', hairHi: '#c9ced8', iris: '#2f6a4a' }, 'bun', place(officeW.info.planner, 7, UP), 187, 'table'),
    // R&D lab (upper floor above the inventory): the lead at the blueprint wall, a technician at the test rig
    mkStaff(4, { skin: '#9a6a48', shade: '#7d5236', suit: '#e8e4da', suitD: '#c2bdb0', hi: '#14c4b8', hair: '#1a1620', hairD: '#322a3a', hairHi: '#c9ced8', iris: '#3a2a1c' }, 'bob', place(labW.info.lead, 0, UP), 263, 'table'),
    mkStaff(4, { skin: '#f0c9a8', shade: '#d4a984', suit: '#dcd6c8', suitD: '#b8b2a2', hi: '#f2a900', hair: '#3a2a1c', hairD: '#5a4634', hairHi: '#c9ced8', iris: '#2f4f7a' }, 'bald', place(labW.info.tech, 0, UP), 281, 'table'),
  ];
  // ---------- rooms: click a room to give it focus (camera frames it; its hotspots appear). Boxes are for picking only.
  type RoomId = 'garage' | 'staff' | 'inventory' | 'office' | 'lab';
  const B3 = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => new THREE.Box3(v3(x0, y0, z0), v3(x1, y1, z1));
  const ROOMS: { id: RoomId; name: string; lvl: number; box: THREE.Box3; chip: THREE.Vector3; cam: { tx: number; ty: number; tz: number; f: number } }[] = [
    { id: 'garage', name: 'Garage', lvl: 0, box: B3(-HW, -0.5, -HD, HW, HT, HD), chip: v3(3.2, 4.3, 3.6), cam: { tx: DIO.target.x, ty: DIO.target.y, tz: DIO.target.z, f: 1 } },
    { id: 'staff', name: 'Staff room', lvl: 1, box: B3(-13.5, -0.5, -HD, -HW, HT, HD), chip: v3(-10, 4.2, 3.6), cam: { tx: -10, ty: 1.7, tz: 0.2, f: 0.72 } },
    { id: 'inventory', name: 'Inventory', lvl: 2, box: B3(HW, -0.5, -HD, 13.5, HT, HD), chip: v3(10, 4.2, 3.6), cam: { tx: 10, ty: 1.7, tz: 0.2, f: 0.72 } },
    { id: 'office', name: 'Office', lvl: 3, box: B3(-13.5, UP - 0.4, -HD, -HW, UP + 4.6, -0.2), chip: v3(-10, UP + 3.6, -0.6), cam: { tx: -10, ty: UP + 1.5, tz: -2.2, f: 0.7 } },
    { id: 'lab', name: 'R&D lab', lvl: 4, box: B3(HW, UP - 0.4, -HD, 13.5, UP + 4.6, -0.2), chip: v3(10, UP + 3.6, -0.6), cam: { tx: 10, ty: UP + 1.5, tz: -2.2, f: 0.7 } },
  ];
  let venue: 'hq' | 'circuit' = 'hq', lvlBase = 0;
  let focusId: RoomId | null = null, focusLast: RoomId | null = null, fz = 0, fzHold: number | null = null; const hitP = v3();
  const roomOn = (r: (typeof ROOMS)[number]) => r.lvl <= lvlT;
  const api = {
    root,
    /** the car the room is built around (the spots and the walking route are relative to it) */
    setCar(o: THREE.Object3D) { carObj = o; },
    setContext(c: Context) { ctx = c; },
    /** who has come to the garage after a race; null sends them away again */
    setGuests(list: { who: 'owner' | 'rival'; look: AvatarLook }[] | null) {
      for (const g of guests ?? []) g.p.group.removeFromParent();
      // move in close enough to see faces, and back out afterwards
      if (list && !wide) { wide = ROOMS[0].cam; ROOMS[0].cam = { tx: -0.5, ty: 0.9, tz: 1.7, f: 0.66 }; } else if (!list && wide) { ROOMS[0].cam = wide; wide = null; }
      guests = list && list.map((g, i) => { const p = actor(g.look); p.group.scale.setScalar(figH); root.add(p.group); return { who: g.who, p, seed: 37 + i * 13 }; });
    },
    /** just above a head in that company, for their words */
    speaker(who: 'owner' | 'mechanic' | 'rival', out: THREE.Vector3) { const p = who === 'mechanic' ? mech : guests?.find((g) => g.who === who)?.p; if (!p) return null; p.group.updateMatrixWorld(true); p.head().getWorldPosition(out); out.y += 0.45; return out; },
    show(on: boolean) { root.visible = on; },
    update(t: number) {
      const dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t; if (!root.visible) return; const u = t - t0;
      asideV += (asideT - asideV) * Math.min(1, dt * 4);
      // door, lamps, screen, craft, dust
      slats.position.y = doorOpen * (DH - 0.6) * (reduced ? 0.0 : 1) + (reduced ? 0 : 0); for (const l of lampG) l.g.rotation.z = reduced ? 0 : THREE.MathUtils.degToRad(lampSway(t, l.ph));
      if (!reduced && t - screenAt > 0.25) { screenAt = t; drawScreen(t); }
      const fp = flyby(u); craft.visible = !reduced && fp >= 0; if (craft.visible) craft.position.set(-6.1 + fp * 6.4, 3.3 - fp * 0.6, -HD - 1.4);
      for (let i = 0; i < N; i++) { const a = i * 12.9898; dp[i * 3] = ((Math.sin(a) * 4.5 + Math.sin(t * 0.07 + a) * 0.9 + 6.5) % 13) - 6.5; dp[i * 3 + 1] = 0.4 + ((Math.cos(a * 1.7) * 0.5 + 0.5) * 3.8 + (reduced ? 0 : Math.sin(t * 0.21 + a) * 0.25)); dp[i * 3 + 2] = Math.cos(a * 0.7) * 3.9 + (reduced ? 0 : Math.cos(t * 0.1 + a) * 0.3); } dust.geometry.attributes.position.needsUpdate = true;
      // ---- the mechanic's routine
      if (reduced) { if (mode === 'walking') setAt(task); }
      else if (mode === 'walking') {
        const tgt = route[0]; if (!tgt) mode = 'doing'; else {
          const dx = tgt.x - pos.x, dz = tgt.z - pos.z, d = Math.hypot(dx, dz), step = Math.min(d, 1.25 * dt);
          if (d < 0.05) { route.shift(); if (!route.length) { mode = 'doing'; until = Math.max(until, t + 4); } } else {
            pos.x += (dx / d) * step; pos.z += (dz / d) * step; let dy = Math.atan2(dx, dz) - pos.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); pos.yaw += dy * Math.min(1, dt * 7); speed = step / Math.max(dt, 1e-3); phase = advancePhase(phase, step, speed);
          }
        }
      } else { speed = 0; const s = SPOT[task](); let dy = s.yaw - pos.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); if (greetUntil > t) dy = Math.atan2(viewerPt.x - pos.x, viewerPt.z - pos.z) - pos.yaw, dy = Math.atan2(Math.sin(dy), Math.cos(dy)); pos.yaw += dy * Math.min(1, dt * 5); phase += (Math.abs(dy) > 0.2 ? dt * 3 : 0);
        if (t > until && greetUntil < t) { if (forced) { const f = forced; forced = null; begin(f, t); } else begin(pick(), t); } }
      if (mode === 'walking') { /* speed set above */ } else speed *= 0.5;
      if (guests) { const [x, z] = GUEST.mechanic; pos.x = x; pos.z = z; pos.yaw = Math.atan2(viewerPt.x - x, viewerPt.z - z) * 0.6; mode = 'doing'; speed = 0; task = 'idle'; forced = null; until = t + 4; }
      for (const g of guests ?? []) {
        const [x, z] = GUEST[g.who]; g.p.group.position.set(x, 0, z); g.p.group.rotation.y = Math.atan2(viewerPt.x - x, viewerPt.z - z) * (g.who === 'owner' ? 0.75 : 0.5); g.p.group.updateMatrixWorld(true);
        const arms: ArmGoal = { kind: g.who === 'rival' ? 'cross' : 'hip' };
        g.p.animate({ t, dt, seed: g.seed, speed: 0, phase: 0, lean: 0, armL: arms, armR: arms, look: viewerPt, mood: g.who === 'rival' ? 'unimpressed' : 'focused', blink: blink(t, g.seed), gesture: reduced ? null : idleGesture(t, g.seed) });
      }
      mech.group.position.set(pos.x, 0, pos.z); mech.group.rotation.y = pos.yaw;
      mech.group.updateMatrixWorld(true);
      const g = !reduced && gest && t - gest.t < 1.8 ? { name: gest.name, p: (t - gest.t) / 1.8 } : (gest = null, reduced ? null : idleGesture(u, seed));
      const a = armsFor(mode === 'walking' ? 'idle' : task, t), walking = mode === 'walking';
      let look = a.look; if (lookReq && t < lookReq.until) { const lp = lookPoint(lookReq.to); if (lp) look = lp; } else lookReq = null;
      if (greetUntil > t) look = viewerPt;
      if (!look && !walking) { const gl = glance(t, seed); if (Math.abs(gl) > 0.02) look = tmp.set(pos.x, 1.4, pos.z).addScaledVector(dir(pos.yaw + gl * -0.7), 3); }
      if (walking) look = tmp.set(pos.x, 1.4, pos.z).addScaledVector(dir(pos.yaw), 3);
      mech.animate({ t, dt, seed, speed: walking ? speed : 0, phase, lean: walking ? 0.06 : a.lean, armL: walking ? { kind: 'rest' } : a.l, armR: walking ? { kind: 'rest' } : a.r, look, mood, blink: blink(t, seed), gesture: g });
      void gesturePose;
      // facility level: ease the camera out and show the wing and its staff
      lvlV += (lvlT - lvlV) * Math.min(1, dt * 2.5); if (Math.abs(lvlT - lvlV) < 0.002) lvlV = lvlT;
      const wingOn = lvlV > 0.01 || lvlT > 0; wing.visible = wingOn; storesG.visible = lvlV > 1.01 || lvlT > 1; office.visible = lvlV > 2.01 || lvlT > 2; lab.visible = lvlV > 3.01 || lvlT > 3; liftL.visible = office.visible; liftR.visible = lab.visible;
      fz = reduced ? (focusId ? 1 : 0) : fz + ((focusId ? 1 : 0) - fz) * Math.min(1, dt * 3.2); if (Math.abs((focusId ? 1 : 0) - fz) < 0.002) fz = focusId ? 1 : 0; if (!focusId && fz === 0) focusLast = null; if (fzHold !== null) fz = fzHold;
      yardW.g.visible = venue === 'hq' && lvlV < 1 && lvlT < 1; siteW.g.visible = venue === 'hq'; pitsW.g.visible = venue === 'circuit';
      const rightOpen = lvlT >= 2 || lvlV > 1.5; rw.visible = !rightOpen; side.visible = !rightOpen;
      for (const sf of staff) { const on = lvlV > sf.lvl - 0.99 || lvlT >= sf.lvl; sf.fig.group.visible = on; if (on) { sf.fig.group.updateMatrixWorld(true); sf.update(t, dt); } }
    },
    sun: (t: number) => sun(t),
    setMood(m: Mood) { mood = m; },
    gesture(name: Gesture) { gest = { name, t: lastT }; },
    look(to: string, now: number, secs = 2.4) {
      lookReq = { to, until: now + secs };
      if (reduced) return;
      if (to === 'car' && task !== 'inspect' && forced !== 'inspect') forced = 'inspect', until = Math.min(until, now + 0.4); // something changed on the car: go and look at it
      if (to === 'viewer') greetUntil = now + 2.6;
    },
    focus() {}, aside(on: boolean) { asideT = on ? 1 : 0; }, reduce(on: boolean) { reduced = on; }, hasCat: () => false,
    newVisit(s: number, now: number) {
      seed = (s % 9973) + 1; t0 = now; doorOpen = 0.15 + hash(seed) * 0.55; mugOn = hash(seed + 5) < 0.7; items.forEach((g, i) => (g.visible = i === Math.floor(hash(seed + 9) * 4))); room.traverse((o) => { if (o.userData.mug) o.visible = mugOn; });
      taskN = 0; forced = null; greetUntil = 0; setAt(pick()); until = now + 6 + hash(seed + 3) * 8;
    },
    /** screen position (percent of the scene) of a world point, for hotspots and the speech bubble */
    project(camera: THREE.Camera, p: THREE.Vector3) { const q = p.clone().project(camera as THREE.PerspectiveCamera); return { x: (q.x * 0.5 + 0.5) * 100, y: (-q.y * 0.5 + 0.5) * 100 }; },
    headWorld() { return mech.head().getWorldPosition(new THREE.Vector3()).add(v3(0, 0.3, 0)); },
    anchors() { const c = C(); return { standings: v3(MON.x, MON.y - monH / 2 - 0.3, MON.z), fin: v3(-10, UP + 2.2, -1.2), store: v3(12.0, 2.0, 0.7), track: v3(-3.3, 2.0, -HD + 0.1), configure: v3(c.x, 1.9, c.z), report: v3(HW - 0.3, 2.4, -2.4) }; },
    /** is a world ray over the mechanic? */
    pick(ray: THREE.Raycaster) { return ray.intersectObjects(clickable, false).length > 0; },
    /** Which of the buttons' own objects is under a world ray (nearest wins): the door for the race weekend, the monitor for standings, the car, the telemetry
     *  screen for the build report, the stores counter and the office desk. `mech`: how far along the ray the mechanic is, if she is in the way. */
    pickHot(ray: THREE.Raycaster, ids: string[]): string | null {
      let best: string | null = null, bd = ray.intersectObjects(clickable, false)[0]?.distance ?? Infinity;
      const take = (id: string, d: number) => { if (d < bd) { bd = d; best = id; } };
      const boxAt = (id: string, b: THREE.Box3) => { const h = ray.ray.intersectBox(b, hitP); if (h) take(id, h.distanceTo(ray.ray.origin)); };
      for (const id of ids) {
        if (id === 'track') boxAt(id, B3(DX0, 0, -HD - 0.2, DX1, DH, -HD + 0.35));
        else if (id === 'standings') { const h = ray.intersectObjects([monFace, monBody], false)[0]; if (h) take(id, h.distance); }
        else if (id === 'report') { const h = ray.intersectObject(scrM, false)[0]; if (h) take(id, h.distance); }
        else if (id === 'store') boxAt(id, B3(10.8, 0, 0.25, 13.2, 1.6, 1.15));
        else if (id === 'fin') boxAt(id, B3(-11.9, UP, -2.4, -9.5, UP + 2.1, -0.4));
        else if (id === 'configure' && carObj) { // the car's own box, turned with the car
          carObj.updateMatrixWorld(); const local = ray.ray.clone().applyMatrix4(carObj.matrixWorld.clone().invert()), h = local.intersectBox(B3(-1.8, 0, -2.8, 1.8, 1.9, 2.8), hitP);
          if (h) take(id, h.applyMatrix4(carObj.matrixWorld).distanceTo(ray.ray.origin));
        }
      }
      return best;
    },
    flyMonitor,
    /** what the monitor shows (app/standscreen.ts paints it) */
    screen: monCan, screenChanged() { monTex.needsUpdate = true; },
    setViewer(p: THREE.Vector3) { viewerPt.copy(p); },
    /** the fixed camera: near-isometric, from the front left; wider framing on narrow screens; `shift` pixels moves the picture left to make room for a panel */
    frame(camera: THREE.PerspectiveCamera, w: number, h: number, shift = 0) {
      const lerpL = (...v: number[]) => { const i = Math.min(v.length - 2, Math.floor(lvlV)); return v[i] + (v[i + 1] - v[i]) * (lvlV - i); };
      const asp = w / h, d = DIO.dist * Math.max(1, 1.62 / asp) * lerpL(2.25, 2.35, 2.45, 2.6, 2.85) * (venue === 'circuit' ? 1.23 : 1), tx = DIO.target.x - lerpL(0, 3.7, 2.4, 2.4, 2.4), tz = DIO.target.z + lerpL(6.6, 6.4, 6.4, 6.4, 6.6) + (venue === 'circuit' ? 4.2 : 0), ty = DIO.target.y + lerpL(0, 0.3, 1.2, 2.6, 4.0);
      let f = 1, ftx = tx, fty = ty, ftz = tz; void f;
      const fr = focusLast ? ROOMS.find((q) => q.id === focusLast) : undefined;
      if (fr) { const k = fz * fz * (3 - 2 * fz), o = d / 1; ftx = tx + (fr.cam.tx - tx) * k; fty = ty + (fr.cam.ty - ty) * k; ftz = tz + (fr.cam.tz - tz) * k; const dd = o + (DIO.dist * Math.max(1, 1.62 / asp) * fr.cam.f - o) * k; camera.fov = DIO.fov; camera.aspect = asp; camera.near = Math.max(1, dd * 0.3); camera.far = Math.max(160, dd * 3.5); mech.setDetail(dd < 40 ? 'high' : 'low'); camera.position.set(ftx + Math.sin(DIO.az) * Math.cos(DIO.elev) * dd, fty + Math.sin(DIO.elev) * dd, ftz + Math.cos(DIO.az) * Math.cos(DIO.elev) * dd); camera.lookAt(ftx, fty, ftz); if (shift) camera.setViewOffset(w, h, shift, 0, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); return; }
      camera.fov = DIO.fov; camera.aspect = asp; camera.near = Math.max(1, d * 0.3); camera.far = Math.max(160, d * 3.5);
      mech.setDetail(d < 40 ? 'high' : 'low'); camera.position.set(tx + Math.sin(DIO.az) * Math.cos(DIO.elev) * d, ty + Math.sin(DIO.elev) * d, tz + Math.cos(DIO.az) * Math.cos(DIO.elev) * d); camera.lookAt(tx, ty, tz);
      if (shift) camera.setViewOffset(w, h, shift, 0, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    },
    asideF: () => asideV,
    /** the rooms that exist at the current facility level, with a world point for each name chip */
    rooms: () => ROOMS.filter(roomOn).map((r) => ({ id: r.id, name: r.name, anchor: r.chip })),
    /** which room (if any) is under a world ray; the nearest wins */
    pickRoom(ray: THREE.Raycaster): RoomId | null { let best: RoomId | null = null, bd = Infinity; for (const r of ROOMS) { if (!roomOn(r)) continue; const h = ray.ray.intersectBox(r.box, hitP); if (h) { const dd = h.distanceTo(ray.ray.origin); if (dd < bd) { bd = dd; best = r.id; } } } return best; },
    /** focus a room (or null to pull back to the whole facility) */
    focusRoom(id: RoomId | null) { if (id && !ROOMS.find((r) => r.id === id && roomOn(r))) id = null; focusId = id; if (id) focusLast = id; },
    focusedRoom: (): RoomId | null => focusId,
    /** test hook: freeze the focus blend at a value (0..1) */
    _fz(v: number | null) { fzHold = v; },
    /** facility level: 0 = the garage, 1 = plus the staff wing (left), 2 = plus the inventory (right), 3 = plus the office (upper left), 4 = plus the R&D lab (upper right) (the camera pulls back to fit) */
    setLevel(n: number) { lvlBase = Math.max(0, Math.min(4, Math.round(n))); lvlT = venue === 'circuit' ? 0 : lvlBase; if (lvlT) wing.visible = true; if (lvlT > 1) storesG.visible = true; if (lvlT > 2) office.visible = true; if (lvlT > 3) lab.visible = true; },
    level: () => lvlT,
    /** where the scene is set: the team facility, or the trackside garage and pit lane of a race weekend (the facility is not shown there) */
    setVenue(v: 'hq' | 'circuit') { if (v === venue) return; venue = v; lvlT = v === 'circuit' ? 0 : lvlBase; lvlV = lvlT; ROOMS[0].cam = v === 'circuit' ? { tx: 0.1, ty: 1.3, tz: 5.0, f: 1.8 } : { tx: DIO.target.x, ty: DIO.target.y, tz: DIO.target.z, f: 1 }; wing.visible = lvlT > 0; storesG.visible = lvlT > 1; office.visible = lvlT > 2; lab.visible = lvlT > 3; },
    venue: () => venue,
    /** half-width of the shadow volume the room needs */
    shadowHalf: () => 10 + 6 * Math.min(1, lvlV) + 4 * Math.max(0, Math.min(1, lvlV - 1)) + 3 * Math.max(0, lvlV - 2),
    bounds: { HW, HD },
  };
  void PALETTE; void GESTURES; void mugOn;
  api.newVisit(1, 0);
  void key; void M;
  return api;
}
export type Diorama = ReturnType<typeof createDiorama>;
