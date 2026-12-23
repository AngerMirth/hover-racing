/**
 * The shapes of the parts: one hull per chassis, one look per engine, emitter and control pair, and the extra bits each maker's chassis carries.
 * car.ts assembles them; everything is in the car's own frame (+z forward, +y up). Makers are told apart by shape first and by an accent colour second,
 * so the team's livery still owns the car.
 */
import * as THREE from 'three';
import { type Station, cyl, mesh, plate, tube } from './kit.ts';
import { CONTROL_MODELS, ENGINE_MODELS, MAKERS, type ChassisId, type ControlId, type EmitterId, type EngineId } from '../core/models.ts';
import { toon } from './toon.ts';

/** what a shape builder may use: the car's materials, a way to add to the part being built, and a painted material per maker */
export interface ShapeKit { M: Record<'hull' | 'base' | 'second' | 'accent' | 'metal' | 'chrome' | 'dark' | 'copper' | 'hose' | 'glow' | 'hot' | 'glass' | 'teu', THREE.Material>; add(...o: THREE.Object3D[]): THREE.Object3D; feeder: boolean }
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
const ring = (r: number, t: number, m: THREE.Material, x = 0, y = 0, z = 0, arc = Math.PI * 2, seg = 24) => mesh(new THREE.TorusGeometry(r, t, 6, seg, arc), m, x, y, z);
const flat = (o: THREE.Mesh) => ((o.rotation.x = Math.PI / 2), o);
export const makerPaint = (color: string) => toon({ color, spec: 0.5, size: 0.92 });

