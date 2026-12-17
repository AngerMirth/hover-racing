import * as THREE from 'three';
import type { CarBuild, ChassisId, ControlId, EngineId, RideHeight } from '../core/types.ts';
import { ENGINES, LIVERIES, PANELS, RIDE, emitterLayout } from '../core/build.ts';
import { type Station, canvas, cyl, loft, mesh, plate, rng, tube } from './kit.ts';
import { hullTexture, panelTexture } from './livery.ts';
import { bake, lowDetail, toon } from './toon.ts';

const HULLS: Record<ChassisId, { st: Station[]; cockpit: number; deck: number; halfW: number; nose: number }> = {
  needle: { cockpit: 0.35, deck: 0.4, halfW: 0.55, nose: 3.35, st: [[-2.3, 0.14, 0.22, 0, 2.6], [-1.7, 0.32, 0.3, -0.08, 2.8], [-0.7, 0.53, 0.38, -0.14, 3], [0.2, 0.55, 0.42, -0.14, 2.8], [1.2, 0.36, 0.27, -0.1, 2.6], [2.35, 0.17, 0.12, -0.05, 2.4], [3.35, 0.025, 0.04, 0.0, 2]] },
  maul: { cockpit: 0.55, deck: 0.45, halfW: 0.72, nose: 2.65, st: [[-2.2, 0.3, 0.26, -0.02, 3.5], [-1.4, 0.62, 0.42, -0.16, 4], [0, 0.72, 0.46, -0.19, 4], [1.2, 0.74, 0.34, -0.18, 4.5], [2.1, 0.66, 0.2, -0.14, 5], [2.5, 0.5, 0.09, -0.1, 4], [2.65, 0.3, 0.02, -0.07, 3]] },
  warden: { cockpit: 0.15, deck: 0.53, halfW: 0.58, nose: 2.8, st: [[-2.2, 0.18, 0.26, 0, 3], [-1.4, 0.44, 0.4, -0.12, 3.2], [-0.2, 0.58, 0.55, -0.16, 3], [0.8, 0.46, 0.38, -0.15, 3.2], [1.5, 0.27, 0.19, -0.1, 3], [2.25, 0.36, 0.14, -0.07, 4], [2.8, 0.2, 0.08, -0.03, 3]] },
};

let glowTex: THREE.Texture | null = null;
const radial = () => (glowTex ??= canvas(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }));

/** altitude/pitch come from the race simulation; without them the car idles on display. */
export interface Drive { ride: RideHeight; steer: number; throttle: number; parked?: boolean; altitude?: number; pitch?: number; /** strength of the glow effects, 0..1 (they fade out with distance, long after the body has been swapped for its stand-in) */ fx?: number }
export interface CarModel { group: THREE.Group; /** low-detail stand-in for distant cars (a few thousand triangles) */ proxy: { group: THREE.Group; setOutline(on: boolean): void; dispose(): void }; update(t: number, dt: number, d: Drive): void; /** inked outline on/off (it is switched off for distant cars and on slow machines) */ setOutline(on: boolean): void; /** show or hide everything except the flames and ground glow, which stay visible further out than the body */ setBody(on: boolean): void; dispose(): void }

/** How hurt each part is, 0..1 (race/damage.ts keeps these): the model shows it in steps, and a part at 0 is gone. */
export interface DamageView { em: number[]; aero: Record<string, number>; ctl: number }
/** 0 pristine, 1 scuffed, 2 scorched and bent a little, 3 bent and cracked, 4 hanging on, 5 gone */
export const stageOf = (h: number) => (h >= 0.97 ? 0 : h > 0.75 ? 1 : h > 0.5 ? 2 : h > 0.25 ? 3 : h > 0 ? 4 : 5);

/** how bent a control surface is: they bend but are never lost, so the steps stop at 4 */
export const ctlStage = (c: number) => (c >= 0.97 ? 0 : c > 0.85 ? 1 : c > 0.7 ? 2 : c > 0.55 ? 3 : 4);
/** a short string that changes exactly when the model would look different */
export const damageSig = (d: DamageView) => d.em.map(stageOf).join('') + '/' + Object.keys(d.aero).sort().map((k) => stageOf(d.aero[k])).join('') + '/' + ctlStage(d.ctl);

