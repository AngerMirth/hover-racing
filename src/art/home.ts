import * as THREE from 'three';
import { arch, bake } from './toon.ts';
import { canvas, rng } from './kit.ts';
import { createMechanic } from './figure.ts';
import { blink } from './life.ts';
import { buildItem } from './furniture.ts';
import { FLOORS, WALLS, def, type ItemDef } from '../home/catalogue.ts';
import { GRID, blockers, cellRect, cellsOf, defaultHome, pose, wallPose, type Hung, type HomeSave, type Placed } from '../home/grid.ts';
import { heading, walk, type Box } from '../home/walk.ts';
import type { Look } from './mechanic.ts';

/**
 * The player's home: a diorama like the workshop (cutaway, back and right walls standing, seen from the front left) that the player walks around with WASD. The camera is a long lens like
 * the workshop's but much closer and follows the avatar, clamped so it never shows past the edge of the floor. In decorating mode it pulls back to show the whole flat.
 * The room is rebuilt from a layout (src/home/grid.ts) whenever it changes: that is a few milliseconds of merging, done only when the player commits an edit.
 *
 * STAND-IN: the avatar is the workshop's procedural figure in plain clothes. It is replaced by the real character and animations later; the controls, collision and camera stay.
 */
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const AZ = Math.atan2(-0.68, 0.95), ELEV = 0.52, FOV = 22, R = 0.28, WALK = 2.3, ACCEL = 14;
const PLAYER_LOOK: Look = { skin: '#c68a63', shade: '#a56b49', suit: '#3f6f9a', suitD: '#2b3d58', hi: '#c9ced8', hair: '#2a1f1a', hairD: '#4a3a46', hairHi: '#c9ced8', iris: '#3a2a20' };
const ROOM: Box = { x0: GRID.X0, x1: GRID.X0 + GRID.COLS, z0: GRID.Z0, z1: GRID.Z0 + GRID.ROWS };
const SPAWN = { x: -1.2, z: 1.6, yaw: 0.6 };
const mul = (hex: string, k: number) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
export interface Target { kind: 'floor' | 'wall'; index: number }