// ---- chassis -------------------------------------------------------------------------------------------------------------
export interface Hull { st: Station[]; cockpit: number; deck: number; halfW: number; nose: number; extras?: (k: ShapeKit) => void }
const both = (f: (s: number) => void) => { f(-1); f(1); };
export const HULLS: Record<ChassisId, Hull> = {
  needle: { cockpit: 0.35, deck: 0.4, halfW: 0.55, nose: 3.35, st: [[-2.3, 0.14, 0.22, 0, 2.6], [-1.7, 0.32, 0.3, -0.08, 2.8], [-0.7, 0.53, 0.38, -0.14, 3], [0.2, 0.55, 0.42, -0.14, 2.8], [1.2, 0.36, 0.27, -0.1, 2.6], [2.35, 0.17, 0.12, -0.05, 2.4], [3.35, 0.025, 0.04, 0.0, 2]] },
  maul: { cockpit: 0.55, deck: 0.45, halfW: 0.72, nose: 2.65, st: [[-2.2, 0.3, 0.26, -0.02, 3.5], [-1.4, 0.62, 0.42, -0.16, 4], [0, 0.72, 0.46, -0.19, 4], [1.2, 0.74, 0.34, -0.18, 4.5], [2.1, 0.66, 0.2, -0.14, 5], [2.5, 0.5, 0.09, -0.1, 4], [2.65, 0.3, 0.02, -0.07, 3]] },
  warden: { cockpit: 0.15, deck: 0.53, halfW: 0.58, nose: 2.8, st: [[-2.2, 0.18, 0.26, 0, 3], [-1.4, 0.44, 0.4, -0.12, 3.2], [-0.2, 0.58, 0.55, -0.16, 3], [0.8, 0.46, 0.38, -0.15, 3.2], [1.5, 0.27, 0.19, -0.1, 3], [2.25, 0.36, 0.14, -0.07, 4], [2.8, 0.2, 0.08, -0.03, 3]] },
  // a thin slab-sided tub with its frame on the outside
  kite: { cockpit: 0.25, deck: 0.38, halfW: 0.46, nose: 2.55, st: [[-2.1, 0.2, 0.2, -0.04, 6], [-1.2, 0.38, 0.32, -0.12, 6], [0.4, 0.42, 0.36, -0.14, 6], [1.5, 0.24, 0.2, -0.1, 6], [2.55, 0.1, 0.06, -0.04, 6]],
    extras: ({ M, add }) => both((s) => { add(tube([[s * 0.5, -0.06, -1.7], [s * 0.62, 0.16, -0.4], [s * 0.56, 0.12, 0.9], [s * 0.12, 0.06, 2.55]], 0.05, M.metal)); add(tube([[s * 0.34, 0.3, -0.9], [s * 0.3, 0.52, 0.1], [s * 0.22, 0.24, 1.6], [s * 0.1, 0.1, 2.4]], 0.04, M.metal)); for (const z of [-1.2, 0.1, 1.2]) add(tube([[s * 0.6, 0.14, z], [s * 0.28, 0.44, z + 0.3]], 0.032, M.copper)); }) },
  // short, round-shouldered, pinched at the waist, with a tail fin each side
  mako: { cockpit: 0.4, deck: 0.44, halfW: 0.64, nose: 2.45, st: [[-2.0, 0.22, 0.2, 0, 2.4], [-1.45, 0.64, 0.4, -0.14, 2.4], [-0.45, 0.4, 0.44, -0.15, 2.2], [0.55, 0.62, 0.42, -0.16, 2.2], [1.55, 0.5, 0.26, -0.13, 2], [2.45, 0.06, 0.06, -0.03, 2]],
    extras: ({ M, add }) => both((s) => { const f = add(plate([[-0.7, 0.3], [-1.9, 1.25], [-1.45, 1.28], [0.05, 0.42]], 0.05, 'side', M.accent)); f.position.x = s * 0.3; f.rotation.z = -s * 0.28; for (let i = 0; i < 3; i++) add(box(0.03, 0.14, 0.09, M.dark, s * (0.6 - i * 0.02), 0.14, 0.45 + i * 0.22)); }) },
  // open-spined: a forked nose and a bare power spine behind the driver
  ampere: { cockpit: 0.45, deck: 0.38, halfW: 0.6, nose: 3.0, st: [[-2.25, 0.34, 0.22, -0.02, 4], [-1.5, 0.6, 0.3, -0.12, 4], [-0.7, 0.3, 0.26, -0.13, 3], [0.3, 0.6, 0.4, -0.15, 3.5], [1.3, 0.55, 0.22, -0.13, 4], [1.85, 0.42, 0.08, -0.08, 4]],
    extras: ({ M, add }) => { both((s) => { add(mesh(prong(s * 0.36, 1.5, 3.0), M.base)); add(box(0.03, 0.03, 1.1, M.glow, s * 0.36, 0.1, 2.2)); }); add(tube([[0, 0.34, -0.4], [0, 0.62, -1.0], [0, 0.52, -1.7], [0, 0.22, -2.2]], 0.07, M.dark)); for (let i = 0; i < 4; i++) add(ring(0.12, 0.022, M.copper, 0, 0.58 - i * 0.05, -0.95 - i * 0.28)); } },
  // a squared-off block with a ram bar
  anvil: { cockpit: 0.3, deck: 0.56, halfW: 0.82, nose: 2.45, st: [[-2.25, 0.5, 0.34, -0.1, 6], [-1.5, 0.78, 0.52, -0.18, 7], [-0.2, 0.82, 0.56, -0.2, 7], [1.1, 0.84, 0.44, -0.2, 7], [2.05, 0.8, 0.3, -0.18, 7], [2.3, 0.6, 0.2, -0.14, 6]],
    extras: ({ M, add }) => { add(tube([[-0.98, -0.08, 1.85], [-0.8, -0.04, 2.52], [0, -0.02, 2.62], [0.8, -0.04, 2.52], [0.98, -0.08, 1.85]], 0.075, M.metal)); both((s) => { add(box(0.09, 0.12, 2.3, M.dark, s * 0.87, -0.02, 0.1)); for (const z of [-0.8, 0.2, 1.2]) add(mesh(new THREE.SphereGeometry(0.05, 10, 8), M.chrome, s * 0.93, -0.02, z)); add(box(0.07, 0.05, 0.6, M.accent, s * 0.55, 0.44, 1.35)); }); } },
  // wide and flat, the floor running out into two blades
  manta: { cockpit: 0.2, deck: 0.34, halfW: 0.95, nose: 2.75, st: [[-2.15, 0.5, 0.16, -0.06, 3], [-1.3, 0.95, 0.26, -0.14, 2.6], [-0.2, 0.9, 0.34, -0.16, 2.4], [0.9, 0.82, 0.24, -0.15, 2.4], [1.9, 0.5, 0.13, -0.1, 2.4], [2.75, 0.16, 0.04, -0.04, 2]],
    extras: ({ M, add }) => both((s) => { add(plate([[s * 0.8, -1.9], [s * 1.28, -1.55], [s * 1.12, 0.2], [s * 0.72, 1.35], [s * 0.6, 0.2]], 0.06, 'flat', M.second)).position.y = -0.1; add(tube([[s * 0.8, -0.06, -1.9], [s * 1.27, -0.07, -1.52], [s * 1.11, -0.07, 0.2], [s * 0.71, -0.06, 1.36]], 0.018, M.accent)); }) },
  // all nose
  lancet: { cockpit: -0.1, deck: 0.38, halfW: 0.46, nose: 4.0, st: [[-2.35, 0.1, 0.18, 0, 2.2], [-1.5, 0.42, 0.34, -0.12, 2.4], [-0.3, 0.46, 0.4, -0.14, 2.4], [1.0, 0.24, 0.24, -0.09, 2.2], [2.4, 0.11, 0.11, -0.04, 2], [4.0, 0.012, 0.015, 0.0, 2]],
    extras: ({ M, add }) => { add(plate([[-2.5, 0.2], [-2.75, 0.95], [-2.45, 0.98], [-1.3, 0.34]], 0.04, 'side', M.accent)); add(tube([[0, 0.02, 3.9], [0, 0.02, 4.45]], 0.012, M.chrome)); both((s) => add(plate([[s * 0.1, 2.15], [s * 0.42, 1.75], [s * 0.42, 1.65], [s * 0.1, 1.82]], 0.018, 'flat', M.second))); } },
  // slender and organic: two thin pods carried on stalks
  wisp: { cockpit: 0.25, deck: 0.36, halfW: 0.42, nose: 3.15, st: [[-2.0, 0.04, 0.12, 0.02, 2], [-1.2, 0.25, 0.28, -0.08, 2], [-0.2, 0.42, 0.38, -0.12, 2], [0.8, 0.28, 0.28, -0.1, 2], [1.7, 0.1, 0.13, -0.04, 2], [3.15, 0.02, 0.03, 0.02, 2]],
    extras: ({ M, add }) => both((s) => { const pod = add(mesh(new THREE.SphereGeometry(1, 20, 14), M.base, s * 0.74, -0.04, 0.15)); pod.scale.set(0.11, 0.1, 0.85); add(tube([[s * 0.34, 0.08, 0.5], [s * 0.72, 0, 0.45]], 0.018, M.chrome), tube([[s * 0.34, 0.08, -0.4], [s * 0.72, 0, -0.35]], 0.018, M.chrome)); add(box(0.015, 0.02, 0.9, M.glow, s * 0.86, -0.04, 0.15)); }) },
  // long, deep-waisted, with gilded strakes
  sovereign: { cockpit: 0.25, deck: 0.46, halfW: 0.64, nose: 3.2, st: [[-2.35, 0.2, 0.3, 0, 2.6], [-1.6, 0.6, 0.42, -0.14, 2.8], [-0.5, 0.44, 0.48, -0.15, 2.6], [0.5, 0.62, 0.46, -0.16, 2.6], [1.6, 0.34, 0.24, -0.12, 2.4], [2.6, 0.22, 0.12, -0.06, 2.2], [3.2, 0.03, 0.05, -0.01, 2]],
    extras: ({ add }) => { const gold = makerPaint(MAKERS.aurelle.accent); both((s) => { add(tube([[s * 0.04, 0.07, 3.12], [s * 0.36, 0.2, 1.5], [s * 0.64, 0.24, 0.45], [s * 0.45, 0.3, -0.5], [s * 0.6, 0.2, -1.6], [s * 0.2, 0.2, -2.35]], 0.022, gold)); add(plate([[-2.45, 0.25], [-2.7, 0.8], [-2.45, 0.82], [-1.75, 0.38]], 0.04, 'side', gold)).position.x = s * 0.22; }); } },
};
/** a tapered square prong from z0 to z1 at x */
function prong(x: number, z0: number, z1: number) {
  const g = new THREE.CylinderGeometry(0.03, 0.15, z1 - z0, 4, 1); g.rotateY(Math.PI / 4); g.rotateX(Math.PI / 2); g.translate(x, 0, (z0 + z1) / 2); return g;
}