/** A flat top-down drawing of a built car for the HUD paper model: outlines in metres (x across, z forward) of the body, the canopy and each tagged part (aero piece, emitter `emN`, control surfaces `ctl`). */
export interface CarDiagram { hull: [number, number][][]; canopy: [number, number][][]; parts: Record<string, [number, number][][]>; tint: string }
let diagramHook: ((d: CarDiagram) => void) | null = null;
/** the diagram of a car, taken from the very model the race draws (so it is that car, whatever its chassis, mounts and aero) */
export function carDiagram(b: CarBuild): CarDiagram {
  let out: CarDiagram | null = null; diagramHook = (d) => { out = d; };
  try { buildCar(b).dispose(); } finally { diagramHook = null; }
  return out!;
}
function outlineDiagram(group: THREE.Group, glass: THREE.Material, skip: Set<THREE.Object3D>, tint: string): CarDiagram {
  const CELL = 0.05, X0 = -3, Z0 = -3.6, NX = 120, NZ = 148; group.updateMatrixWorld(true);
  const masks = new Map<string, Uint8Array>(), v = new THREE.Vector3();
  const tagOf = (o: THREE.Object3D) => { for (let n: THREE.Object3D | null = o; n && n !== group; n = n.parent) if (n.userData.doll) return n.userData.doll as string; return null; };
  group.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh || skip.has(o)) return;
    const key = tagOf(o) ?? (m.material === glass ? 'canopy' : 'hull'); let mask = masks.get(key); if (!mask) masks.set(key, (mask = new Uint8Array(NX * NZ)));
    const pos = m.geometry.getAttribute('position'), idx = m.geometry.index, n = idx ? idx.count : pos.count, P: [number, number][] = [];
    const at = (i: number) => { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); return [(v.x - X0) / CELL, (v.z - Z0) / CELL] as [number, number]; };
    for (let i = 0; i + 2 < n; i += 3) {
      P.length = 0; for (let k = 0; k < 3; k++) P.push(at(idx ? idx.getX(i + k) : i + k));
      for (const [px, pz] of P) { const cx = Math.floor(px), cz = Math.floor(pz); if (cx >= 0 && cx < NX && cz >= 0 && cz < NZ) mask[cz * NX + cx] = 1; }
      const [[ax, az], [bx, bz], [cx2, cz2]] = P, den = (bz - cz2) * (ax - cx2) + (cx2 - bx) * (az - cz2); if (Math.abs(den) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx2))), x1 = Math.min(NX - 1, Math.floor(Math.max(ax, bx, cx2))), z0 = Math.max(0, Math.floor(Math.min(az, bz, cz2))), z1 = Math.min(NZ - 1, Math.floor(Math.max(az, bz, cz2)));
      for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) {
        const px = xx + 0.5, pz = zz + 0.5, l1 = ((bz - cz2) * (px - cx2) + (cx2 - bx) * (pz - cz2)) / den, l2 = ((cz2 - az) * (px - cx2) + (ax - cx2) * (pz - cz2)) / den;
        if (l1 >= -0.02 && l2 >= -0.02 && 1 - l1 - l2 >= -0.02) mask[zz * NX + xx] = 1;
      }
    }
  });
  const polys = (mask: Uint8Array, minCells: number) => {
    const seen = new Uint8Array(mask.length), out: [number, number][][] = [];
    for (let s0 = 0; s0 < mask.length; s0++) {
      if (!mask[s0] || seen[s0]) continue;
      const stack = [s0], cells: number[] = []; seen[s0] = 1;
      while (stack.length) { const c = stack.pop()!, cx = c % NX, cz = (c / NX) | 0; cells.push(c); for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= NX || z >= NZ) continue; const q = z * NX + x; if (mask[q] && !seen[q]) { seen[q] = 1; stack.push(q); } } }
      if (cells.length < minCells) continue;
      // outline of a component: for each band of rows its left and right extremes, then simplified
      const BAND = 1, rows = new Map<number, [number, number]>();
      for (const c of cells) { const cx = c % NX, b = Math.floor(((c / NX) | 0) / BAND), e = rows.get(b); if (!e) rows.set(b, [cx, cx]); else { if (cx < e[0]) e[0] = cx; if (cx > e[1]) e[1] = cx; } }
      const keys = [...rows.keys()].sort((a, b) => a - b), L: [number, number][] = [], R: [number, number][] = [];
      keys.forEach((k, n) => { // one point per row at its middle (diagonal edges stay smooth), with the square ends of the shape added back at the first and last row
        const [lo, hi] = rows.get(k)!, zA = Z0 + k * BAND * CELL, zM = zA + BAND * CELL / 2, zB = zA + BAND * CELL, l = X0 + lo * CELL, r2 = X0 + (hi + 1) * CELL;
        if (n === 0) { L.push([l, zA]); R.push([r2, zA]); } L.push([l, zM]); R.push([r2, zM]); if (n === keys.length - 1) { L.push([l, zB]); R.push([r2, zB]); }
      });
      const rdp = (pts: [number, number][], tol: number): [number, number][] => {
        if (pts.length < 3) return pts; const [ax, az] = pts[0], [bx, bz] = pts[pts.length - 1], len = Math.hypot(bx - ax, bz - az) || 1; let md = 0, mi = 0;
        for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((bx - ax) * (az - pts[i][1]) - (ax - pts[i][0]) * (bz - az)) / len; if (d > md) { md = d; mi = i; } }
        return md > tol ? [...rdp(pts.slice(0, mi + 1), tol).slice(0, -1), ...rdp(pts.slice(mi), tol)] : [pts[0], pts[pts.length - 1]];
      };
      const poly = [...rdp(L, 0.03), ...rdp(R.reverse(), 0.03)].map(([x, z]) => [Math.round(x * 1000) / 1000, Math.round(z * 1000) / 1000] as [number, number]);
      out.push(poly);
    }
    return out;
  };
  const shrink = (m: Uint8Array) => { const o = new Uint8Array(m.length); for (let z = 1; z < NZ - 1; z++) for (let x = 1; x < NX - 1; x++) { let all = 1; for (let dz = -1; dz <= 1 && all; dz++) for (let dx = -1; dx <= 1; dx++) if (!m[(z + dz) * NX + x + dx]) { all = 0; break; } o[z * NX + x] = all; } return o; };
  const grow = (m: Uint8Array, n: number) => { let cur = m; for (let i = 0; i < n; i++) { const o = new Uint8Array(m.length); for (let z = 1; z < NZ - 1; z++) for (let x = 1; x < NX - 1; x++) { if (cur[z * NX + x]) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) o[(z + dz) * NX + x + dx] = 1; } cur = o; } return cur; };
  const parts: Record<string, [number, number][][]> = {}; let hull: [number, number][][] = [], canopy: [number, number][][] = [];
  // the body is 'opened' (shrunk then grown back) so hoses, struts and other hairlines do not spike its outline
  for (const [k, mask] of masks) { if (k === 'hull') hull = polys(grow(shrink(shrink(mask)), 2), 90); else if (k === 'canopy') canopy = polys(mask, 12); else parts[k] = polys(mask, 5); }
  return { hull, canopy, parts, tint };
}