export function createHome(scene: THREE.Scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const room = new THREE.Group(), rugs = new THREE.Group(), marks = new THREE.Group(); root.add(room, rugs, marks);
  const F = ROOM, W = GRID.COLS, D = GRID.ROWS, cx = (F.x0 + F.x1) / 2, cz = (F.z0 + F.z1) / 2, HT = GRID.wallH, PX = GRID.X0 + GRID.split;
  const tile = (draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => { const t = canvas(512, 512, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const texCache = new Map<string, THREE.Texture>();
  const cached = (k: string, mk: () => THREE.Texture) => { let t = texCache.get(k); if (!t) texCache.set(k, t = mk()); return t; };
  const floorTex = (id: string) => cached('f' + id, () => { const s = FLOORS.find((f) => f.id === id) ?? FLOORS[0], r = rng(11 + id.length);
    return tile((c, w, h) => {
      c.fillStyle = s.c1; c.fillRect(0, 0, w, h);
      if (id === 'grey') { for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '20,24,34'},${0.03 + r() * 0.06})`; c.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 4); } c.fillStyle = 'rgba(20,24,34,.25)'; c.fillRect(0, 0, w, 3); c.fillRect(0, 0, 3, h); }
      else if (id === 'slate') { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + r() * 0.07})`; c.fillRect(i * 128, j * 128, 128, 128); } c.fillStyle = s.c2; for (let i = 0; i < 4; i++) { c.fillRect(i * 128, 0, 4, h); c.fillRect(0, i * 128, w, 4); } }
      else for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(60,30,10,.08)'; c.fillRect(0, i * 64, w, 64); c.fillStyle = s.c2 + '59'; c.fillRect(0, i * 64, w, 3); for (let k = 0; k < 3; k++) c.fillRect(r() * w, i * 64, 3, 64); }
    }); });
  const wallTex = (id: string) => cached('w' + id, () => { const s = WALLS.find((f) => f.id === id) ?? WALLS[0], r = rng(3); return tile((c, w, h) => { c.fillStyle = s.c; c.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '90,70,40'},${0.03 + r() * 0.04})`; c.fillRect(r() * w, r() * h, 3 + r() * 8, 2); } }); });
  const trim = arch({ color: '#f2a900', spec: 0.4 }), skirt = arch({ color: '#6e4a2a', spec: 0.1 }), plinth = arch({ color: '#3b4152', spec: 0.2 }), glass = new THREE.MeshToonMaterial({ color: '#9fd6ff', transparent: true, opacity: 0.35 }), frame = arch({ color: '#59647a', spec: 0.5 });
  const skyTex = canvas(512, 340, (c, w, h) => { const r = rng(5), g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#6bb8ff'); g.addColorStop(0.6, '#ffd9a0'); g.addColorStop(1, '#f3b27a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let x = 0, k = 0; x < w; k++) { const bw = 30 + r() * 50, bh = 50 + r() * 130; c.fillStyle = `rgba(${90 + k % 3 * 20},${70 + k % 4 * 12},${110},.85)`; c.fillRect(x, h - bh, bw, bh); x += bw + 4; } });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.5), new THREE.MeshBasicMaterial({ toneMapped: false, map: skyTex }));

  let layout: HomeSave = defaultHome(), blocks: Box[] = blockers(layout), picks: { box: THREE.Box3; at: Target }[] = [];
  const clearGroup = (g: THREE.Group) => { for (const c of [...g.children]) { c.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); }); g.remove(c); } };
  /** (re)build the room shell and everything in it from the layout */
  function build(l: HomeSave) {
    layout = l; blocks = blockers(l); picks = []; clearGroup(room); clearGroup(rugs);
    const fs = FLOORS[l.style.floor] ?? FLOORS[0], ws = WALLS[l.style.wall] ?? WALLS[0], ft = floorTex(fs.id), wt = wallTex(ws.id);
    const M = { floor: arch({ map: ft, color: '#ffffff', spec: 0.05 }), wall: arch({ map: wt, color: '#ffffff', spec: 0 }), wallR: arch({ color: mul(ws.c, 0.86), spec: 0 }) };
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, uv = false) => {
      const g = new THREE.BoxGeometry(w, h, d); if (uv) { const a = g.attributes.uv, sx = Math.max(w, d) / 2.2, sy = h / 2.2; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * sx, a.getY(i) * sy); }
      const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; room.add(o); return o;
    };
    const fl = box(W, 0.4, D, M.floor, cx, -0.2, cz); { const a = (fl.geometry as THREE.BoxGeometry).attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * W / 1.5, a.getY(i) * D / 1.5); }
    box(W + 0.3, 0.5, D + 0.3, plinth, cx, -0.65, cz); box(W + 0.34, 0.07, D + 0.34, trim, cx, -0.4, cz);
    // back wall (z = F.z0) with a window over the first two slots, right wall (x = F.x1)
    const WX0 = -3.8, WX1 = -2.2, WY0 = 1.2, WY1 = 2.6, wz = F.z0 - 0.15;
    box(WX0 - F.x0 + 0.15, HT, 0.3, M.wall, (F.x0 - 0.15 + WX0) / 2, HT / 2, wz, true); box(F.x1 + 0.3 - WX1, HT, 0.3, M.wall, (WX1 + F.x1 + 0.3) / 2, HT / 2, wz, true);
    box(WX1 - WX0, WY0, 0.3, M.wall, (WX0 + WX1) / 2, WY0 / 2, wz, true); box(WX1 - WX0, HT - WY1, 0.3, M.wall, (WX0 + WX1) / 2, WY1 + (HT - WY1) / 2, wz, true);
    const gl = box(WX1 - WX0, WY1 - WY0, 0.05, glass, (WX0 + WX1) / 2, (WY0 + WY1) / 2, wz); gl.castShadow = false;
    box(0.06, WY1 - WY0, 0.1, frame, (WX0 + WX1) / 2, (WY0 + WY1) / 2, wz + 0.02); box(WX1 - WX0 + 0.2, 0.07, 0.38, frame, (WX0 + WX1) / 2, WY0, wz + 0.04);
    box(0.3, HT, D + 0.3, M.wallR, F.x1 + 0.15, HT / 2, cz);
    box(W + 0.6, 0.12, 0.4, trim, cx + 0.15, HT + 0.06, wz); box(0.4, 0.12, D + 0.3, trim, F.x1 + 0.15, HT + 0.06, cz);
    box(W, 0.12, 0.05, skirt, cx, 0.06, F.z0 + 0.03); box(0.05, 0.12, D, skirt, F.x1 - 0.03, 0.06, cz);
    sky.position.set((WX0 + WX1) / 2, 1.9, wz - 0.1); room.add(sky);
    // the partition: a low half wall between the living area and the bedroom, open at the front
    const P = { t: 0.2, h: GRID.partitionH, z1: GRID.Z0 + GRID.splitRows };
    box(P.t, P.h, P.z1 - F.z0, M.wallR, PX, P.h / 2, (F.z0 + P.z1) / 2); box(P.t + 0.06, 0.06, P.z1 - F.z0, trim, PX, P.h + 0.03, (F.z0 + P.z1) / 2);
    // furniture
    l.floor.forEach((p, n) => {
      const d = def(p.id); if (!d) return; const g = buildItem(p.id, p.colour, n * 7 + p.i * 3 + p.j), s = pose(d, p); g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw;
      (d.layer === 'rug' ? rugs : room).add(g); g.updateMatrixWorld(true); picks.push({ box: new THREE.Box3().setFromObject(g), at: { kind: 'floor', index: n } });
    });
    l.wall.forEach((h, n) => {
      const d = def(h.id); if (!d) return; const g = buildItem(h.id, h.colour, n * 5 + h.at), s = wallPose(d, h); g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw;
      room.add(g); g.updateMatrixWorld(true); picks.push({ box: new THREE.Box3().setFromObject(g).expandByScalar(0.02), at: { kind: 'wall', index: n } });
    });
    bake(room, new Set()); bake(rugs, new Set(), { outline: false });
  }
  build(layout);

  // ---- the avatar
  const fig = createMechanic({ look: PLAYER_LOOK, short: true }); root.add(fig.group);
  const me = { x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw, vx: 0, vz: 0, phase: 0, speed: 0, t: 0 }, cam = { x: me.x, z: me.z };
  const hits = (x: number, z: number) => blocks.some((b) => { const px = Math.max(b.x0, Math.min(x, b.x1)), pz = Math.max(b.z0, Math.min(z, b.z1)); return (x - px) ** 2 + (z - pz) ** 2 < (R - 0.01) ** 2; });
  /** the nearest spot on a half-metre grid where the avatar is clear of furniture */
  const clearSpot = (x: number, z: number) => { if (!hits(x, z)) return { x, z }; let best: { x: number; z: number } | null = null, bd = 1e9; for (let a = F.x0 + R; a <= F.x1 - R; a += 0.25) for (let b = F.z0 + R; b <= F.z1 - R; b += 0.25) { const d = (a - x) ** 2 + (b - z) ** 2; if (d < bd && !hits(a, b)) { bd = d; best = { x: a, z: b }; } } return best ?? { x: SPAWN.x, z: SPAWN.z }; };
  const reset = () => { const s = clearSpot(SPAWN.x, SPAWN.z); Object.assign(me, { x: s.x, z: s.z, yaw: SPAWN.yaw, vx: 0, vz: 0, speed: 0 }); cam.x = me.x; cam.z = me.z; };
  let asp = 1.6, view = 0, viewTo = 0;   // view: 0 follows the avatar, 1 shows the whole flat for decorating
  const clampCam = () => { const mx = Math.max(0, (W - 6.5 * Math.min(1, asp / 1.6)) / 2), mz = Math.max(0, (D - 3.4) / 2); return { x: cx + Math.max(-mx, Math.min(mx, me.x - cx)), z: cz + Math.max(-mz, Math.min(mz, me.z - cz)) }; };

  // ---- decorating helpers: the ghost under the cursor and the highlight on the selection
  const ghostMat = (ok: boolean) => new THREE.MeshLambertMaterial({ color: ok ? '#7dffa8' : '#ff6a5a', emissive: ok ? '#1c6b3a' : '#7a1c12', transparent: true, opacity: 0.7, depthWrite: false });
  const okMat = ghostMat(true), badMat = ghostMat(false), selMat = new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
  const quad = (r: { x0: number; x1: number; z0: number; z1: number }, m: THREE.Material, y = 0.045) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0 - 0.06, r.z1 - r.z0 - 0.06), m); q.rotation.x = -Math.PI / 2; q.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2); q.renderOrder = 5; return q; };
  const wallQuad = (d: ItemDef, h: Hung, m: THREE.Material) => { const s = wallPose(d, h), q = new THREE.Mesh(new THREE.PlaneGeometry((d.w ?? 1) - 0.06, 1.3), m); q.position.set(s.x, 1.55, s.z); q.rotation.y = s.yaw; q.translateZ(0.07); q.renderOrder = 5; return q; };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const rayAt = (camera: THREE.Camera, nx: number, ny: number) => { ndc.set(nx, ny); ray.setFromCamera(ndc, camera); return ray.ray; };

  return {
    root, reset, get blocks() { return blocks; }, get layout() { return layout; },
    /** rebuild the room from a layout and keep the avatar out of the furniture */
    apply(l: HomeSave) { build(l); const s = clearSpot(me.x, me.z); me.x = s.x; me.z = s.z; },
    show(on: boolean) { root.visible = on; if (!on) { marks.clear(); viewTo = view = 0; } if (on) reset(); },
    pos: () => ({ x: me.x, z: me.z, yaw: me.yaw }),
    /** test hook: put the avatar somewhere (still collides on the next step) */
    tp(x: number, z: number) { me.x = x; me.z = z; cam.x = x; cam.z = z; },
    /** advance by dt seconds; `ix`/`iz` is the held direction on the screen (D/A and W/S) */
    update(dt: number, ix: number, iz: number) {
      me.t += dt; view += (viewTo - view) * Math.min(1, dt * 5); if (Math.abs(viewTo - view) < 0.002) view = viewTo;
      if (viewTo) { ix = 0; iz = 0; }
      const want = heading(ix, iz, AZ), mag = Math.min(1, Math.hypot(ix, iz)), k = Math.min(1, dt * ACCEL);
      me.vx += (want.x * WALK * mag - me.vx) * k; me.vz += (want.z * WALK * mag - me.vz) * k;
      const before = { x: me.x, z: me.z }, p = walk(before, me.vx * dt, me.vz * dt, R, F, blocks); me.x = p.x; me.z = p.z;
      const step = Math.hypot(me.x - before.x, me.z - before.z); me.speed = step / Math.max(dt, 1e-3); me.phase += step * 5.2;
      if (me.speed > 0.15) { let dy = Math.atan2(me.vx, me.vz) - me.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); me.yaw += dy * Math.min(1, dt * 10); }
      fig.group.position.set(me.x, 0, me.z); fig.group.rotation.y = me.yaw;
      fig.animate({ t: me.t, dt, seed: 3, speed: me.speed > 0.15 ? me.speed : 0, phase: me.phase, lean: me.speed > 0.15 ? 0.06 : 0, armL: { kind: 'rest' }, armR: { kind: 'rest' }, look: null, mood: 'focused', blink: blink(me.t, 3), gesture: null });
      const c = clampCam(), kc = Math.min(1, dt * 4); cam.x += (c.x - cam.x) * kc; cam.z += (c.z - cam.z) * kc;
    },
    /** the close, fixed-angle camera that follows the avatar; `side` is the width in pixels of a panel covering the right edge while decorating */
    frame(camera: THREE.PerspectiveCamera, w: number, h: number, side = 0) {
      asp = w / h; const e = view * view * (3 - 2 * view), usable = Math.max(0.5, (w - side * e) / h);
      const near = 14 * Math.max(1, 1.62 / asp), far = 19.5 * Math.max(1, 1.72 / usable), d = near + (far - near) * e, tx = cam.x + (cx - cam.x) * e, ty = 0.9, tz = cam.z + (cz - cam.z) * e;
      camera.fov = FOV; camera.aspect = asp; camera.near = 2; camera.far = 140;
      camera.position.set(tx + Math.sin(AZ) * Math.cos(ELEV) * d, ty + Math.sin(ELEV) * d, tz + Math.cos(AZ) * Math.cos(ELEV) * d); camera.lookAt(tx, ty, tz);
      if (side * e > 0.5) camera.setViewOffset(w, h, side * e / 2, 0, w, h); else camera.clearViewOffset();
      camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    },
    shadowHalf: 8, head: () => v3(me.x, 1.7, me.z),
    // ---- decorating
    decorating: () => viewTo === 1, setDecorating(on: boolean) { viewTo = on ? 1 : 0; if (!on) marks.clear(); },
    /** the floor cell under a point on the screen (nx, ny in -1..1), or null */
    cellAt(camera: THREE.Camera, nx: number, ny: number) { const r = rayAt(camera, nx, ny); if (Math.abs(r.direction.y) < 1e-6) return null; const t = -r.origin.y / r.direction.y; if (t < 0) return null; const x = r.origin.x + r.direction.x * t, z = r.origin.z + r.direction.z * t, i = Math.floor(x - GRID.X0), j = Math.floor(z - GRID.Z0); return i >= 0 && j >= 0 && i < W && j < D ? { i, j, fx: x - GRID.X0, fz: z - GRID.Z0 } : null; },
    /** the wall slot (run and fractional position along it) under a point on the screen: the back wall z = Z0, or the right wall x = X0 + W, whichever the ray reaches inside the room first */
    wallAt(camera: THREE.Camera, nx: number, ny: number) {
      const r = rayAt(camera, nx, ny);
      let out: { run: 'back' | 'right'; at: number } | null = null, bt = 1e9;
      if (Math.abs(r.direction.z) > 1e-6) { const t = (GRID.Z0 - r.origin.z) / r.direction.z, x = r.origin.x + r.direction.x * t, y = r.origin.y + r.direction.y * t; if (t > 0 && x >= F.x0 && x <= F.x1 && y > 0.2 && y < HT && t < bt) { bt = t; out = { run: 'back', at: x - GRID.X0 }; } }
      if (Math.abs(r.direction.x) > 1e-6) { const t = (F.x1 - r.origin.x) / r.direction.x, z = r.origin.z + r.direction.z * t, y = r.origin.y + r.direction.y * t; if (t > 0 && z >= F.z0 && z <= F.z1 && y > 0.2 && y < HT && t < bt) { bt = t; out = { run: 'right', at: z - GRID.Z0 }; } }
      return out;
    },
    /** the nearest placed thing the ray hits (furniture by its bounding box), for selecting */
    pickAt(camera: THREE.Camera, nx: number, ny: number): Target | null {
      const r = rayAt(camera, nx, ny); let best: Target | null = null, bt = 1e9; const p = v3();
      for (const q of picks) { if (r.intersectBox(q.box, p)) { const t = p.distanceTo(r.origin); if (t < bt) { bt = t; best = q.at; } } }
      return best;
    },
    /** show a translucent copy of an item where it would go (green when it fits, red when not), plus its footprint; null clears it */
    ghost(spec: { floor?: Placed; wall?: Hung } | null, ok: boolean) {
      clearGroup(marks); if (!spec) return;
      const m = ok ? okMat : badMat;
      if (spec.floor) { const d = def(spec.floor.id); if (!d) return; for (const [i, j] of cellsOf(d, spec.floor)) marks.add(quad(cellRect(i, j), m));
        const g = buildItem(spec.floor.id, spec.floor.colour, 1), s = pose(d, spec.floor); g.position.set(s.x, d.layer === 'rug' ? 0.03 : 0.02, s.z); g.rotation.y = s.yaw; g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.material = m; me.castShadow = me.receiveShadow = false; me.renderOrder = 4; } }); marks.add(g); }
      if (spec.wall) { const d = def(spec.wall.id); if (!d) return; const g = buildItem(spec.wall.id, spec.wall.colour, 1), s = wallPose(d, spec.wall); g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw; g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.material = m; me.castShadow = me.receiveShadow = false; me.renderOrder = 4; } }); marks.add(g); marks.add(wallQuad(d, spec.wall, m)); }
    },
    /** outline the selected placement in yellow */
    select(t: Target | null) {
      clearGroup(marks); if (!t) return;
      if (t.kind === 'floor') { const p = layout.floor[t.index], d = p && def(p.id); if (p && d) for (const [i, j] of cellsOf(d, p)) marks.add(quad(cellRect(i, j), selMat)); }
      else { const h = layout.wall[t.index], d = h && def(h.id); if (h && d) marks.add(wallQuad(d, h, selMat)); }
    },
    /** is a spot clear for the avatar (used by tests) */
    clear: (x: number, z: number) => !hits(x, z),
  };
}
export type Home = ReturnType<typeof createHome>;