// ---- engines -------------------------------------------------------------------------------------------------------------
export interface EngineLook {
  rad: number; half: number; /** casing profile as [radius x rad, position -1..1] */ casing: [number, number][]; blades: number; spike: [number, number]; rings: number[]; nozzle: number; sides?: number; /** 0 = deep roar, 1 = high whine */ voice: number; extra?: 'fins' | 'pipes' | 'patches' | 'armour' | 'duct' | 'coils' | 'trumpet' | 'twin' | 'halo' | 'whisker';
}
const FAT: [number, number][] = [[0.68, -1], [0.86, -0.78], [0.99, -0.35], [1.03, 0.3], [1.09, 0.7], [1.05, 1]];
const SLIM: [number, number][] = [[0.59, -1], [0.85, -0.75], [1.04, -0.18], [0.98, 0.4], [1.09, 0.82], [1.06, 1]];
const DRUM: [number, number][] = [[0.85, -1], [1, -0.85], [1, 0.7], [1.15, 0.78], [1.15, 1]];
const TRUMPET: [number, number][] = [[0.6, -1], [0.72, -0.55], [0.75, 0.2], [0.9, 0.65], [1.3, 1]];
const SPINDLE: [number, number][] = [[0.35, -1], [0.75, -0.55], [1.05, 0], [0.9, 0.55], [0.8, 1]];
export const ENGINE_LOOKS: Record<EngineId, EngineLook> = {
  cyclone: { rad: 0.37, half: 0.85, casing: FAT, blades: 13, spike: [0.12, 0.26], rings: [-0.65, -0.3, 0], nozzle: 0.26, voice: 0, extra: undefined },
  lance: { rad: 0.27, half: 1.1, casing: SLIM, blades: 9, spike: [0.1, 0.62], rings: [0.23, 0.6], nozzle: 0.18, voice: 1, extra: 'fins' },
  mule: { rad: 0.36, half: 0.78, casing: DRUM, blades: 7, spike: [0.1, 0.1], rings: [-0.6, 0.45], nozzle: 0.24, sides: 10, voice: 0.1, extra: 'patches' },
  salvage: { rad: 0.33, half: 0.92, casing: [[0.6, -1], [0.95, -0.7], [0.8, -0.2], [1.1, 0.1], [0.9, 0.55], [1.12, 1]], blades: 11, spike: [0.09, 0.3], rings: [-0.45, 0.35], nozzle: 0.2, voice: 0.3, extra: 'pipes' },
  bulldog: { rad: 0.42, half: 0.74, casing: DRUM, blades: 15, spike: [0.16, 0.14], rings: [-0.45, 0.1], nozzle: 0.34, sides: 8, voice: 0, extra: 'armour' },
  monsoon: { rad: 0.3, half: 0.95, casing: [[0.7, -1], [1, -0.5], [1, 0.6], [1.05, 1]], blades: 9, spike: [0.14, 0.3], rings: [-0.2, 0.3], nozzle: 0.2, voice: 0.55, extra: undefined },
  snap: { rad: 0.29, half: 0.72, casing: SPINDLE, blades: 6, spike: [0.11, 0.42], rings: [0], nozzle: 0.2, voice: 0.75, extra: 'whisker' },
  gale: { rad: 0.32, half: 0.98, casing: TRUMPET, blades: 17, spike: [0.08, 0.24], rings: [], nozzle: 0.17, voice: 0.45, extra: 'duct' },
  arc: { rad: 0.36, half: 0.95, casing: [[0.6, -1], [0.75, -0.6], [0.72, 0.5], [1.05, 0.75], [1.05, 1]], blades: 11, spike: [0.13, 0.36], rings: [], nozzle: 0.26, voice: 0.65, extra: 'coils' },
  stiletto: { rad: 0.23, half: 1.34, casing: [[0.45, -1], [0.82, -0.6], [1, 0.1], [1.05, 0.75], [0.95, 1]], blades: 7, spike: [0.1, 0.95], rings: [0.45], nozzle: 0.15, voice: 1, extra: 'twin' },
  seraph: { rad: 0.31, half: 0.98, casing: TRUMPET, blades: 21, spike: [0.07, 0.5], rings: [-0.55], nozzle: 0.18, voice: 0.85, extra: 'halo' },
  zephyr: { rad: 0.26, half: 1.22, casing: SLIM, blades: 11, spike: [0.09, 0.82], rings: [-0.35, 0.2, 0.55], nozzle: 0.17, voice: 0.95, extra: 'fins' },
  tempest: { rad: 0.38, half: 1.02, casing: SPINDLE, blades: 19, spike: [0.14, 0.7], rings: [-0.45, 0.45], nozzle: 0.27, voice: 0.5, extra: 'coils' },
};
/** builds one engine about the origin into `e`; returns what the caller needs to hang flames, coolers and hood panels off it */
export function engineShape(id: EngineId, e: THREE.Group, M: ShapeKit['M']) {
  const L = ENGINE_LOOKS[id], { rad, half } = L, maker = ENGINE_MODELS[id].maker, paint = makerPaint(MAKERS[maker].accent), seg = L.sides ?? 28;
  const lathe = (pts: [number, number][], m: THREE.Material, n = seg) => { const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), n); g.rotateX(Math.PI / 2); return mesh(g, m); };
  const casing = L.casing.map(([r, z]) => [r * rad, z * half] as [number, number]);
  const at = (z: number) => { let i = 1; while (i < casing.length - 1 && casing[i][1] < z) i++; const [r0, z0] = casing[i - 1], [r1, z1] = casing[i]; return r0 + (r1 - r0) * Math.max(0, Math.min(1, (z - z0) / (z1 - z0 || 1))); };
  e.add(lathe(casing, M.metal));
  // the painted collar identifies the maker
  e.add(lathe([0.08, 0.3, 0.52].map((u) => [at(u * half) + 0.009, u * half] as [number, number]), paint));
  const mouth = casing[casing.length - 1][0];
  e.add(ring(mouth * 0.95, mouth * 0.1, M.chrome, 0, 0, half, Math.PI * 2, seg));
  e.add(mesh(new THREE.CircleGeometry(mouth * 0.9, seg), M.dark, 0, 0, half - 0.2));
  for (let i = 0; i < L.blades; i++) { const a = (i / L.blades) * Math.PI * 2, b = box(mouth * 0.78, 0.045, 0.015, M.metal); b.position.set(Math.cos(a) * mouth * 0.46, Math.sin(a) * mouth * 0.46, half - 0.14); b.rotation.set(0.55, 0, a, 'ZXY'); e.add(b); }
  const sp = mesh(new THREE.ConeGeometry(L.spike[0], L.spike[1], 20), M.chrome, 0, 0, half - 0.16 + L.spike[1] / 2); sp.rotation.x = Math.PI / 2; e.add(sp);
  for (const u of L.rings) e.add(ring(at(u * half) + 0.006, 0.017, M.chrome, 0, 0, u * half, Math.PI * 2, seg));
  const nz = cyl(L.nozzle, L.nozzle * 0.8, 0.24, M.dark, 'z', true); nz.position.z = -half - 0.08; e.add(nz);
  e.add(ring(L.nozzle * 0.82, 0.022, M.copper, 0, 0, -half - 0.2, Math.PI * 2, 19));
  const disc = mesh(new THREE.CircleGeometry(L.nozzle * 0.7, 24), M.hot, 0, 0, -half - 0.08); disc.rotation.y = Math.PI; e.add(disc);
  const around = (n: number, f: (a: number, x: number, y: number) => void, phase = Math.PI / 2) => { for (let i = 0; i < n; i++) { const a = phase + (i / n) * Math.PI * 2; f(a, Math.cos(a), Math.sin(a)); } };
  if (L.extra === 'fins') around(3, (a, x, y) => { const f = box(0.19, 0.022, 0.55, M.second, x * rad * 1.22, y * rad * 1.22, -half * 0.6); f.rotation.z = a; e.add(f); });
  if (L.extra === 'patches') for (const [a, z, w] of [[1.2, -0.2, 0.3], [2.3, 0.35, 0.22], [0.5, -0.5, 0.18]] as const) { const p = box(w, 0.035, w * 1.2, M.copper, Math.cos(a) * rad, Math.sin(a) * rad, z); p.rotation.z = a - Math.PI / 2; e.add(p); }
  if (L.extra === 'pipes') around(3, (_, x, y) => e.add(tube([[x * rad * 0.7, y * rad * 0.7, half - 0.15], [x * rad * 1.4, y * rad * 1.4, 0.2], [x * rad * 1.15, y * rad * 1.15, -0.4], [x * rad * 0.5, y * rad * 0.5, -half]], 0.038, M.copper)), 1);
  if (L.extra === 'armour') { around(4, (a, x, y) => { const p = box(rad * 0.85, 0.07, half * 1.2, M.second, x * rad * 1.06, y * rad * 1.06, -0.05); p.rotation.z = a - Math.PI / 2; e.add(p); }, Math.PI / 4); around(8, (_, x, y) => e.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), M.chrome, x * rad * 1.15, y * rad * 1.15, half * 0.86))); }
  if (L.extra === 'duct') { const duct = lathe([[mouth * 1.14, half * 0.55], [mouth * 1.22, half * 0.9], [mouth * 1.16, half * 1.22]], M.accent.clone()); duct.userData.noOutline = true; (duct.material as THREE.Material).side = THREE.DoubleSide; e.add(duct, ring(mouth * 1.16, 0.022, M.chrome, 0, 0, half * 1.22, Math.PI * 2, 32)); around(4, (_, x, y) => e.add(tube([[x * rad, y * rad, half * 0.6], [x * mouth * 1.17, y * mouth * 1.17, half * 0.8]], 0.018, M.chrome)), Math.PI / 4); }
  if (L.extra === 'coils') { for (let i = 0; i < 6; i++) { const z = -half * 0.55 + i * half * 0.19; e.add(ring(at(z) + 0.04, 0.028, i % 2 ? M.copper : paint, 0, 0, z)); } e.add(tube([[0, at(0.3) + 0.08, half * 0.6], [0, rad * 1.45, 0], [0, at(-0.5) + 0.06, -half * 0.75]], 0.022, M.glow)); }
  if (L.extra === 'twin') around(2, (_, x) => { e.add(cyl(0.09, 0.07, half * 1.3, M.metal, 'z')); const c = e.children[e.children.length - 1]; c.position.set(x * rad * 1.35, -rad * 0.2, -half * 0.25); const n = mesh(new THREE.ConeGeometry(0.09, 0.3, 14), paint, x * rad * 1.35, -rad * 0.2, half * 0.55); n.rotation.x = Math.PI / 2; e.add(n); }, 0);
  if (L.extra === 'halo') { e.add(ring(mouth * 1.28, 0.026, M.chrome, 0, 0, half * 0.72, Math.PI * 2, 40), ring(mouth * 1.1, 0.012, paint, 0, 0, half * 1.14, Math.PI * 2, 40)); around(5, (_, x, y) => e.add(tube([[x * at(half * 0.3), y * at(half * 0.3), half * 0.3], [x * mouth * 1.28, y * mouth * 1.28, half * 0.72]], 0.012, M.chrome))); }
  if (L.extra === 'whisker') around(4, (a, x, y) => { const f = plate([[-0.05, 0], [-0.42, 0.2], [-0.5, 0.18], [-0.34, 0]], 0.02, 'side', paint); f.position.set(x * rad * 0.8, y * rad * 0.8, half * 0.25); f.rotation.z = a - Math.PI / 2; e.add(f); }, Math.PI / 4);
  return { rad: Math.max(at(half * 0.5), rad * 0.95), half };
}

