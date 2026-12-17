import * as THREE from 'three';
import { arch, bake } from './toon.ts';
import { canvas, rng } from './kit.ts';
import { createMechanic } from './figure.ts';
import { blink } from './life.ts';
import { buildItem } from './furniture.ts';
import { FLAT, ITEMS } from '../home/flat.ts';
import { footprint, pose, type Layout } from '../home/slots.ts';
import { heading, walk, type Box } from '../home/walk.ts';
import type { Look } from './mechanic.ts';

/**
 * The player's home: a diorama like the workshop (cutaway, back and right walls standing, seen from the front left) that the player walks around with WASD. The camera is a long lens like
 * the workshop's but much closer and follows the avatar, clamped so it never shows past the edge of the floor. Furniture comes from the slot layout (src/home/slots.ts).
 *
 * STAND-IN: the avatar is the workshop's procedural figure in plain clothes. It is replaced by the real character and animations later; the controls, collision and camera stay.
 */
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const AZ = Math.atan2(-0.68, 0.95), ELEV = 0.52, FOV = 22, R = 0.28, WALK = 2.3, ACCEL = 14;
const PLAYER_LOOK: Look = { skin: '#c68a63', shade: '#a56b49', suit: '#3f6f9a', suitD: '#2b3d58', hi: '#c9ced8', hair: '#2a1f1a', hairD: '#4a3a46', hairHi: '#c9ced8', iris: '#3a2a20' };

