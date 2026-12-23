import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvas, rng } from '../art/kit.ts';
import { INK, PALETTE } from '../art/tokens.ts';
import { bake, outlineHull, outlineMaterial, toon, type ToonOptions } from '../art/toon.ts';
import { PIT, pitGeo } from './pit.ts';
import { BRANDS, TEAM_IDS, brandMaterial, drawBrand, ledStrip, type Brand } from '../art/brands.ts';
import { type Track, elevAt, halfAt, sampleAt, project } from './track.ts';
import { makeScatter, type Spot } from './scatter.ts';

/** What the big screens show; the race pushes this a couple of times a second. */
export interface BoardInfo { lap: string; rows: string[] }
export interface VenueOptions { scene: THREE.Scene; t: Track; bounds: { x0: number; x1: number; z0: number; z1: number }; full: boolean; landY: (x: number, z: number) => number }

/** Shared animation clock for the shader-driven bits (flag ripple, crowd movement). Pure function of the race clock, so a pause freezes it. */
const U = { uTime: { value: 0 } };

/** Wrap a toon material's compile hook so extra shader code can be added on top of the toon patch. */
function animate(m: THREE.MeshToonMaterial, key: string, patch: (s: { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }) => void) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float uTime;\nvoid main() {'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uTime;\nvoid main() {'); patch(s); };
  m.customProgramCacheKey = () => key;
}