// ---- emitters ------------------------------------------------------------------------------------------------------------
export interface EmitterLook { r: number; sides: number; posts: number; extra?: 'pistons' | 'patch' | 'fork' | 'skate' | 'fairing' | 'coil' | 'claws' | 'halo' | 'crown' | 'armour' }
export const EMITTER_LOOKS: Record<EmitterId, EmitterLook> = {
  emitter: { r: 1, sides: 24, posts: 6 },
  reclaimed: { r: 0.88, sides: 7, posts: 3, extra: 'patch' },
  tractor: { r: 1.18, sides: 12, posts: 0, extra: 'fork' },
  piston: { r: 1.02, sides: 8, posts: 0, extra: 'pistons' },
  skate: { r: 0.95, sides: 4, posts: 4, extra: 'skate' },
  slip: { r: 0.85, sides: 24, posts: 0, extra: 'fairing' },
  coil: { r: 0.98, sides: 24, posts: 0, extra: 'coil' },
  talon: { r: 0.9, sides: 6, posts: 0, extra: 'claws' },
  halo: { r: 0.82, sides: 28, posts: 3, extra: 'halo' },
  tidemark: { r: 1.06, sides: 16, posts: 8, extra: 'crown' },
  rampart: { r: 1.12, sides: 8, posts: 4, extra: 'armour' },
};
/** the standard unit is left exactly as before; the others change its outline and carry their own hardware */
export function emitterExtras(look: EmitterLook, { M, add }: ShapeKit, paint: THREE.Material) {
  const around = (n: number, f: (x: number, z: number, a: number) => void) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.4; f(Math.cos(a), Math.sin(a), a); } };
  const r = 0.27 * look.r;
  if (look.extra === 'pistons') around(4, (x, z) => { add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 10), M.chrome, x * r, 0.07, z * r), mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.09, 10), paint, x * r, -0.04, z * r)); });
  if (look.extra === 'patch') { add(box(0.2, 0.025, 0.09, M.copper, 0.04, 0.13, 0.02)); add(tube([[-0.16, 0.05, 0.1], [0, 0.2, 0.16], [0.17, 0.02, 0.08]], 0.016, M.hose)); }
  if (look.extra === 'fork') { for (let k = 0; k < 3; k++) add(flat(ring(0.15 - k * 0.02, 0.022, M.dark, 0, 0.12 + k * 0.05, 0))); add(mesh(new THREE.SphereGeometry(0.06, 10, 8), paint, 0, 0.28, 0)); }
  if (look.extra === 'skate') { for (const s of [-1, 1]) add(box(0.05, 0.06, r * 2.5, paint, s * r * 0.95, -0.07, 0), box(0.04, 0.04, r * 1.6, M.chrome, s * r * 0.95, 0.05, 0)); }
  if (look.extra === 'fairing') { const f = add(mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), paint, 0, 0.02, -0.05)); f.scale.set(r * 0.58, 0.12, r * 1.6); add(box(0.025, 0.12, 0.2, M.chrome, 0, 0.15, -r * 1.1)); }
  if (look.extra === 'coil') for (let k = 0; k < 4; k++) add(flat(ring(0.17 - k * 0.025, 0.022, k % 2 ? paint : M.copper, 0, 0.08 + k * 0.055, 0)));
  if (look.extra === 'claws') around(3, (x, z) => add(tube([[x * 0.08, 0.14, z * 0.08], [x * r * 1.35, 0.1, z * r * 1.35], [x * r * 1.25, -0.14, z * r * 1.25]], 0.028, paint)));
  if (look.extra === 'halo') { add(flat(ring(r * 1.38, 0.018, paint, 0, 0.05, 0, Math.PI * 2, 40))); around(3, (x, z) => add(tube([[x * r * 0.7, 0.05, z * r * 0.7], [x * r * 1.38, 0.05, z * r * 1.38]], 0.01, M.chrome))); }
  if (look.extra === 'armour') { around(4, (x, z, a) => { const plateBox = add(box(r * 1.1, 0.13, 0.05, paint, x * r * 1.16, 0.02, z * r * 1.16)); plateBox.rotation.y = Math.PI / 2 - a; add(mesh(new THREE.SphereGeometry(0.028, 8, 6), M.chrome, x * r * 1.26, 0.05, z * r * 1.26)); }); add(flat(ring(r * 0.62, 0.03, M.dark, 0, 0.14, 0))); }
  if (look.extra === 'crown') around(8, (x, z) => add(mesh(new THREE.ConeGeometry(0.035, 0.13, 8), paint, x * r * 0.82, 0.14, z * r * 0.82)));
}