export function createHome(scene: THREE.Scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const room = new THREE.Group(); root.add(room); const r = rng(5);
  const F = FLAT.room, W = F.x1 - F.x0, D = F.z1 - F.z0, cx = (F.x0 + F.x1) / 2, cz = (F.z0 + F.z1) / 2, HT = 3.0, P = FLAT.partition;
  const tile = (draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => { const t = canvas(512, 512, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const floorTex = tile((c, w, h) => { c.fillStyle = '#c29862'; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(60,30,10,.08)'; c.fillRect(0, i * 64, w, 64); c.fillStyle = 'rgba(60,30,10,.35)'; c.fillRect(0, i * 64, w, 3); for (let k = 0; k < 3; k++) c.fillRect(r() * w, i * 64, 3, 64); } });
  const wallTex = tile((c, w, h) => { c.fillStyle = '#eadfc8'; c.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '120,96,60'},${0.03 + r() * 0.04})`; c.fillRect(r() * w, r() * h, 3 + r() * 8, 2); } });
  const M = { floor: arch({ map: floorTex, color: '#ffffff', spec: 0.05 }), wall: arch({ map: wallTex, color: '#ffffff', spec: 0 }), wallR: arch({ color: '#d7c3a0', spec: 0 }), trim: arch({ color: '#f2a900', spec: 0.4 }), skirt: arch({ color: '#6e4a2a', spec: 0.1 }), plinth: arch({ color: '#3b4152', spec: 0.2 }), glass: new THREE.MeshToonMaterial({ color: '#9fd6ff', transparent: true, opacity: 0.35 }), frame: arch({ color: '#59647a', spec: 0.5 }) };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, uv = false) => {
    const g = new THREE.BoxGeometry(w, h, d); if (uv) { const a = g.attributes.uv, sx = Math.max(w, d) / 2.2, sy = h / 2.2; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * sx, a.getY(i) * sy); }
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; room.add(o); return o;
  };
  // ---- floor, plinth
  floorTex.repeat.set(1, 1); const fl = box(W, 0.4, D, M.floor, cx, -0.2, cz); { const a = (fl.geometry as THREE.BoxGeometry).attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * W / 1.5, a.getY(i) * D / 1.5); }
  box(W + 0.3, 0.5, D + 0.3, M.plinth, cx, -0.65, cz); box(W + 0.34, 0.07, D + 0.34, M.trim, cx, -0.4, cz);
  // ---- back wall (z = F.z0) with a window over the first two slots, right wall (x = F.x1)
  const WX0 = -3.8, WX1 = -2.2, WY0 = 1.2, WY1 = 2.6, wz = F.z0 - 0.15;
  box(WX0 - F.x0 + 0.15, HT, 0.3, M.wall, (F.x0 - 0.15 + WX0) / 2, HT / 2, wz, true); box(F.x1 + 0.3 - WX1, HT, 0.3, M.wall, (WX1 + F.x1 + 0.3) / 2, HT / 2, wz, true);
  box(WX1 - WX0, WY0, 0.3, M.wall, (WX0 + WX1) / 2, WY0 / 2, wz, true); box(WX1 - WX0, HT - WY1, 0.3, M.wall, (WX0 + WX1) / 2, WY1 + (HT - WY1) / 2, wz, true);
  const gl = box(WX1 - WX0, WY1 - WY0, 0.05, M.glass, (WX0 + WX1) / 2, (WY0 + WY1) / 2, wz); gl.castShadow = false;
  box(0.06, WY1 - WY0, 0.1, M.frame, (WX0 + WX1) / 2, (WY0 + WY1) / 2, wz + 0.02); box(WX1 - WX0 + 0.2, 0.07, 0.38, M.frame, (WX0 + WX1) / 2, WY0, wz + 0.04);
  box(0.3, HT, D + 0.3, M.wallR, F.x1 + 0.15, HT / 2, cz - 0.0);
  box(W + 0.6, 0.12, 0.4, M.trim, cx + 0.15, HT + 0.06, wz); box(0.4, 0.12, D + 0.3, M.trim, F.x1 + 0.15, HT + 0.06, cz);
  box(W, 0.12, 0.05, M.skirt, cx, 0.06, F.z0 + 0.03); box(0.05, 0.12, D, M.skirt, F.x1 - 0.03, 0.06, cz);
  // the sky and skyline seen through the window
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvas(512, 340, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#6bb8ff'); g.addColorStop(0.6, '#ffd9a0'); g.addColorStop(1, '#f3b27a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let x = 0, k = 0; x < w; k++) { const bw = 30 + r() * 50, bh = 50 + r() * 130; c.fillStyle = `rgba(${90 + k % 3 * 20},${70 + k % 4 * 12},${110},.85)`; c.fillRect(x, h - bh, bw, bh); x += bw + 4; }
  }) })); sky.position.set((WX0 + WX1) / 2, 1.9, wz - 2.4); room.add(sky);
  // ---- the partition: low (a half wall with a doorway) so the camera still sees the bedroom
  const [d0, d1] = P.door; const seg = (z0: number, z1: number) => { if (z1 - z0 > 0.01) box(P.t, P.h, z1 - z0, M.wallR, P.x + P.t / 2, P.h / 2, (z0 + z1) / 2); };
  seg(F.z0, d0); seg(d1, F.z1); box(P.t + 0.06, 0.06, F.z1 - d1, M.trim, P.x + P.t / 2, P.h + 0.03, (d1 + F.z1) / 2); box(P.t + 0.06, 0.06, d0 - F.z0, M.trim, P.x + P.t / 2, P.h + 0.03, (F.z0 + d0) / 2);
  // ---- furniture from the layout
  const blocks: Box[] = [{ x0: P.x, x1: P.x + P.t, z0: F.z0, z1: d0 }, { x0: P.x, x1: P.x + P.t, z0: d1, z1: F.z1 }];
  const furnish = (layout: Layout) => {
    layout.forEach((p, i) => {
      const run = FLAT.runs.find((q) => q.id === p.run)!, def = ITEMS.find((q) => q.id === p.item)!, g = buildItem(p.item, p.at + i), s = pose(run, p.at, def);
      g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw; room.add(g); if (def.layer === 'floor') blocks.push(footprint(run, p.at, def));
    });
  };
  furnish(FLAT.layout);
  bake(room, new Set());

  // ---- the avatar
  const fig = createMechanic({ look: PLAYER_LOOK, short: true }); root.add(fig.group);
  const me = { x: FLAT.spawn.x, z: FLAT.spawn.z, yaw: FLAT.spawn.yaw, vx: 0, vz: 0, phase: 0, speed: 0, t: 0 }, cam = { x: me.x, z: me.z };
  const reset = () => { Object.assign(me, { x: FLAT.spawn.x, z: FLAT.spawn.z, yaw: FLAT.spawn.yaw, vx: 0, vz: 0, speed: 0 }); cam.x = me.x; cam.z = me.z; };
  const clampCam = (asp: number) => { const mx = Math.max(0, (W - 6.5 * Math.min(1, asp / 1.6)) / 2), mz = Math.max(0, (D - 3.4) / 2); return { x: cx + Math.max(-mx, Math.min(mx, me.x - cx)), z: cz + Math.max(-mz, Math.min(mz, me.z - cz)) }; };
  let asp = 1.6;
  return {
    root, reset, blocks, runs: FLAT.runs,
    show(on: boolean) { root.visible = on; if (on) reset(); },
    pos: () => ({ x: me.x, z: me.z, yaw: me.yaw }),
    /** test hook: put the avatar somewhere (still collides on the next step) */
    tp(x: number, z: number) { me.x = x; me.z = z; cam.x = x; cam.z = z; },
    /** advance by dt seconds; `ix`/`iz` is the held direction on the screen (D/A and W/S) */
    update(dt: number, ix: number, iz: number) {
      me.t += dt; const want = heading(ix, iz, AZ), mag = Math.min(1, Math.hypot(ix, iz)), k = Math.min(1, dt * ACCEL);
      me.vx += (want.x * WALK * mag - me.vx) * k; me.vz += (want.z * WALK * mag - me.vz) * k;
      const before = { x: me.x, z: me.z }, p = walk(before, me.vx * dt, me.vz * dt, R, F, blocks); me.x = p.x; me.z = p.z;
      const step = Math.hypot(me.x - before.x, me.z - before.z); me.speed = step / Math.max(dt, 1e-3); me.phase += step * 5.2;
      if (me.speed > 0.15) { let dy = Math.atan2(me.vx, me.vz) - me.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); me.yaw += dy * Math.min(1, dt * 10); }
      fig.group.position.set(me.x, 0, me.z); fig.group.rotation.y = me.yaw;
      fig.animate({ t: me.t, dt, seed: 3, speed: me.speed > 0.15 ? me.speed : 0, phase: me.phase, lean: me.speed > 0.15 ? 0.06 : 0, armL: { kind: 'rest' }, armR: { kind: 'rest' }, look: null, mood: 'focused', blink: blink(me.t, 3), gesture: null });
      const c = clampCam(asp), kc = Math.min(1, dt * 4); cam.x += (c.x - cam.x) * kc; cam.z += (c.z - cam.z) * kc;
    },
    /** the close, fixed-angle camera that follows the avatar */
    frame(camera: THREE.PerspectiveCamera, w: number, h: number) {
      asp = w / h; const d = 14 * Math.max(1, 1.62 / asp), tx = cam.x, ty = 0.9, tz = cam.z;
      camera.fov = FOV; camera.aspect = asp; camera.near = 2; camera.far = 120;
      camera.position.set(tx + Math.sin(AZ) * Math.cos(ELEV) * d, ty + Math.sin(ELEV) * d, tz + Math.cos(AZ) * Math.cos(ELEV) * d); camera.lookAt(tx, ty, tz); camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    },
    shadowHalf: 8, head: () => v3(me.x, 1.7, me.z),
  };
}
export type Home = ReturnType<typeof createHome>;