export function buildVenue({ scene, t, bounds, full, landY }: VenueOptions) {
  const r = rng(91), scatter = makeScatter(scene);
  const a0 = sampleAt(t, 0), W = halfAt(t, 0);
  const root = new THREE.Group(); root.position.set(a0.x, elevAt(t, 0), a0.z); root.rotation.y = Math.atan2(a0.tx, a0.tz); scene.add(root);
  // local frame: +z runs down the track, +x is the side the lateral coordinate counts positive; x = +-W are the walls, y = 0 is road level

  // venue surfaces never fall into the darkest band: stands face away from the sun, and a black crowd would read as an empty stand
  const tn = (color: string, o: ToonOptions = {}) => {
    const m = toon({ color, spec: 0, rim: 0, side: THREE.DoubleSide, ...o }), prev = m.onBeforeCompile;
    m.onBeforeCompile = (s, rr) => { prev.call(m, s, rr); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.6);\n#include <opaque_fragment>'); };
    m.customProgramCacheKey = () => 'toon-venue'; return m;
  };
  const lit = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const glass = new THREE.MeshBasicMaterial({ color: '#a8dcff', transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  const glassDark = new THREE.MeshBasicMaterial({ color: '#3a5a86', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  const M = { concrete: tn('#dcd2c3'), concreteD: tn('#a9a095'), steel: tn(PALETTE.steelDark), white: tn('#f6f0e2'), dark: tn('#2a2540'), warm: tn('#e9b878'), lamp: lit('#fff3d6') };

  // ---- animated materials ----
  // the crowd: a shirt-and-head texture in bold colours; people bob, and a slow wave travels along every stand
  const crowdTex = canvas(512, 128, (c) => {
    c.fillStyle = '#4a5368'; c.fillRect(0, 0, 512, 128);
    const shirts = ['#fff3d6', '#e8412f', '#ffc23d', '#14c4b8', '#6a3fa0', '#2f6fe0', '#ff6b3d'], skins = ['#f0c29a', '#c68a5e', '#8d5a3c', '#e8b088'];
    for (let y = 8; y < 124; y += 12) for (let x = 5 + ((y / 12) % 2) * 5; x < 508; x += 10) { c.fillStyle = shirts[(r() * shirts.length) | 0]; c.fillRect(x - 3, y, 7, 6); c.fillStyle = skins[(r() * skins.length) | 0]; c.beginPath(); c.arc(x + 0.5, y - 1.5, 3, 0, 7); c.fill(); }
    for (let k = 0; k < 6; k++) { const id = TEAM_IDS[(r() * TEAM_IDS.length) | 0], b = BRANDS[id]; c.globalAlpha = 0.55; c.fillStyle = b.c1; c.fillRect(r() * 440, 0, 50 + r() * 60, 128); }
    c.globalAlpha = 1;
  });
  for (const t of [crowdTex]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const crowd = tn('#ffffff', { map: crowdTex });
  animate(crowd, 'toon-crowd', (s) => {
    const mf = THREE.ShaderChunk.map_fragment.replace(/vMapUv/g, 'cuv');
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec2 cuv = vMapUv; float col = floor(cuv.x * 160.0);
      cuv.y += max(0.0, sin(uTime * (2.0 + fract(col * 0.37) * 2.2) + col * 1.9)) * 0.010;
      cuv.y += smoothstep(0.8, 1.0, sin(cuv.x * 5.0 - uTime * 0.9) * 0.5 + 0.5) * 0.03;
      ${mf}`);
  });
  const roofTex = canvas(128, 128, (c) => { c.fillStyle = '#efe8d8'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#cfc5b3'; c.lineWidth = 2; for (let k = 0; k <= 128; k += 16) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k, 128); c.moveTo(0, k); c.lineTo(128, k); c.stroke(); } c.fillStyle = '#7fa6c4'; for (const [x, y] of [[16, 16], [48, 64], [80, 32], [96, 96], [32, 96]]) { c.fillRect(x + 2, y + 2, 28, 12); c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(x + 2, y + 2, 28, 12); } });
  roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping;
  const roofMat = tn('#ffffff', { map: roofTex });
  const fenceTex = canvas(64, 64, (c) => { c.strokeStyle = '#1b1830'; c.lineWidth = 5; for (let k = -64; k <= 128; k += 32) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + 64, 64); c.moveTo(k + 64, 0); c.lineTo(k, 64); c.stroke(); } });
  fenceTex.wrapS = fenceTex.wrapT = THREE.RepeatWrapping;
  const fenceMat = new THREE.MeshBasicMaterial({ map: fenceTex, alphaTest: 0.35, side: THREE.DoubleSide, color: '#2a2540' });
  const flagMat = tn('#ffffff', { side: THREE.DoubleSide });
  animate(flagMat, 'toon-flag', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float hinge = clamp(position.x / 2.6, 0.0, 1.0);
      transformed.z += sin(uTime * 4.2 + position.x * 2.6 + float(gl_InstanceID) * 1.7) * hinge * 0.28;
      transformed.y += sin(uTime * 3.1 + position.x * 1.9 + float(gl_InstanceID)) * hinge * 0.10;`);
  });
  // animated advertising: three boards share one picture strip, each a few seconds out of step
  const leds = [BRANDS.aurelia, BRANDS.hover, BRANDS.cyclone, BRANDS.ferro, BRANDS.lance, BRANDS.skyline, BRANDS.prism].reduce((acc, _b, i, all) => { if (i === 0) acc.push(ledStrip(all)); return acc; }, [] as ReturnType<typeof ledStrip>[])[0];
  const ledMats = [0, 2, 4].map((phase) => { const tex = leds.tex.clone(); tex.needsUpdate = true; const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }); mat.userData.sign = true; return { phase, tex, mat }; });
  // the big timing screens
  const boardTex = canvas(1024, 384, () => { /* drawn on update */ });
  const boardMat = new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false }); boardMat.userData.sign = true;
  const boardCtx = (boardTex.image as HTMLCanvasElement).getContext('2d')!;
  let boardKey = '', boardAt = -9;
  const drawBoard = (info: BoardInfo) => {
    const c = boardCtx; c.fillStyle = '#0d1018'; c.fillRect(0, 0, 1024, 384);
    drawBrand(c, BRANDS.aurelia, 0, 0, 380, 64); drawBrand(c, BRANDS.hover, 380, 0, 644, 64);
    c.fillStyle = '#ffc23d'; c.font = "italic 700 42px 'Chakra Petch','Arial Narrow',sans-serif"; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(info.lap, 28, 104);
    c.font = "600 34px 'Chakra Petch',ui-monospace,monospace"; info.rows.slice(0, 6).forEach((row, i) => { c.fillStyle = i === 0 ? '#ffc23d' : '#e9edf3'; c.fillText(row, 28, 160 + i * 36); });
    c.strokeStyle = INK; c.lineWidth = 10; c.strokeRect(0, 0, 1024, 384); boardTex.needsUpdate = true;
  };
  drawBoard({ lap: 'KESTREL RIDGE', rows: ['LIGHTS OUT SOON'] });

  // ---- building blocks ----
  const box = (g: THREE.Object3D, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rz = 0, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  const plane = (g: THREE.Object3D, m: THREE.Material, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0, uvx = 1, uvy = 1, uvo = 0) => {
    const geo = new THREE.PlaneGeometry(w, h); if (uvx !== 1 || uvy !== 1 || uvo) { const uv = geo.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvx, uv.getY(i) * uvy + uvo); }
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); o.userData.noOutline = true; g.add(o);
    if (m.userData.sign) { const back = new THREE.Mesh(geo, M.dark); back.position.copy(o.position); back.rotation.set(rx, ry + Math.PI, 0, 'YXZ'); back.translateZ(0.03); back.userData.noOutline = true; g.add(back); }
    return o;
  };
  const flags: Spot[] = [], poles: Spot[] = [], flagCols = ['#e8412f', '#ffc23d', '#14c4b8', '#2f6fe0', '#fff3d6', '#ff6b3d', '#6a3fa0'];
  const flag = (x: number, y: number, z: number) => { poles.push({ x, y: y + 3.5, z }); flags.push({ x, y: y + 6.2, z, ry: -Math.PI / 2 + (r() - 0.5) * 0.3, c: flagCols[(r() * flagCols.length) | 0] }); };
  /** A concrete plinth carrying a structure down into the embankment, so nothing floats over the slope. */
  const plinth = (g: THREE.Object3D, x0: number, x1: number, z0: number, z1: number, depth = 9) => box(g, M.concreteD, Math.abs(x1 - x0), depth, z1 - z0, (x0 + x1) / 2, -depth / 2, (z0 + z1) / 2);

  /** A grandstand: stepped tiers with crowds, an optional suite band, a cantilevered roof on raked columns, a branded fascia, stair towers and flags. */
  function stand(g: THREE.Object3D, side: number, z0: number, z1: number, o: { tiers: number; rise: number; depth: number; suites?: boolean; roof?: boolean; brand: Brand; led?: number; /** where the stand starts counting from, when something (the pit lane) lies between it and the track */ from?: number }) {
    const len = z1 - z0, zc = (z0 + z1) / 2, inner = o.from ?? W, x0 = inner + 9, T = o.tiers, L = o.suites ? Math.floor(T / 2) : T, lift = o.suites ? 4.4 : 0;
    for (let z = z0 + 12; z < z1; z += 25) { const lx = side * (x0 + (o.depth * T) / 2); crowds.push({ x: a0.x + lx * a0.tz + z * a0.tx, z: a0.z - lx * a0.tx + z * a0.tz }); }
    const top = (i: number) => o.rise * (i + 1) + (i >= L ? lift : 0), xc = (i: number) => side * (x0 + o.depth * (i + 0.5));
    plinth(g, side * (x0 - 1), side * (x0 + o.depth * T + 3), z0 - 3, z1 + 3);
    // catch fencing between the verge and the first row: posts, a top rail and a diamond mesh
    { const fx = side * (inner + 7.6); plane(g, fenceMat, len, 3.4, fx, 1.9, zc, -side * Math.PI / 2, 0, len / 3.4, 1);
      box(g, M.steel, 0.2, 0.2, len, fx, 3.65, zc); for (let z = z0; z <= z1; z += 5) box(g, M.steel, 0.22, 3.8, 0.22, fx, 1.9, z); }
    for (let i = 0; i < T; i++) {
      box(g, M.concrete, o.depth, top(i), len, xc(i), top(i) / 2, zc);
      // people stand as upright cut-outs on each tread, facing the track, so the crowd reads from low camera angles too
      plane(g, crowd, len, 1.5, side * (x0 + o.depth * (i + 0.5)), top(i) + 0.75, zc, -side * Math.PI / 2, 0, len / 30, 0.2, (i % 5) * 0.2);
      plane(g, crowd, len, 1.5, side * (x0 + o.depth * (i + 0.85)), top(i) + 0.75, zc, -side * Math.PI / 2, 0, len / 30, 0.2, ((i + 2) % 5) * 0.2 + 0.04);
    }
    const xf = side * (x0 + o.depth * L), xb = side * (x0 + o.depth * T);
    if (o.suites) { // glass-fronted corporate boxes between the bowls, with a brand band above
      box(g, glass, 0.2, lift - 0.9, len, xf - side * 0.15, top(L - 1) + lift / 2 - 0.2, zc);
      for (let z = z0; z <= z1; z += 6) box(g, M.dark, 0.35, lift - 0.5, 0.35, xf - side * 0.2, top(L - 1) + lift / 2 - 0.2, z);
      box(g, M.white, 1.6, 0.5, len, xf - side * 0.9, top(L - 1) + lift - 0.2, zc); box(g, M.white, 1.6, 0.4, len, xf - side * 0.9, top(L - 1) - 0.1, zc);
    }
    const roofY = top(T - 1) + 7.5;
    if (o.roof !== false) {
      const front = side * (x0 - 2.5), span = Math.abs(xb - front) + 3;
      box(g, M.white, span, 0.7, len + 2, (front + xb) / 2 + side * 1.5, roofY, zc, -side * 0.06);
      box(g, M.dark, span * 0.98, 0.25, len, (front + xb) / 2 + side * 1.5, roofY - 0.55, zc, -side * 0.06);
      for (let z = z0; z <= z1; z += 7.5) box(g, M.steel, span * 0.95, 0.5, 0.35, (front + xb) / 2 + side * 1.5, roofY - 0.9, z, -side * 0.06);
      for (let z = z0 + 4; z <= z1; z += 15) { box(g, M.steel, 0.8, roofY + 2, 0.8, xb + side * 2, (roofY + 2) / 2 - 1, z); box(g, M.steel, 0.5, roofY * 0.62, 0.5, xb - side * (Math.abs(xb - front)) * 0.4, roofY * 0.5 + 1.2, z, side * 0.5); }
      const fx = front - side * 0.1, fy = roofY + 0.2;
      const bm = brandMaterial(o.brand, 1024, 128), nseg = Math.max(2, Math.round(len / 18));
      for (let k = 0; k < nseg; k++) { const zz = z0 + (len / nseg) * (k + 0.5); if (k % 2 === 0) plane(g, bm, len / nseg - 0.4, 2.3, fx, fy + 0.2, zz, -side * Math.PI / 2); else plane(g, ledMats[(k + (o.led ?? 0)) % 3].mat, len / nseg - 0.4, 2.3, fx, fy + 0.2, zz, -side * Math.PI / 2); }
      for (let z = z0 + 6; z < z1; z += 20) flag(front + side * 1, roofY + 0.3, z);
    }
    for (const z of [z0 - 4, z1 + 4]) { box(g, M.concrete, 6, roofY + 1.5, 7, side * (x0 + o.depth * T * 0.7), (roofY + 1.5) / 2, z); box(g, glassDark, 0.2, roofY * 0.6, 5, side * (x0 + o.depth * T * 0.7) - side * 3.1, roofY * 0.5, z); box(g, M.warm, 6.4, 0.6, 7.4, side * (x0 + o.depth * T * 0.7), roofY + 1.7, z); }
  }

  const crowds: { x: number; z: number }[] = []; // points along every stand, for the noise the people make
  const standGroups: THREE.Group[] = [], mk = () => { const g = new THREE.Group(); root.add(g); standGroups.push(g); return g; };
  if (full) {
    // spectator side: three different stands (a big suited main stand, a club stand, an open terrace)
    stand(mk(), 1, -150, 70, { tiers: 9, rise: 1.25, depth: 2.4, suites: true, brand: BRANDS.aurelia, led: 0 });
    stand(mk(), 1, 84, 200, { tiers: 6, rise: 1.3, depth: 2.5, brand: BRANDS.ferro, led: 1 });
    stand(mk(), 1, 214, 330, { tiers: 7, rise: 1.2, depth: 2.3, roof: false, brand: BRANDS.prism, led: 2 });
    stand(mk(), -1, 372, 492, { tiers: 7, rise: 1.3, depth: 2.4, brand: BRANDS.skyline, led: 1 });
    stand(mk(), -1, -262, -172, { tiers: 6, rise: 1.3, depth: 2.4, brand: BRANDS.prism, led: 2 });
    for (let z = 226; z < 330; z += 16) { flag(W + 11, 8.5, z); }
  } else {
    stand(mk(), 1, -90, 90, { tiers: 5, rise: 1.2, depth: 2.4, brand: BRANDS.aurelia });
    stand(mk(), -1, -90, 90, { tiers: 5, rise: 1.2, depth: 2.4, brand: BRANDS.ferro, led: 1, from: pitGeo(t).W + PIT.wall + PIT.lane }); // behind the pit lane
  }

  // ---- the pit complex (visual only for now: pit lane logic is Stage 4 and will reuse this strip) ----
  const crew: { i: number; x: number; z: number }[] = [];
  let crewMesh: THREE.InstancedMesh | null = null, crewHull: THREE.InstancedMesh | null = null;
  if (full) {
    const g = new THREE.Group(); root.add(g); standGroups.push(g);
    // the lane itself (a drivable road with a wall, 20 boxes, entry and exit) is built by the track scene from race/pit.ts; the garages stand along its outer edge, one per team over two boxes
    const pg = pitGeo(t), bays = TEAM_IDS.length, bayW = 2 * PIT.boxW, zA = (pg.sa > t.length / 2 ? pg.sa - t.length : pg.sa) + PIT.run, // pit zone start in this frame: z runs negative before the line, pitGeo's `sa` is wrapped into 0..length
       zB = zA + bays * bayW, xF = -(W + PIT.wall + PIT.lane + 1), depth = 16, xC = xF - depth / 2;
    plinth(g, xF + 0.6, xF - depth - 4, zA - 6, zB + 6); // from the lane's outer edge back: the pit road is its own surface (race/view.ts) and nothing may lie over it
    box(g, M.concrete, depth, 5.6, zB - zA, xC, 2.8, (zA + zB) / 2);
    TEAM_IDS.forEach((id, i) => {
      const b = BRANDS[id], z = zA + bayW * (i + 0.5);
      box(g, M.dark, 0.7, 4.7, 18.2, xF + 0.1, 2.35, z);
      box(g, tn(b.c1), 0.5, 1.9, 18, xF - 0.1, 4.45, z); box(g, tn(b.c2), 0.52, 0.35, 18, xF - 0.1, 3.4, z);
      plane(g, brandMaterial(b, 512, 108), 19, 2.5, xF + 0.4, 6.7, z, Math.PI / 2);
      box(g, M.lamp, 0.3, 0.22, 17.5, xF + 0.3, 5.15, z);
      box(g, M.concrete, 1.0, 5.6, 1.0, xF + 0.2, 2.8, zA + bayW * i);
      for (let k = 0; k < 4; k++) crew.push({ i, x: -(W + PIT.col + PIT.boxD / 2 + 1.4) - r() * 0.6, z: z + (k < 2 ? -PIT.boxW / 2 : PIT.boxW / 2) + (k % 2 ? 2.4 : -2.4) + (r() - 0.5) * 1.2 }); // two beside each of the team's boxes, on the apron
    });
    // the paddock club on top: a terrace, a glass band, a cantilevered roof with a branded and animated fascia
    box(g, M.concrete, 6, 0.7, zB - zA, xF + 2.6, 5.7, (zA + zB) / 2);
    box(g, M.steel, 0.15, 1.1, zB - zA, xF + 5.5, 6.45, (zA + zB) / 2); box(g, glass, 0.1, 1.0, zB - zA, xF + 5.55, 6.4, (zA + zB) / 2);
    box(g, glass, 0.2, 4.2, zB - zA, xF - 0.1, 8.0, (zA + zB) / 2); for (let z = zA; z <= zB; z += 10) box(g, M.dark, 0.4, 4.4, 0.4, xF - 0.15, 8.0, z);
    box(g, M.white, depth + 6, 0.8, zB - zA + 2, xC - 0.5, 10.6, (zA + zB) / 2); plane(g, roofMat, zB - zA + 2, depth + 6, xC - 0.5, 11.02, (zA + zB) / 2, Math.PI / 2, -Math.PI / 2, (zB - zA) / 16, 1.4);
    for (let z = zA + 2; z <= zB; z += 20) box(g, M.steel, 0.5, 4.6, 0.5, xF + 5.6, 8.3, z);
    for (let k = 0; k < 12; k++) { const zz = zA + (zB - zA) / 12 * (k + 0.5); plane(g, k % 3 === 1 ? brandMaterial(BRANDS[k % 2 ? 'cyclone' : 'lance'], 512, 108) : ledMats[k % 3].mat, (zB - zA) / 12 - 0.5, 2.3, xF + 5.7, 11.7, zz, Math.PI / 2); }
    // race control: a taller, glassier tower at the start line with a big timing screen
    const tz = 12, tx = xC - 2;
    box(g, M.concrete, depth + 4, 24, 26, tx, 12, tz); box(g, glassDark, 0.3, 2.4, 24, tx + (depth + 4) / 2 + 0.1, 14.2, tz); box(g, glassDark, 0.3, 2.4, 24, tx + (depth + 4) / 2 + 0.1, 18.4, tz); box(g, glass, 0.3, 2.4, 24, tx + (depth + 4) / 2 + 0.1, 22.0, tz);
    box(g, M.white, depth + 7, 1.2, 29, tx + 0.5, 24.6, tz); plane(g, roofMat, 29, depth + 7, tx + 0.5, 25.22, tz, Math.PI / 2, -Math.PI / 2, 2, 1); box(g, M.steel, 0.5, 14, 0.5, tx - 2, 32, tz - 8); box(g, M.warm, 4, 0.5, 4, tx - 2, 39, tz - 8, 0.4);
    plane(g, boardMat, 17, 6.4, tx + (depth + 4) / 2 + 0.6, 28.4, tz, Math.PI / 2); box(g, M.dark, 0.5, 7.4, 18, tx + (depth + 4) / 2 + 0.3, 28.4, tz);
    // paddock hospitality: one pavilion per team, in team colours, behind the garages
    TEAM_IDS.forEach((id, i) => {
      const b = BRANDS[id], z = zA + bayW * (i + 0.5), px = xF - depth - 22;
      plinth(g, px - 9, px + 9, z - 8, z + 8, 4);
      box(g, tn(b.c1), 14, 6.5, 14, px, 3.25, z); box(g, tn(b.c2), 15.5, 0.7, 15.5, px, 6.8, z); box(g, glass, 0.2, 3.4, 12, px + 7.1, 3.4, z);
      plane(g, brandMaterial(b, 512, 108), 11, 2.3, px + 7.3, 8.4, z, Math.PI / 2); flag(px + 7.5, 6.8, z + 7);
    });
  }
  standGroups.forEach((g) => bake(g, new Set(), { outline: true }));

  // ---- bridges: a covered footbridge before the line (steps aside like the gantries when the camera passes under) ----
  const gantries: { s: number; top: THREE.Group }[] = [];
  if (full) {
    const bz = -165, g = new THREE.Group(); root.add(g);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(4, 11, 4), M.concrete); p.position.set(s * (W + 5), 5.5, bz); g.add(p); const h = outlineHull([p.geometry]); if (h) p.add(h); }
    const top = new THREE.Group(); top.position.set(0, 0, bz); g.add(top); gantries.push({ s: -165, top });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2 * W + 14, 1.1, 4), M.white); deck.position.y = 10.6; top.add(deck);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2 * W + 14, 0.5, 4.6), M.dark); roof.position.y = 13.4; top.add(roof);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(2 * W + 12, 2.4, 3.8), glass); gl.position.y = 12; top.add(gl);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2 * W * 0.8, 3), brandMaterial(BRANDS.hover, 1024, 128, THREE.DoubleSide)); sign.position.set(0, 12, -2.35); sign.rotation.y = Math.PI; top.add(sign);
  }

  // ---- light masts and flag poles ----
  const mast = mergeGeometries([new THREE.BoxGeometry(0.55, 26, 0.55).translate(0, 13, 0), new THREE.BoxGeometry(7, 2.6, 0.9).translate(0, 26.6, 0)], false)!;
  const masts: Spot[] = [], pg0 = { ...pitGeo(t) }; if (pg0.sa > t.length / 2) pg0.sa -= t.length; // the pit zone in this frame, where z runs negative before the line
  // the venue is laid out along a straight; a circuit with a short start straight (the Proving Loop) must not get masts out in its bends
  const clear = (x: number, z: number, margin: number) => { const wp = root.localToWorld(new THREE.Vector3(x, 0, z)), q = project(t, wp.x, wp.z).sample; return Math.hypot(wp.x - q.x, wp.z - q.z) >= halfAt(t, q.s) + margin; };
  for (let z = -230; z <= 630; z += 76) for (const s of [-1, 1]) {
    // beside the pit road the masts stand ON the pit wall, between the track and the lane (the entry and exit roads have no wall, so none there)
    const inPit = s < 0 && z > pg0.sa - 6 && z < pg0.sa + pg0.span + 6, mx = inPit ? -(W + PIT.wall / 2) : s * (W + 6);
    if (inPit && (z < pg0.sa + PIT.nose + 10 || z > pg0.sa + pg0.span - PIT.nose - 10)) continue;
    if (clear(mx, z, inPit ? 0 : 6)) masts.push({ x: mx, y: inPit ? 1.15 : 0, z });
  }
  const mastRoot = new THREE.Group(); root.add(mastRoot);
  { const m2 = new THREE.InstancedMesh(mast, tn(PALETTE.steelDark), masts.length), dm = new THREE.Object3D(); const hg = outlineHull([mast]); const h2 = hg ? new THREE.InstancedMesh(hg.geometry, outlineMaterial, masts.length) : null; masts.forEach((p, i) => { dm.position.set(p.x, p.y, p.z); dm.updateMatrix(); m2.setMatrixAt(i, dm.matrix); h2?.setMatrixAt(i, dm.matrix); }); m2.castShadow = false; mastRoot.add(m2); if (h2) { h2.renderOrder = -1; mastRoot.add(h2); }
    const lampMat = lit('#fff6d8'), lampGeo = new THREE.PlaneGeometry(6.2, 1.7), lamps = new THREE.InstancedMesh(lampGeo, lampMat, masts.length); masts.forEach((p, i) => { dm.position.set(p.x - Math.sign(p.x) * 0.55, 26.6, p.z); dm.rotation.y = -Math.sign(p.x) * Math.PI / 2; dm.updateMatrix(); lamps.setMatrixAt(i, dm.matrix); }); mastRoot.add(lamps); }
  // poles and flags go in the root frame so they follow the venue
  const poleG = new THREE.BoxGeometry(0.14, 7, 0.14), flagG = new THREE.PlaneGeometry(2.6, 1.5, 8, 3).translate(1.3, 0, 0);
  { const dm = new THREE.Object3D(), poleM = new THREE.InstancedMesh(poleG, M.steel, poles.length), flagM = new THREE.InstancedMesh(flagG, flagMat, flags.length), col = new THREE.Color();
    poles.forEach((p, i) => { dm.position.set(p.x, p.y, p.z); dm.rotation.set(0, 0, 0); dm.updateMatrix(); poleM.setMatrixAt(i, dm.matrix); });
    flags.forEach((p, i) => { dm.position.set(p.x, p.y, p.z); dm.rotation.set(0, p.ry ?? 0, 0); dm.updateMatrix(); flagM.setMatrixAt(i, dm.matrix); flagM.setColorAt(i, col.set(p.c ?? '#fff')); });
    flagM.frustumCulled = false; root.add(poleM, flagM); }

  // ---- pit crew: small figures in team colours who shift their weight ----
  const dm = new THREE.Object3D();
  if (crew.length) {
    const body = new THREE.CapsuleGeometry(0.3, 1.0, 3, 8).translate(0, 0.95, 0);
    crewMesh = new THREE.InstancedMesh(body, tn('#ffffff'), crew.length); const hg = outlineHull([body]); crewHull = hg ? new THREE.InstancedMesh(hg.geometry, outlineMaterial, crew.length) : null;
    const col = new THREE.Color(); crew.forEach((c, i) => crewMesh!.setColorAt(i, col.set(BRANDS[TEAM_IDS[c.i]].c1)));
    crewMesh.frustumCulled = false; if (crewHull) { crewHull.frustumCulled = false; crewHull.renderOrder = -1; root.add(crewHull); } root.add(crewMesh);
  }

  // ---- background traffic: hover craft on two aerial lanes around the circuit, and an airship ----
  const cx = (bounds.x0 + bounds.x1) / 2, cz = (bounds.z0 + bounds.z1) / 2, ra = (bounds.x1 - bounds.x0) / 2 + 300, rb = (bounds.z1 - bounds.z0) / 2 + 300;
  const hullShape = mergeGeometries([new THREE.SphereGeometry(1, 12, 8).scale(3.2, 0.7, 1.2), new THREE.BoxGeometry(1.6, 1.4, 0.2).translate(-2.4, 0.9, 0), new THREE.BoxGeometry(2.6, 0.12, 4).translate(-0.4, -0.1, 0)], false)!;
  const NC = full ? 16 : 8, craft = new THREE.InstancedMesh(hullShape, tn('#ffffff'), NC), craftHg = outlineHull([hullShape]), craftHull = craftHg ? new THREE.InstancedMesh(craftHg.geometry, outlineMaterial, NC) : null;
  { const col = new THREE.Color(); for (let i = 0; i < NC; i++) craft.setColorAt(i, col.set(BRANDS[TEAM_IDS[i % TEAM_IDS.length]].c1)); }
  craft.frustumCulled = false; scene.add(craft); if (craftHull) { craftHull.frustumCulled = false; craftHull.renderOrder = -1; scene.add(craftHull); }
  const lane = Array.from({ length: NC }, (_, i) => ({ k: i % 2 ? 1.0 : 1.35, dir: i % 2 ? 1 : -1, ph: (i / NC) * 6.283 * 2 + r(), y: 55 + (i % 4) * 14, sp: 0.018 + (i % 3) * 0.004 }));
  const ship = new THREE.Group(); scene.add(ship);
  if (full) {
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12).scale(34, 9, 9), tn('#f6f0e2')); body.add(outlineHull([body.geometry])!); ship.add(body);
    for (const s of [-1, 1]) { const ban = new THREE.Mesh(new THREE.PlaneGeometry(36, 8), brandMaterial(BRANDS.aurelia, 1024, 230)); ban.position.set(0, 0, s * 9.1); ban.rotation.y = s > 0 ? 0 : Math.PI; ship.add(ban); }
    const fin = new THREE.Mesh(new THREE.BoxGeometry(8, 0.5, 14), tn(PALETTE.ember)); fin.position.set(-30, 0, 0); ship.add(fin); const fin2 = new THREE.Mesh(new THREE.BoxGeometry(8, 14, 0.5), tn(PALETTE.ember)); fin2.position.set(-30, 0, 0); ship.add(fin2);
  } else ship.visible = false;

  // ---- landmark: the Kestrel Spire, a three-legged tower carrying a glazed eyrie, sponsor ring and swept wings ----
  if (full) {
    root.updateMatrixWorld(true);
    const tooClose = (x: number, z: number) => { const w = root.localToWorld(new THREE.Vector3(x, 0, z)), q = project(t, w.x, w.z).sample; return Math.hypot(w.x - q.x, w.z - q.z) < 130; };
    const spot = [[-190, 430], [-230, 330], [200, 520], [-260, 560], [260, 300], [-300, 120]].find(([x, z]) => !tooClose(x, z));
    if (spot) {
      const wp = root.localToWorld(new THREE.Vector3(spot[0], 0, spot[1])), lm = new THREE.Group(); lm.position.set(spot[0], landY(wp.x, wp.z) - root.position.y, spot[1]); root.add(lm);
      const legTop = 88, base = 24, steel = tn('#e9e2d2'), dark = M.dark;
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + 0.5, bx = Math.sin(a) * base, bz = Math.cos(a) * base, tx = Math.sin(a) * 5, tz = Math.cos(a) * 5, len = Math.hypot(bx - tx, legTop, bz - tz);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 2.2, len, 6).rotateX(Math.PI / 2), steel); leg.position.set((bx + tx) / 2, legTop / 2, (bz + tz) / 2); leg.userData.noOutline = true;
        leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(tx - bx, legTop, tz - bz).normalize()); lm.add(leg);
      }
      for (const [r0, h, y, m] of [[15, 1.0, 90, dark], [12.4, 4.4, 87, glassDark], [13.5, 1.4, 84.2, steel], [9, 0.9, 92.5, steel]] as [number, number, number, THREE.Material][]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(r0, r0 * (m === steel ? 0.8 : 1), h, 20), m); d.position.y = y; lm.add(d); }
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.3, 44, 8), steel); mast.position.y = 112; lm.add(mast);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff6b3d' })); beacon.position.y = 135; lm.add(beacon);
      for (const sgn of [-1, 1]) { const wing = new THREE.Mesh(new THREE.BoxGeometry(30, 0.8, 7), sgn > 0 ? M.white : tn(PALETTE.ember)); wing.position.set(sgn * 15, 104 + 5, 0); wing.rotation.set(0, sgn * 0.35, sgn * -0.45); lm.add(wing); }
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; plane(lm, brandMaterial(BRANDS.aurelia, 1024, 230), 16, 3.6, Math.sin(a) * 15.2, 90, Math.cos(a) * 15.2, a); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(15.2, 0.35, 6, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb347' })); ring.position.y = 88.2; lm.add(ring);
      bake(lm, new Set(), { outline: false });
    }
  }

  const crewDm = new THREE.Object3D();
  return {
    gantries, crowds,
    /** Everything that moves here is a pure function of the race clock `time`. */
    update(time: number, info?: BoardInfo) {
      U.uTime.value = time;
      for (const l of ledMats) { l.tex.offset.y = (Math.floor((time + l.phase * 2.2) / 5) % leds.frames) / leds.frames; }
      if (info && time - boardAt > 0.5) { const key = info.lap + info.rows.join('|'); boardAt = time; if (key !== boardKey) { boardKey = key; drawBoard(info); } }
      for (let i = 0; i < NC; i++) {
        const l = lane[i], a = l.ph + time * l.sp * l.dir, px = cx + Math.cos(a) * ra * l.k, pz = cz + Math.sin(a) * rb * l.k, tx = -Math.sin(a) * l.dir * ra, tz = Math.cos(a) * l.dir * rb;
        dm.position.set(px, l.y + Math.sin(time * 0.7 + i) * 1.2, pz); dm.rotation.set(0, Math.atan2(-tz, tx), Math.sin(time * 0.9 + i * 2) * 0.05); dm.scale.setScalar(1.3 + (i % 3) * 0.3); dm.updateMatrix(); craft.setMatrixAt(i, dm.matrix); craftHull?.setMatrixAt(i, dm.matrix);
      }
      craft.instanceMatrix.needsUpdate = true; if (craftHull) craftHull.instanceMatrix.needsUpdate = true;
      { const a = time * 0.006 + 1, rr = 0.8; ship.position.set(cx + Math.cos(a) * ra * rr, 120 + Math.sin(time * 0.2) * 3, cz + Math.sin(a) * rb * rr); ship.rotation.y = -a - Math.PI / 2 + 0.0; }
      if (crewMesh) {
        crew.forEach((c, i) => { crewDm.position.set(c.x, 0.03, c.z); crewDm.rotation.set(0, Math.sin(time * 0.5 + i * 1.7) * 0.9, Math.sin(time * 1.3 + i) * 0.04); crewDm.scale.set(1, 1 + Math.sin(time * 1.1 + i * 2.3) * 0.035, 1); crewDm.updateMatrix(); crewMesh!.setMatrixAt(i, crewDm.matrix); crewHull?.setMatrixAt(i, crewDm.matrix); });
        crewMesh.instanceMatrix.needsUpdate = true; if (crewHull) crewHull.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