// ---- control surfaces ----------------------------------------------------------------------------------------------------
/** one of the pair, built about its own pivot (`s` is the side, +1 or -1) */
export function controlShape(id: ControlId, s: number, root: THREE.Group, mb: THREE.Material, ma: THREE.Material, m2: THREE.Material, M: ShapeKit['M']) {
  const add = (o: THREE.Object3D) => (root.add(o), o);
  const wire = (a: [number, number, number], b: [number, number, number], r = 0.014, m: THREE.Material = M.chrome) => add(tube([a, b], r, m));
  const side = (pts: [number, number][], t: number, m: THREE.Material, x = 0) => { const p = add(plate(pts, t, 'side', m)); p.position.x = x; return p; };
  const top = (pts: [number, number][], t: number, m: THREE.Material, y = 0) => { const p = add(plate(pts.map(([x, z]) => [s * x, z] as [number, number]), t, 'flat', m)); p.position.y = y; return p; };
  const paint = () => makerPaint(MAKERS[CONTROL_MODELS[id].maker].accent);
  if (id === 'blade') {
    side([[0.55, -0.22], [-0.18, 0.92], [-0.62, 0.95], [-0.5, 0.2], [-0.6, -0.3], [0.1, -0.34]], 0.07, mb);
    side([[-0.2, 0.9], [-0.64, 0.93], [-0.6, 0.75], [-0.12, 0.74]], 0.085, ma);
    top([[0, 0.28], [0.38, -0.12], [0.38, -0.34], [0, -0.28]], 0.045, m2);
  } else if (id === 'delta') {
    top([[0, 0.75], [0.7, -0.22], [0.72, -0.5], [0, -0.42]], 0.07, mb);
    top([[0, 0.5], [0.45, -0.12], [0.36, -0.2], [0, 0.2]], 0.085, ma);
    side([[-0.02, -0.12], [-0.38, 0.52], [-0.62, 0.52], [-0.52, -0.14]], 0.055, m2, s * 0.71);
    side([[-0.1, 0], [-0.3, -0.38], [-0.48, -0.36], [-0.46, 0]], 0.05, m2);
  } else if (id === 'plank') {
    for (const [y, m] of [[0.42, mb], [-0.16, ma]] as const) { const w = add(box(0.62, 0.05, 0.5, m, s * 0.18, y, -0.1)); w.rotation.z = s * 0.05; }
    for (const dx of [0, 0.48]) add(plate([[0.14, -0.24], [0.1, 0.5], [-0.34, 0.5], [-0.38, -0.24]], 0.045, 'side', m2).translateX(s * dx));
    wire([0, 0.42, 0.1], [s * 0.48, -0.16, -0.3], 0.016); wire([s * 0.48, 0.42, 0.1], [0, -0.16, -0.3], 0.016);
  } else if (id === 'sail') { // a mast, two battens and stretched cloth
    wire([0, -0.2, 0.05], [0, 1.0, -0.12], 0.03, M.metal);
    side([[0.04, 0.96], [0.58, -0.02], [0.02, 0.02]], 0.022, mb, s * 0.02); side([[-0.04, 0.82], [-0.5, 0.1], [-0.04, 0.1]], 0.022, ma, s * 0.02);
    wire([0, 0.02, 0.62], [0, 0.02, -0.55], 0.022, M.metal); wire([0, 1.0, -0.12], [0, 0.02, 0.62], 0.008); wire([0, 1.0, -0.12], [s * 0.3, -0.15, -0.5], 0.008);
  } else if (id === 'box') { // a caged box-kite
    for (const x of [-0.02, 0.5]) for (const y of [-0.22, 0.52]) wire([s * x, y, 0.36], [s * x, y, -0.5], 0.038, M.metal);
    for (const z of [0.36, -0.5]) { wire([0, -0.22, z], [0, 0.52, z], 0.032, M.metal); wire([s * 0.5, -0.22, z], [s * 0.5, 0.52, z], 0.032, M.metal); wire([0, 0.52, z], [s * 0.5, 0.52, z], 0.032, M.metal); wire([0, -0.22, z], [s * 0.5, -0.22, z], 0.032, M.metal); }
    top([[0.02, 0.3], [0.48, 0.3], [0.48, -0.44], [0.02, -0.44]], 0.04, mb, 0.52); top([[0.02, 0.3], [0.48, 0.3], [0.48, -0.44], [0.02, -0.44]], 0.04, ma, -0.22);
    side([[0.28, -0.2], [0.28, 0.5], [-0.42, 0.5], [-0.42, -0.2]], 0.035, m2, s * 0.5);
  } else if (id === 'fork') { // two forward-swept tines
    for (const [y0, y1, m] of [[0.12, 0.72, mb], [0.0, -0.34, ma]] as const) side([[-0.4, y0 - 0.05], [0.05, y0 - 0.06], [0.95, y1], [0.6, y1 + 0.04], [-0.4, y0 + 0.14]], 0.055, m, s * 0.1);
    top([[0, 0.05], [0.55, 0.5], [0.55, 0.3], [0, -0.3]], 0.04, m2, 0.06); wire([s * 0.1, 0.55, 0.62], [s * 0.1, -0.22, 0.6], 0.018);
  } else if (id === 'ring') { // a hoop with a cross of vanes
    const hoop = add(mesh(new THREE.TorusGeometry(0.46, 0.055, 8, 32), mb, s * 0.12, 0.3, -0.18)); hoop.rotation.y = 0;
    add(box(0.9, 0.035, 0.34, ma, s * 0.12, 0.3, -0.18)); add(box(0.035, 0.9, 0.34, m2, s * 0.12, 0.3, -0.18));
    add(mesh(new THREE.TorusGeometry(0.2, 0.018, 6, 24), paint(), s * 0.12, 0.3, 0.02)); add(mesh(new THREE.SphereGeometry(0.07, 12, 10), M.glow, s * 0.12, 0.3, -0.02));
  } else if (id === 'scythe') { // one low, long hooked blade
    side([[0.7, -0.08], [0.2, 0.3], [-0.45, 0.46], [-1.05, 0.34], [-0.5, 0.32], [-0.05, 0.1], [0.1, -0.16]], 0.04, mb, s * 0.06);
    side([[-0.4, 0.44], [-1.05, 0.34], [-0.55, 0.36]], 0.06, ma, s * 0.06); top([[0, 0.3], [0.55, -0.55], [0.4, -0.6], [0, -0.2]], 0.028, m2);
  } else if (id === 'petal') { // two leaf shapes, up and out
    const leaf: [number, number][] = [[0.34, 0], [0.12, 0.22], [-0.22, 0.28], [-0.62, 0.16], [-0.86, 0], [-0.55, -0.1], [-0.1, -0.12], [0.18, -0.08]];
    const up = side(leaf, 0.035, mb, s * 0.16); up.position.y = 0.42; up.rotation.z = -s * 0.42; const low = side(leaf, 0.035, ma, s * 0.3); low.position.y = 0.0; low.rotation.z = -s * 1.35;
    add(tube([[0, 0, 0.2], [s * 0.1, 0.24, 0.05], [s * 0.2, 0.52, -0.35]], 0.022, paint())); wire([0, 0, 0.1], [s * 0.4, 0, -0.4], 0.018);
  } else { // claw: three hooks
    for (const [a, m] of [[0.1, mb], [1.15, ma], [2.2, m2]] as const) { const c = side([[0.5, 0.06], [0.1, 0.22], [-0.4, 0.62], [-0.72, 0.58], [-0.35, 0.34], [-0.1, -0.02]], 0.04, m); c.rotation.z = -s * a; c.position.set(s * 0.06, 0.08, -0.05); }
    add(mesh(new THREE.SphereGeometry(0.11, 14, 10), paint(), s * 0.02, 0.08, -0.05));
  }
}