export function buildCar(b: CarBuild, damage: boolean | DamageView = false): CarModel {
  const damaged = damage === true, dv = typeof damage === 'object' ? damage : null;
  const L = LIVERIES[b.livery], feeder = b.finish === 'feeder', r = rng(b.number * 13 + 1), H = HULLS[b.chassis], P = PANELS[b.mount];
  const group = new THREE.Group(), body = new THREE.Group(), ground = new THREE.Group();
  group.add(body, ground);
  const paint = (color: string, map?: THREE.Texture) => toon({ color: map ? '#ffffff' : color, map: map ?? null, side: THREE.DoubleSide, spec: feeder ? 0.12 : 0.4, size: 0.95 });
  const M = {
    hull: paint(L.base, hullTexture(b)),
    base: paint(feeder ? '#8d8878' : L.base), second: paint(feeder ? '#59645f' : L.second), accent: paint(feeder ? '#a2482f' : L.accent),
    metal: toon({ color: feeder ? '#8c8372' : '#a9b6c8', spec: 0.9, size: 0.9, side: THREE.DoubleSide }),
    chrome: toon({ color: '#eef3fa', spec: 1, size: 0.88, rim: 0.3 }),
    dark: toon({ color: '#252936', spec: 0.25, size: 0.95, side: THREE.DoubleSide }),
    copper: toon({ color: '#d98046', spec: 0.7, size: 0.92 }),
    hose: toon({ color: '#2d2f38', spec: 0.15 }),
    teu: toon({ color: feeder ? '#cfc9b4' : '#e9eef3', spec: 0.3 }),
    teuMark: toon({ color: '#12c2b4', emissive: '#0c8f85', spec: 0.2 }),
    dead: toon({ color: '#15161b', spec: 0.1 }),
    scorch: toon({ color: '#3a2c2a', spec: 0.1, size: 0.95, side: THREE.DoubleSide }), scuff: toon({ color: '#7a6358', spec: 0.15, size: 0.95, side: THREE.DoubleSide }),
    glass: toon({ color: '#16385a', transparent: true, opacity: 0.66, spec: 1, size: 0.9, rim: 0.5 }),
    glow: new THREE.MeshBasicMaterial({ color: '#7ff4ff', toneMapped: false }),
    hot: new THREE.MeshBasicMaterial({ color: '#ffb066', toneMapped: false }),
    halo: new THREE.MeshBasicMaterial({ map: radial(), color: '#35d7ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }),
    flame: new THREE.MeshBasicMaterial({ color: '#58a8ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }),
  };
  let sink: THREE.Object3D = body;
  const add = (...o: THREE.Object3D[]) => (sink.add(...o), o[0]);
  let lastKey = ''; // the aero piece being described (hA is always read just before piece(), so piece() can tag its holder for the paper-model diagram)
  const hA = (k: string) => ((lastKey = k), dv?.aero[k] ?? 1), sc = (m: THREE.Material, S: number) => (S >= 2 ? M.scorch : m), acc = (S: number) => (S >= 3 ? M.scorch : S >= 1 ? M.scuff : M.accent);
  /** a part that can be hurt: built around its pivot so damage can bend it, scorch it, shorten it or take it off. `tilt` is the bend at the worst stage, `shrink` how much shorter it gets. */
  function piece(h: number, pivot: [number, number, number], make: (S: number) => void, tilt: [number, number, number] = [0, 0, 0], shrink = 0) {
    const S = dv ? stageOf(h) : 0; if (S === 5) return;
    const holder = new THREE.Group(), inner = new THREE.Group(); holder.userData.doll = lastKey; holder.position.set(...pivot); inner.position.set(-pivot[0], -pivot[1], -pivot[2]); holder.add(inner);
    const prev = sink; sink = inner; make(S); sink = prev;
    const k = S / 4; holder.rotation.set(tilt[0] * k, tilt[1] * k, tilt[2] * k); holder.scale.x = 1 - shrink * Math.max(0, S - 1) / 3; body.add(holder);
  }
  const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const flames: THREE.Mesh[] = [], controls: THREE.Group[] = [], halos: THREE.Mesh[] = [];

  /** Panel with artwork mapped flat so lettering reads correctly from its own side. */
  const sidePanel = (pts: [number, number][], x: number, variant: number) => {
    const o = plate(pts, 0.07, 'side', paint(L.base, panelTexture(b, variant)));
    const zs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), z0 = Math.min(...zs), z1 = Math.max(...zs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const p = o.geometry.getAttribute('position'), uv = o.geometry.getAttribute('uv'), nm = o.geometry.getAttribute('normal');
    for (let i = 0; i < p.count; i++) uv.setXY(i, nm.getX(i) > 0 ? (z1 - p.getZ(i)) / (z1 - z0) : (p.getZ(i) - z0) / (z1 - z0), (p.getY(i) - y0) / (y1 - y0));
    o.position.x = x; return o;
  };

  // ---- chassis and cockpit
  add(mesh(loft(H.st), M.hull));
  const cz = H.cockpit, dk = H.deck;
  add(mesh(loft([[cz - 0.75, 0.12, dk, dk - 0.2, 2], [cz - 0.35, 0.31, dk + 0.34, dk - 0.2, 2], [cz + 0.15, 0.29, dk + 0.28, dk - 0.2, 2.2], [cz + 0.85, 0.04, dk - 0.05, dk - 0.2, 2]]), M.glass));
  add(mesh(new THREE.SphereGeometry(0.155, 24, 18), M.accent, 0, dk + 0.1, cz - 0.18));
  add(mesh(new THREE.SphereGeometry(0.158, 24, 10, 0.35, 2.45, 1.15, 0.55), M.dark, 0, dk + 0.1, cz - 0.18));
  add(tube([[-0.32, dk - 0.08, cz - 0.4], [-0.23, dk + 0.28, cz - 0.42], [0, dk + 0.39, cz - 0.43], [0.23, dk + 0.28, cz - 0.42], [0.32, dk - 0.08, cz - 0.4]], 0.032, feeder ? M.metal : M.dark));
  add(tube([[0, dk + 0.39, cz - 0.4], [0, dk + 0.3, cz + 0.15], [0, dk - 0.02, cz + 0.8]], 0.016, M.dark));
  add(tube([[0.1, dk - 0.1, cz + 1.0], [0.12, dk + 0.12, cz + 0.9], [0.12, dk + 0.34, cz + 0.72]], 0.008, M.dark));
  for (const s of [-1, 1]) add(box(0.025, 0.035, 0.45, M.glow, s * (b.chassis === 'maul' ? 0.45 : 0.17), 0.075, H.nose - 0.75));

  // ---- propulsion: two independently chosen engines
  const wide = b.engines.includes('cyclone') ? 0.38 : 0.3;
  const spots: [number, number, number][] = b.mount === 'stacked' ? [[0, 0.27, -1.8], [0, 1.0, -1.7]]
    : b.mount === 'central' ? [[wide + 0.05, 0.36, -1.75], [-wide - 0.05, 0.36, -1.75]]
    : [[1.32, 0.14, -0.9], [-1.32, 0.14, -0.9]];

  const engine = (id: EngineId, [x, y, z]: [number, number, number], index: number) => {
    const e = new THREE.Group(); e.position.set(x, y, z); body.add(e);
    const fat = id === 'cyclone', rad = fat ? 0.37 : 0.27, half = fat ? 0.85 : 1.1;
    const lathe = (pts: number[][], m: THREE.Material) => { const g = new THREE.LatheGeometry(pts.map(([a, c]) => new THREE.Vector2(a, c)), 28); g.rotateX(Math.PI / 2); return mesh(g, m); };
    const casing: number[][] = fat ? [[0.25, -0.85], [0.32, -0.66], [0.365, -0.3], [0.38, 0.25], [0.405, 0.6], [0.39, 0.85]]
      : [[0.16, -1.1], [0.23, -0.82], [0.28, -0.2], [0.265, 0.45], [0.295, 0.9], [0.285, 1.1]];
    e.add(lathe(casing, M.metal));
    // painted collar identifies the engine family
    e.add(lathe(fat ? [[0.384, 0.16], [0.408, 0.52]] : [[0.278, -0.52], [0.286, -0.05]], fat ? M.second : M.accent));
    const lip = mesh(new THREE.TorusGeometry(rad, fat ? 0.045 : 0.03, 8, 26), M.chrome, 0, 0, half); e.add(lip);
    e.add(mesh(new THREE.CircleGeometry(rad - 0.03, 24), M.dark, 0, 0, half - 0.2));
    for (let i = 0; i < (fat ? 13 : 9); i++) { const blade = box(rad * 0.82, 0.05, 0.015, M.metal); const a = (i / (fat ? 13 : 9)) * Math.PI * 2; blade.position.set(Math.cos(a) * rad * 0.48, Math.sin(a) * rad * 0.48, half - 0.14); blade.rotation.set(0.55, 0, a, 'ZXY'); e.add(blade); }
    const spike = mesh(new THREE.ConeGeometry(fat ? 0.12 : 0.1, fat ? 0.26 : 0.62, 24), M.chrome, 0, 0, half + (fat ? -0.03 : 0.17)); spike.rotation.x = Math.PI / 2; e.add(spike);
    for (const zz of fat ? [-0.55, -0.25, 0.0] : [0.25, 0.65]) e.add(mesh(new THREE.TorusGeometry(fat ? 0.372 : 0.272, 0.017, 5, 26), M.chrome, 0, 0, zz));
    if (!fat) for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + (i - 1) * 1.9; const f = box(0.19, 0.022, 0.55, M.second, Math.cos(a) * 0.33, Math.sin(a) * 0.33, -0.65); f.rotation.z = a; e.add(f); }
    const nz = cyl(fat ? 0.26 : 0.18, fat ? 0.21 : 0.14, 0.24, M.dark, 'z', true); nz.position.z = -half - 0.08; e.add(nz);
    e.add(mesh(new THREE.TorusGeometry(fat ? 0.215 : 0.145, 0.022, 5, 19), M.copper, 0, 0, -half - 0.2));
    const disc = mesh(new THREE.CircleGeometry(fat ? 0.18 : 0.12, 28), M.hot, 0, 0, -half - 0.08); disc.rotation.y = Math.PI; e.add(disc);
    const cone = new THREE.ConeGeometry(fat ? 0.17 : 0.11, 1, 24, 1, true); cone.rotateX(-Math.PI / 2); cone.translate(0, 0, -0.5);
    const fl = new THREE.Mesh(cone, M.flame); fl.position.z = -half - 0.15; e.add(fl); flames.push(fl);

    // Thermal Exchanger Units: briefcase-sized cassettes slotted beside the intake end
    const n = ENGINES[id].teuPerEngine, tilt = b.mount === 'stacked' ? 1.15 : b.mount === 'spaced' ? 1.32 : 0.95;
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? -1 : 1, row = Math.floor(i / 2), a = Math.PI / 2 + s * tilt, u = new THREE.Group();
      u.position.set(Math.cos(a) * (rad + 0.055), Math.sin(a) * (rad + 0.055), half - 0.36 - row * 0.4); u.rotation.z = a - Math.PI / 2;
      u.add(box(0.2, 0.09, 0.33, M.teu), box(0.205, 0.025, 0.06, M.teuMark, 0, 0.04, 0.09), box(0.09, 0.03, 0.025, M.dark, 0, 0.06, -0.1));
      for (let k = -2; k <= 2; k++) u.add(box(0.012, 0.03, 0.19, M.dark, k * 0.036, 0.052, -0.04));
      e.add(u);
    }
    if (feeder) {
      const s = x > 0 || (b.mount === 'stacked' && index === 0) ? 1 : -1;
      e.add(tube([[s * rad * 0.7, rad * 0.6, half - 0.2], [s * rad * 1.15, rad * 0.45, 0.1], [s * rad * 0.8, rad * 0.75, -0.35], [s * rad * 0.5, rad * 0.7, -half + 0.2]], 0.026, M.copper));
      e.add(tube([[-s * rad * 0.3, rad * 0.95, 0.3], [-s * rad * 0.1, rad * 1.35, -0.1], [-s * rad * 0.45, rad * 0.85, -0.55]], 0.032, M.hose));
      for (const zz of [-0.7, 0.42]) e.add(mesh(new THREE.TorusGeometry(rad + 0.035, 0.018, 5, 22), M.dark, 0, 0, zz));
    }
    if (P.hood) {
      const g = loft([[-half * (feeder ? 0.45 : 0.9), rad * 0.9, rad * 0.9, -rad, 2], [-0.1, rad + 0.1, rad + 0.13, -rad, 2], [half * (feeder ? 0.3 : 0.72), rad + 0.05, rad + 0.06, -rad, 2]], { arc: [0.355, 0.645], cap: false, segs: 24, around: 24 });
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) { const v = (uv.getY(i) - 0.355) / 0.29; uv.setXY(i, x > 0 ? 1 - uv.getX(i) : uv.getX(i), x > 0 ? v : 1 - v); }
      e.add(mesh(g, paint(L.base, panelTexture(b, index + 2))));
    }
  };
  b.engines.forEach((id, i) => engine(id, spots[i], i));

  if (b.mount === 'spaced' && !feeder) for (const s of [-1, 1]) { // blended deck carries the outboard engines
    add(plate([[s * 0.25, -2.0], [s * 1.02, -1.62], [s * 1.12, -0.35], [s * 0.78, 0.05], [s * 0.3, 0.75]], 0.11, 'flat', M.base)).position.y = 0.04;
    add(tube([[s * 1.0, 0.11, -1.6], [s * 1.1, 0.11, -0.38], [s * 0.76, 0.11, 0.06], [s * 0.31, 0.11, 0.72]], 0.016, M.accent));
  } else if (b.mount === 'spaced') for (const s of [-1, 1]) for (const z of [-0.35, -1.35]) {
    add(plate([[s * 0.3, z - 0.22], [s * 1.08, z - 0.12], [s * 1.08, z + 0.16], [s * 0.3, z + 0.34]], 0.09, 'flat', M.second)).position.y = 0.1;
  } else {
    // engine cradle under the nacelles
    for (const z of [-2.15, -1.2]) add(box(b.mount === 'stacked' ? 0.34 : wide * 2.3, 0.12, 0.16, M.dark, 0, 0.1, z));
  }
  if (b.mount === 'stacked') {
    if (feeder) { add(plate([[-2.3, 0.4], [-1.9, 0.74], [-1.0, 0.72], [-0.8, 0.4]], 0.13, 'side', M.second)); for (const s of [-1, 1]) add(tube([[s * 0.34, 0.2, -1.1], [s * 0.3, 0.75, -1.35], [s * 0.2, 0.8, -2.0]], 0.032, M.metal)); }
    else { // airbox fairing makes the upper engine part of the body
      add(mesh(loft([[-2.45, 0.05, 0.75, 0.45, 2], [-1.9, 0.2, 0.86, 0.18, 2.6], [-1.15, 0.25, 0.84, 0.2, 2.6], [-0.65, 0.17, 0.82, 0.24, 2.2], [-0.2, 0.02, 0.48, 0.3, 2]]), M.base));
      add(plate([[-2.95, 1.2], [-2.45, 1.62], [-2.15, 1.55], [-1.6, 1.28], [-2.2, 1.05]], 0.06, 'side', M.accent));
    }
  }

  // ---- side protection, set by the engine layout
  if (P.panels !== 'none') for (const s of [-1, 1]) {
    if (damaged && s === 1) continue;
    const x = b.mount === 'stacked' ? s * (H.halfW + 0.17) : s * (wide * 2 + 0.17);
    if (!feeder) { // sidepod deck closes the gap between hull and panel
      const w = Math.abs(x) * 0.36, top = P.panels === 'full' ? 0.3 : 0.17;
      add(mesh(loft([[-2.25, 0.05, 0.06, -0.08, 2.4], [-1.6, w, top, -0.15, 3.4], [-0.55, w, top * 0.9, -0.15, 3.4], [0.35, w * 0.65, 0.07, -0.13, 2.8], [0.95, 0.02, -0.03, -0.08, 2]]), M.base, x - s * (w + 0.01), 0, 0));
    }
    const full: [number, number][] = [[-2.42, -0.02], [-2.28, 0.62], [-1.45, 0.82], [-0.85, 0.74], [-0.05, 0.42], [0.95, 0.2], [0.78, -0.15], [-2.0, -0.18]];
    const slim: [number, number][] = [[-2.25, 0.02], [-2.05, 0.24], [-0.7, 0.28], [0.85, 0.12], [0.7, -0.13], [-2.0, -0.14]];
    if (feeder) {
      const cut = P.panels === 'full' ? 0.55 : 0.2;
      add(sidePanel([[-1.0, -0.16], [-0.95, cut], [-0.05, cut * 0.7], [0.8, 0.1], [0.65, -0.14]], x, s + 2));
      if (s < 0) add(sidePanel([[-2.15, -0.1], [-2.1, cut * 0.75], [-1.25, cut * 0.9], [-1.15, -0.12]], x - 0.02, 4));
    } else {
      add(sidePanel(P.panels === 'full' ? full : slim, x, s + 2));
      const edge = (P.panels === 'full' ? full : slim).slice(1, 6).map(([z, y]) => [x, y + 0.012, z] as [number, number, number]);
      add(tube(edge, 0.016, M.accent));
    }
    for (const z of [-1.75, -0.35]) add(box(Math.abs(x) - 0.2, 0.045, 0.1, M.dark, (x + s * 0.2) / 2, -0.03, z));
  }
  if (feeder) {
    const w = b.mount === 'spaced' ? 0.5 : b.mount === 'central' ? wide * 1.9 : 0.46;
    for (const s of [-1, 1]) {
      add(tube([[s * 0.45, 0.02, -0.5], [s * w, 0.1, -1.3], [s * w * 0.95, 0.12, -2.1], [s * 0.2, 0.08, -2.55]], 0.035, M.metal));
      add(tube([[s * 0.35, dk - 0.08, cz - 0.45], [s * w, 0.5, -1.35], [s * w * 0.8, 0.2, -2.3]], 0.028, M.metal));
    }
    add(tube([[-w, 0.1, -1.3], [0, -0.02, -1.35], [w, 0.1, -1.3]], 0.03, M.metal));
  }

  // ---- emitters: one matching model, symmetrical layout
  const reach = b.mount === 'spaced' ? 1.32 : b.chassis === 'maul' ? 1.15 : 1.08;
  // hurt emitters: the car settles toward the weak corner, and from the third step on they spit sparks and flicker on the ground
  const sparkers: { x: number; z: number; S: number; i: number; halo: THREE.Mesh }[] = [], lean = { z: 0, x: 0 }, nEm = emitterLayout(b.emitters).length;
  emitterLayout(b.emitters).forEach(([sx, z], i) => {
    const x = sx * reach, y = -0.25, centre = sx === 0, S = dv ? stageOf(dv.em[i] ?? 1) : 0, broken = (damaged && i === 0) || S === 5;
    if (dv) { const loss = 1 - (dv.em[i] ?? 1), n4 = 4 / nEm; lean.z -= sx * loss * 0.13 * n4; lean.x += Math.max(-1, Math.min(1, z / 1.4)) * loss * 0.055 * n4; }
    if (S >= 3) {
      const hm = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), new THREE.MeshBasicMaterial({ map: radial(), color: "#ff9a3c", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      hm.rotation.x = -Math.PI / 2; hm.position.set(x, 0.02 + i * 0.0005, z); ground.add(hm); sparkers.push({ x, z, S, i, halo: hm });
    }
    if (!centre) {
      add(plate([[sx * 0.28, z - 0.2], [x, z - 0.09], [x, z + 0.09], [sx * 0.28, z + 0.2]], 0.07, 'flat', feeder ? M.metal : M.second)).position.y = -0.13;
      if (feeder) add(tube([[sx * 0.45, 0.02, z + 0.2], [x * 0.8, 0.04, z + 0.1], [x, -0.17, z]], 0.018, M.hose));
    }
    if (broken) { for (let k = 0; k < 4; k++) add(tube([[x, -0.14, z], [x + (r() - 0.5) * 0.3, -0.25, z + (r() - 0.5) * 0.3], [x + (r() - 0.5) * 0.4, -0.34 - r() * 0.1, z + (r() - 0.5) * 0.4]], 0.012, k % 2 ? M.copper : M.hose)); add(mesh(new THREE.SphereGeometry(0.035, 8, 6), M.hot, x, -0.2, z)); return; }
    // a hurt emitter is built around its own pivot so it can sag: the housing scuffs, scorches, tilts, loses its light and starts to trail its hoses
    const unit = new THREE.Group(); unit.userData.doll = `em${i}`; unit.position.set(x, y, z); const sag = Math.max(0, S - 2), side = sx || 1;
    unit.rotation.set(0.1 * sag * (z > 0 ? 1 : -1), 0, side * 0.13 * sag); body.add(unit);
    const prev = sink; sink = unit;
    const housing = S >= 2 ? M.scorch : M.dark, ringM = feeder ? M.metal : S >= 3 ? M.scorch : S >= 1 ? M.scuff : M.accent, lamp = S >= 4 ? M.dead : S >= 2 ? M.hot : M.glow;
    add(mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.15, 24), housing, 0, 0, 0));
    add(mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.09, 24), S >= 3 ? M.scuff : feeder ? M.metal : M.chrome, 0, 0.1, 0));
    const ring = mesh(new THREE.TorusGeometry(0.265, 0.024, 6, 24), ringM, 0, -0.05, 0); ring.rotation.x = Math.PI / 2; add(ring);
    const lit = mesh(new THREE.TorusGeometry(0.17, 0.026, 6, S >= 3 ? 14 : 24, S >= 3 ? Math.PI * 1.3 : Math.PI * 2), lamp, 0, -0.085, 0); lit.rotation.x = Math.PI / 2; add(lit);
    for (let k = 0; k < 6; k++) { if (S >= 3 && k % 2) continue; const a = (k / 6) * Math.PI * 2; add(box(0.035, 0.12, 0.035, S >= 2 ? M.scuff : M.chrome, Math.cos(a) * 0.235, 0.01, Math.sin(a) * 0.235)); }
    if (S >= 3) for (let k = 0; k < S - 2; k++) add(tube([[0.05 * k, -0.1, 0.05], [0.12 + 0.05 * k, -0.2, 0.1 - 0.06 * k], [0.18 + 0.08 * k, -0.3 - 0.03 * k, 0.1 - 0.12 * k]], 0.011, k % 2 ? M.copper : M.hose));
    if (S === 4) add(mesh(new THREE.SphereGeometry(0.03, 8, 6), M.hot, 0.1, -0.12, 0.08));
    sink = prev;
    if (S <= 2) { const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), M.halo); halo.rotation.x = -Math.PI / 2; halo.position.set(x, 0.015 + i * 0.0005, z); ground.add(halo); halos.push(halo); }
  });

  // ---- control system: two matched units that actually deflect
  const ctrlX = b.mount === 'spaced' ? 2.08 : b.mount === 'stacked' ? H.halfW + 0.6 : wide * 2 + 0.55;
  const control = (id: ControlId, s: number) => {
    const root = new THREE.Group(); root.userData.doll = 'ctl'; root.position.set(s * ctrlX, 0.2, -1.8); body.add(root); controls.push(root);
    // the control surfaces can only be bent, never lost: scorched and scuffed, then leaning over and shorter
    const CS = dv ? ctlStage(dv.ctl) : 0;
    const mb = CS >= 2 ? M.scorch : M.base, ma = CS >= 3 ? M.scorch : CS >= 1 ? M.scuff : M.accent, m2 = CS >= 3 ? M.scorch : M.second;
    root.rotation.z = s * 0.11 * CS; root.rotation.x = -0.07 * CS; root.scale.set(1, 1 - 0.07 * CS, 1 - 0.05 * CS);
    const from = b.mount === 'spaced' ? 1.55 : ctrlX - 0.5;
    add(plate([[s * (from - 0.25), -2.12], [s * ctrlX, -1.98], [s * ctrlX, -1.62], [s * (from - 0.25), -1.2]], 0.12, 'flat', feeder ? M.metal : M.second)).position.y = 0.19;
    if (id === 'blade') {
      root.add(plate([[0.55, -0.22], [-0.18, 0.92], [-0.62, 0.95], [-0.5, 0.2], [-0.6, -0.3], [0.1, -0.34]], 0.07, 'side', mb));
      root.add(plate([[-0.2, 0.9], [-0.64, 0.93], [-0.6, 0.75], [-0.12, 0.74]], 0.085, 'side', ma));
      root.add(plate([[0, 0.28], [s * 0.38, -0.12], [s * 0.38, -0.34], [0, -0.28]], 0.045, 'flat', m2));
    } else if (id === 'delta') {
      root.add(plate([[0, 0.75], [s * 0.7, -0.22], [s * 0.72, -0.5], [0, -0.42]], 0.07, 'flat', mb));
      root.add(plate([[0, 0.5], [s * 0.45, -0.12], [s * 0.36, -0.2], [0, 0.2]], 0.085, 'flat', ma));
      const tip = plate([[-0.02, -0.12], [-0.38, 0.52], [-0.62, 0.52], [-0.52, -0.14]], 0.055, 'side', m2); tip.position.x = s * 0.71; root.add(tip);
      root.add(plate([[-0.1, 0], [-0.3, -0.38], [-0.48, -0.36], [-0.46, 0]], 0.05, 'side', m2));
    } else {
      for (const [y, m] of [[0.42, mb], [-0.16, ma]] as const) { const w = box(0.62, 0.05, 0.5, m, s * 0.18, y, -0.1); w.rotation.z = s * 0.05; root.add(w); }
      for (const dx of [0, 0.48]) root.add(plate([[0.14, -0.24], [0.1, 0.5], [-0.34, 0.5], [-0.38, -0.24]], 0.045, 'side', m2).translateX(s * dx));
      root.add(tube([[0, 0.42, 0.1], [s * 0.48, -0.16, -0.3]], 0.016, M.chrome), tube([[s * 0.48, 0.42, 0.1], [0, -0.16, -0.3]], 0.016, M.chrome));
    }
  };
  control(b.control, 1); control(b.control, -1);

  // ---- chassis aero, each piece optional
  const A = b.aero, nose = H.nose;
  if (A.frontWing) piece(hA('frontWing'), [0, -0.13, nose - 0.45], (S) => {
    const z = nose - 0.45, y = -0.13;
    add(plate([[-1.25, z - 0.2], [-0.5, z + 0.1], [0, z + 0.22], [0.5, z + 0.1], [1.25, z - 0.2], [1.25, z - 0.5], [0.4, z - 0.24], [-0.4, z - 0.24], [-1.25, z - 0.5]], 0.055, 'flat', sc(M.second, S))).position.y = y;
    add(plate([[-1.2, z - 0.46], [-0.4, z - 0.24], [-0.4, z - 0.38], [-1.2, z - 0.66]], 0.035, 'flat', acc(S))).position.y = y + 0.1;
    add(plate([[1.2, z - 0.46], [0.4, z - 0.24], [0.4, z - 0.38], [1.2, z - 0.66]], 0.035, 'flat', acc(S))).position.y = y + 0.1;
    if (S < 3) for (const s of [-1, 1]) add(sidePanel([[z - 0.72, y - 0.08], [z - 0.62, y + 0.24], [z - 0.28, y + 0.2], [z - 0.05, y - 0.08]], s * 1.27, s + 5)); // the end plates go first
    else if (S === 3) add(sidePanel([[z - 0.72, y - 0.08], [z - 0.62, y + 0.24], [z - 0.28, y + 0.2], [z - 0.05, y - 0.08]], 1.27, 6));
  }, [0.3, 0.12, 0.22], 0.25);
  if (A.canards) for (const s of [-1, 1]) piece(hA('canards'), [s * 0.4, 0.1, nose - 1.1], (S) => { for (const [dz, y] of [[0, 0.16], [0.34, 0.05]]) { if (S >= 4 && dz) continue; const c = plate([[s * 0.12, nose - 0.95 + dz], [s * 0.72, nose - 1.35 + dz], [s * 0.72, nose - 1.47 + dz], [s * 0.12, nose - 1.28 + dz]], 0.03, 'flat', acc(S)); c.position.y = y; c.rotation.z = s * 0.1; add(c); } }, [0.15, 0, 0.5], 0.3);
  if (A.fenders) for (const s of [-1, 1]) { const z = emitterLayout(b.emitters)[0][1]; piece(hA('fenders'), [s * reach, 0.1, z], (S) => { add(mesh(loft([[z - 0.55, 0.16, 0.12, -0.12, 2.4], [z - 0.15, 0.33, 0.23, -0.15, 2.4], [z + 0.25, 0.31, 0.17, -0.13, 2.4], [z + 0.6, 0.06, 0.02, -0.08, 2]], { arc: [0.22, 0.78], cap: false, segs: 28, around: 28 }), sc(M.base, S), s * reach, -0.03, 0)); add(tube([[s * reach, 0.07, z - 0.52], [s * reach, 0.215, z - 0.1], [s * reach, 0.16, z + 0.25], [s * reach, 0.015, z + 0.58]], 0.018, acc(S))); }, [0, 0, s * 0.5]); }
  if (A.rearWing) {
    const y = b.mount === 'stacked' ? 1.6 : 1.12, z = -2.55, span = b.mount === 'spaced' ? 1.35 : 1.15;
    piece(hA('rearWing'), [0, y, z], (S) => {
      add(plate([[-span, z - 0.22], [-span, z + 0.2], [0, z + 0.34], [span, z + 0.2], [span, z - 0.22], [0, z - 0.1]], 0.065, 'flat', sc(M.base, S))).position.y = y;
      add(plate([[-span, z - 0.42], [-span, z - 0.24], [0, z - 0.14], [span, z - 0.24], [span, z - 0.42], [0, z - 0.34]], 0.04, 'flat', acc(S))).position.y = y + 0.13;
      for (const s of [-1, 1]) {
        if (S < 3 || (S === 3 && s > 0)) add(sidePanel([[z - 0.52, y - 0.22], [z - 0.46, y + 0.26], [z + 0.14, y + 0.2], [z + 0.34, y - 0.04], [z - 0.05, y - 0.22]], s * (span + 0.03), s + 7));
        add(plate([[-2.15, 0.2], [z - 0.14, y - 0.02], [z + 0.14, y - 0.02], [-1.8, 0.2]], 0.11, 'side', sc(M.second, S))).position.x = s * (b.mount === 'spaced' ? 0.16 : 0.2);
      }
    }, [0.1, 0.1, 0.32], 0.3);
  }
  if (A.winglets) for (const s of [-1, 1]) piece(hA('winglets'), [s * (b.mount === 'spaced' ? 1.5 : 0.4), b.mount === 'spaced' ? 0.4 : -0.02, -2.0], (S) => { const w = plate([[-2.0, 0], [-2.38, 0.42], [-2.55, 0.42], [-2.42, 0]], 0.035, 'side', acc(S)); w.position.set(s * (b.mount === 'spaced' ? 1.5 : 0.4), b.mount === 'spaced' ? 0.4 : -0.02, 0); w.rotation.z = -s * 0.45; add(w); }, [0.2, 0, s * 0.6]);
  if (A.diffuser) piece(hA('diffuser'), [0, -0.13, -2.15], (S) => { add(box(0.95, 0.03, 0.55, sc(M.dark, S), 0, -0.13, -2.15)).rotation.x = 0.2; for (let i = -3; i <= 3; i++) { if (S >= 3 && i % 2) continue; add(plate([[-2.5, -0.18], [-2.45, 0.0], [-1.9, -0.12], [-1.9, -0.19]], 0.025, 'side', i % 3 ? M.dark : acc(S))).position.x = i * 0.15; } }, [-0.3, 0, 0.12]);

  if (diagramHook) diagramHook(outlineDiagram(group, M.glass, new Set<THREE.Object3D>([...flames, ...halos]), L.base));

  // ---- bake: static parts merge into one mesh per material; the deflecting controls and the flames stay live
  const proxy = lowDetail(body);
  const hulls = [bake(body, new Set<THREE.Object3D>([...controls, ...flames])), ...controls.map((c) => bake(c, new Set()))].filter(Boolean) as THREE.Object3D[];
  // sparks: a small burst of glowing points per hurt emitter, thrown back and down, stuttering on and off
  const NSP = 22; let sparks: THREE.Points | null = null, sPos: Float32Array, sCol: Float32Array; const sVel: number[] = [];
  if (sparkers.length) {
    const rr = rng(b.number * 7 + 5); sPos = new Float32Array(sparkers.length * NSP * 3); sCol = new Float32Array(sparkers.length * NSP * 3);
    for (let k = 0; k < sparkers.length * NSP; k++) sVel.push((rr() - 0.5) * 4.2, 0.4 + rr() * 1.6, -(1.2 + rr() * 2.8));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); g.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
    sparks = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.34, map: radial(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, sizeAttenuation: true })); sparks.frustumCulled = false; group.add(sparks);
  }
  /** how hard emitter `i` is sparking at time t: stuttering, and more steadily the worse it is */
  const spark = (t: number, i: number, S: number) => { const a = Math.sin(t * 31 + i * 5.1) + Math.sin(t * 47.3 + i * 2.7) + Math.sin(t * 13.1 + i * 1.3), thr = S === 3 ? 1.1 : S === 4 ? 0.3 : -0.4; return Math.max(0, Math.min(1, (a - thr) * 0.8)); };
  let leanZ = 0, leanX = 0;
  let ride = 0, steer = 0, power = 0.3, outlineOn = true, bodyOn = true, parts: [THREE.Object3D, boolean][] | null = null;
  const fxMeshes = new Set<THREE.Object3D>([...flames, ...halos]);
  const syncHulls = () => { for (const h of hulls) h.visible = outlineOn && bodyOn; };
  return {
    group, proxy,
    setOutline(on) { outlineOn = on; syncHulls(); },
    setBody(on) {
      if (on === bodyOn) return;
      if (!parts) { parts = []; group.traverse((o) => { if ((o as THREE.Mesh).isMesh && !fxMeshes.has(o) && !hulls.includes(o)) parts!.push([o, o.visible]); }); }
      bodyOn = on; for (const [o, v] of parts) o.visible = on && v; syncHulls();
    },
    update(t, dt, d) {
      const k = 1 - Math.exp(-dt * 6), target = d.parked ? 0.95 : RIDE[d.ride];
      ride = ride ? ride + (target - ride) * k : target; steer += (d.steer - steer) * k; power += ((d.parked ? 0 : 0.3 + Math.max(0, d.throttle) * 0.7 + Math.min(0, d.throttle) * 0.25) - power) * k;
      const live = d.altitude !== undefined, bob = d.parked || live ? 0 : Math.sin(t * 2.3) * 0.022;
      if (live) ride = d.altitude!;
      body.position.y = ride + bob; body.rotation.z = -steer * 0.09 + (d.parked || live ? 0 : Math.sin(t * 1.4) * 0.006); body.rotation.x = (d.pitch ?? 0) - d.throttle * 0.015 + (damaged && !d.parked ? 0.02 : 0);
      leanZ += (lean.z - leanZ) * k; leanX += (lean.x - leanX) * k; body.rotation.z += leanZ; body.rotation.x += leanX;
      for (const c of controls) c.rotation.y = steer * 0.38;
      const fx = d.fx ?? 1; M.flame.opacity = 0.55 * fx;
      for (const f of flames) { f.visible = !d.parked && fx > 0.01; f.scale.set(1, 1, power * (1.5 + Math.sin(t * 47 + f.id) * 0.12)); }
      M.hot.color.set(d.parked ? '#2a1d16' : '#ffb066'); M.glow.color.set(d.parked ? '#1d3a40' : '#7ff4ff');
      if (sparks) {
        const show = !d.parked && fx > 0.01 && (d.ride !== undefined); sparks.visible = show; sparks.position.copy(body.position); sparks.rotation.copy(body.rotation);
        sparkers.forEach((e, n) => {
          const I = d.parked ? 0 : spark(t, e.i, e.S); (e.halo.material as THREE.MeshBasicMaterial).opacity = I * 0.8 * fx * Math.max(0.3, 1.2 - ride);
          for (let j = 0; j < NSP; j++) {
            const q = n * NSP + j, ph = (t * 2.6 + j / NSP + e.i * 0.37) % 1, tau = ph * 0.5, v = q * 3, f = (1 - ph) ** 2 * I;
            sPos[v] = e.x + sVel[v] * tau; sPos[v + 1] = Math.max(-ride + 0.03, -0.22 + sVel[v + 1] * tau - 4.5 * tau * tau); sPos[v + 2] = e.z + sVel[v + 2] * tau;
            sCol[v] = 1 * f; sCol[v + 1] = 0.62 * f; sCol[v + 2] = 0.2 * f;
          }
        });
        sparks.geometry.attributes.position.needsUpdate = true; sparks.geometry.attributes.color.needsUpdate = true;
      }
      ground.visible = !d.parked && ride < 2.2 && fx > 0.01; M.halo.opacity = (Math.max(0.2, 1.25 - ride) * 0.85 + Math.sin(t * 9) * 0.03) * fx;
    },
    dispose() {
      if (sparks) { sparks.geometry.dispose(); (sparks.material as THREE.Material).dispose(); }
      group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      const mats = new Set<THREE.Material>(); group.traverse((o) => { if (o instanceof THREE.Mesh && !o.userData.outline) mats.add(o.material as THREE.Material); });
      for (const m of [...mats, ...Object.values(M)]) { const map = (m as THREE.MeshStandardMaterial).map; if (map && map !== glowTex) map.dispose(); m.dispose(); }
    },
  };
}
