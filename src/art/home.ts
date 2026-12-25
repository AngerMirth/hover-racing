import * as THREE from 'three';
import { arch, bake } from './toon.ts';
import { inked } from './fkit.ts';
import { canvas, rng } from './kit.ts';
import { createPerson } from './person.ts';
import { DEFAULT_LOOK, frameOf, type AvatarLook } from './people.ts';
import { blink, idleGesture } from './life.ts';
import { createActivity, type Activity, type Anim } from './habit.ts';
import { spots } from '../home/interact.ts';
import { buildItem } from './furniture.ts';
import { FLOORS, WALLS, def, type ItemDef } from '../home/catalogue.ts';
import { blockers, cellRect, cellsOf, defaultHome, pose, wallPose, type Hung, type HomeSave, type Placed } from '../home/grid.ts';
import { plan, type Part, type Plan } from '../home/plans.ts';
import { heading, walk, type Box } from '../home/walk.ts';
import { advancePhase } from './gait.ts';
import type { Look } from './mechanic.ts';

/**
 * The player's home: a diorama like the workshop (cutaway, back and right walls standing, seen from the front left) that the player walks around with WASD. The camera is a long lens like
 * the workshop's but much closer and follows the avatar, clamped so it never shows past the edge of the floor. In decorating mode it pulls back to show the whole home.
 * The room is rebuilt from a layout (src/home/grid.ts) on one of three plans (src/home/plans.ts) whenever it changes: a few milliseconds of merging, done only when the player commits an edit.
 *
 * STAND-IN: the avatar is the workshop's procedural figure in plain clothes. It is replaced by the real character and animations later; the controls, collision and camera stay.
 */
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const AZ = Math.atan2(-0.68, 0.95), ELEV = 0.52, FOV = 22, R = 0.28, WALK = 1.5, BRISK = 2.0, ACCEL = 14;
const PLAYER_LOOK: Look = { skin: '#c68a63', shade: '#a56b49', suit: '#3f6f9a', suitD: '#2b3d58', hi: '#c9ced8', hair: '#2a1f1a', hairD: '#4a3a46', hairHi: '#c9ced8', iris: '#3a2a20' };
const mul = (hex: string, k: number) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
export interface Target { kind: 'floor' | 'wall'; index: number }

export function createHome(scene: THREE.Scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const room = new THREE.Group(), rugs = new THREE.Group(), marks = new THREE.Group(); root.add(room, rugs, marks);
  let P: Plan = plan('starter'), F: Box = { x0: 0, x1: 0, z0: 0, z1: 0 }, W = 1, D = 1, cx = 0, cz = 0, HT = 3, scale = 1;
  const setPlan = (p: Plan) => { P = p; W = p.cols; D = p.rows; F = { x0: p.x0, x1: p.x0 + W, z0: p.z0, z1: p.z0 + D }; cx = (F.x0 + F.x1) / 2; cz = (F.z0 + F.z1) / 2; HT = p.wallH; scale = Math.max(W / 9, D / 6); };
  setPlan(P);
  const tile = (draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => { const t = canvas(512, 512, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const texCache = new Map<string, THREE.Texture>();
  const cached = (k: string, mk: () => THREE.Texture) => { let t = texCache.get(k); if (!t) texCache.set(k, t = mk()); return t; };
  const floorTex = (id: string) => cached('f' + id, () => { const s = FLOORS.find((f) => f.id === id) ?? FLOORS[0], r = rng(11 + id.length);
    return tile((c, w, h) => {
      c.fillStyle = s.c1; c.fillRect(0, 0, w, h);
      if (id === 'grey') { for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '20,24,34'},${0.03 + r() * 0.06})`; c.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 4); } c.fillStyle = 'rgba(20,24,34,.25)'; c.fillRect(0, 0, w, 3); c.fillRect(0, 0, 3, h); }
      else if (id === 'slate') { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + r() * 0.07})`; c.fillRect(i * 128, j * 128, 128, 128); } c.fillStyle = s.c2; for (let i = 0; i < 4; i++) { c.fillRect(i * 128, 0, 4, h); c.fillRect(0, i * 128, w, 4); } }
      else if (id === 'herring') {
        // zig-zag parquet: strips of boards slanting one way, then the other
        for (let k = 0; k < 16; k++) { c.save(); c.beginPath(); c.rect(k * 32, 0, 32, h); c.clip(); const s1 = k % 2 ? -1 : 1;
          for (let y = -64; y < h + 64; y += 16) { const t = r(); c.fillStyle = `rgba(${t < 0.5 ? '255,235,200' : '50,25,8'},${0.03 + r() * 0.07})`; c.beginPath(); c.moveTo(k * 32, y); c.lineTo(k * 32 + 32, y + 32 * s1); c.lineTo(k * 32 + 32, y + 32 * s1 + 16); c.lineTo(k * 32, y + 16); c.fill();
            c.strokeStyle = s.c2 + '3a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(k * 32, y); c.lineTo(k * 32 + 32, y + 32 * s1); c.stroke(); }
          c.restore(); c.fillStyle = s.c2 + '30'; c.fillRect(k * 32, 0, 2, h); }
      } else if (id === 'marble') {
        for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '120,125,140'},${0.05 + r() * 0.06})`; c.fillRect(i * 256, j * 256, 256, 256); }
        c.strokeStyle = s.c2; for (let v = 0; v < 14; v++) { c.globalAlpha = 0.12 + r() * 0.2; c.lineWidth = 1 + r() * 2; c.beginPath(); let x = r() * w, y = r() * h; c.moveTo(x, y); for (let q = 0; q < 4; q++) { const nx = x + (r() - 0.5) * 160, ny = y + (r() - 0.2) * 160; c.quadraticCurveTo(x + (r() - 0.5) * 100, y + (r() - 0.5) * 100, nx, ny); x = nx; y = ny; } c.stroke(); }
        c.globalAlpha = 1; c.fillStyle = s.c2 + '66'; c.fillRect(255, 0, 2, h); c.fillRect(0, 255, w, 2); c.fillRect(0, 0, 2, h); c.fillRect(0, 0, w, 2);
      } else if (id === 'checker') { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { c.fillStyle = s.c2; c.fillRect(i * 128, j * 128, 128, 128); } c.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 4; i++) { c.fillRect(i * 128, 0, 2, h); c.fillRect(0, i * 128, w, 2); } }
      else for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(60,30,10,.08)'; c.fillRect(0, i * 64, w, 64); c.fillStyle = s.c2 + '59'; c.fillRect(0, i * 64, w, 3); for (let k = 0; k < 3; k++) c.fillRect(r() * w, i * 64, 3, 64); }
    }); });
  const wallTex = (id: string) => cached('w' + id, () => { const s = WALLS.find((f) => f.id === id) ?? WALLS[0], r = rng(3); return tile((c, w, h) => {
    if (s.kind === 'brick') { c.fillStyle = '#cdc2b0'; c.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++) for (let x = 0; x < 5; x++) { const bx = x * 128 - (y % 2 ? 64 : 0), t = (r() - 0.5) * 0.22; c.fillStyle = mul(s.c, 1 + t); c.fillRect(bx + 3, y * 32 + 3, 122, 26); } return; }
    c.fillStyle = s.c; c.fillRect(0, 0, w, h);
    if (s.kind === 'stripe') { c.fillStyle = 'rgba(255,255,255,.38)'; for (let i = 0; i < 8; i++) c.fillRect(i * 64, 0, 32, h); c.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 8; i++) c.fillRect(i * 64, 0, 2, h); return; }
    if (s.kind === 'panel') { for (let i = 0; i < 2; i++) { c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 4; c.strokeRect(i * 256 + 28, 40, 200, 432); c.strokeStyle = 'rgba(0,0,0,.28)'; c.strokeRect(i * 256 + 36, 48, 184, 416); } return; }
    for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '90,70,40'},${0.03 + r() * 0.04})`; c.fillRect(r() * w, r() * h, 3 + r() * 8, 2); } }); });
  const glass = new THREE.MeshToonMaterial({ color: '#9fd6ff', transparent: true, opacity: 0.3 }), frame = arch({ color: '#59647a', spec: 0.5 }), plinth = arch({ color: '#3b4152', spec: 0.2 }), skirt = arch({ color: '#6e4a2a', spec: 0.1 });

  /** the view out of a window: a skyline for the time of day, one texture per kind of sky (shared by every window) */
  const skyTex = (kind: Plan['sky']) => cached('s' + kind, () => { const t = canvas(1024, 512, (c, w, h) => {
    const r = rng(kind === 'night' ? 21 : kind === 'dusk' ? 9 : 5), g = c.createLinearGradient(0, 0, 0, h);
    if (kind === 'day') { g.addColorStop(0, '#6bb8ff'); g.addColorStop(0.6, '#ffd9a0'); g.addColorStop(1, '#f3b27a'); } else if (kind === 'dusk') { g.addColorStop(0, '#3b3f86'); g.addColorStop(0.55, '#d77a8a'); g.addColorStop(1, '#ffb066'); } else { g.addColorStop(0, '#070a24'); g.addColorStop(0.65, '#2a2560'); g.addColorStop(1, '#6a3d7a'); }
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    if (kind === 'night') { c.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { c.globalAlpha = 0.3 + r() * 0.7; c.fillRect(r() * w, r() * h * 0.55, 1.5, 1.5); } c.globalAlpha = 1; c.fillStyle = '#f4eecb'; c.beginPath(); c.arc(w * 0.82, h * 0.2, 26, 0, 7); c.fill(); }
    const layer = (hMin: number, hMax: number, col: string, lit: boolean) => { for (let x = -10, k = 0; x < w; k++) { const bw = 36 + r() * 70, bh = hMin + r() * (hMax - hMin); c.fillStyle = col; c.fillRect(x, h - bh, bw, bh);
      if (lit) for (let wy = h - bh + 10; wy < h - 6; wy += 14) for (let wx = x + 6; wx < x + bw - 8; wx += 12) if (r() < 0.45) { c.fillStyle = r() < 0.8 ? '#ffd98a' : '#9fd6ff'; c.fillRect(wx, wy, 5, 7); }
      x += bw + 3; } };
    const body = kind === 'night' ? '#141633' : kind === 'dusk' ? '#4a3a6e' : '#6a5a86';
    layer(70, 190, kind === 'night' ? '#1b1d44' : kind === 'dusk' ? '#6a4a80' : '#8a7aa6', kind !== 'day');
    if (kind === 'night') { // a stepped art deco tower with a lit spire
      const tx = w * 0.3; c.fillStyle = '#0c0e26'; c.fillRect(tx - 70, h - 300, 140, 300); c.fillRect(tx - 50, h - 360, 100, 60); c.fillRect(tx - 32, h - 410, 64, 50); c.fillRect(tx - 16, h - 450, 32, 40); c.fillRect(tx - 3, h - 500, 6, 50);
      c.fillStyle = '#ffd98a'; for (let y = h - 296; y < h - 10; y += 15) for (let x = tx - 64; x < tx + 60; x += 13) if (r() < 0.5) c.fillRect(x, y, 5, 8); c.fillStyle = '#ff4a4a'; c.fillRect(tx - 2, h - 504, 4, 5); }
    layer(40, 120, body, kind !== 'day');
  }); t.wrapS = THREE.RepeatWrapping; return t; });
  const skyMats = new Map<string, THREE.MeshBasicMaterial>();
  const skyMat = (key: string, kind: Plan['sky'], repeat: number, offset: number) => { let m = skyMats.get(key); if (!m) { const t = skyTex(kind).clone(); t.needsUpdate = true; t.repeat.x = repeat; t.offset.x = offset; m = new THREE.MeshBasicMaterial({ toneMapped: false, map: t }); skyMats.set(key, m); } return m; };

  let layout: HomeSave = defaultHome(), blocks: Box[] = blockers(layout), picks: { box: THREE.Box3; at: Target }[] = [];
  const anims = new Map<number, Anim>(), dividers: { g: THREE.Group; axis: 'x' | 'z'; at: number; from: number; to: number }[] = []; let keep = new Set<THREE.Object3D>(), life: Activity | undefined;   // pieces with moving parts (fridge doors, TV screens)
  const clearGroup = (g: THREE.Group) => { for (const c of [...g.children]) { c.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); }); g.remove(c); } };
  /** a half wall pokes 5 cm past its end where another half wall meets it, so the corner is solid */
  const meets = (q: Part, atEnd: number) => P.parts.some((o) => o !== q && o.axis !== q.axis && o.at === atEnd && o.from <= q.at && o.to >= q.at);
  /** (re)build the room shell and everything in it from the layout */
  function build(l: HomeSave) {
    setPlan(plan(l.flat)); layout = l; blocks = blockers(l); picks = []; anims.clear(); dividers.length = 0; keep = new Set(); clearGroup(room); clearGroup(rugs);
    const fs = FLOORS[l.style.floor] ?? FLOORS[0], ws = WALLS[l.style.wall] ?? WALLS[0], ft = floorTex(fs.id), wt = wallTex(ws.id);
    const M = { floor: arch({ map: ft, color: '#ffffff', spec: l.flat === 'penthouse' ? 0.3 : 0.05 }), wall: arch({ map: wt, color: '#ffffff', spec: 0 }), wallR: arch({ map: wt, color: '#dcdcdc', spec: 0 }), trim: arch({ color: P.trim, spec: l.flat === 'penthouse' ? 0.7 : 0.4 }), marble: arch({ color: '#e9e5dd', spec: 0.5 }) };
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, uv = false) => {
      const g = new THREE.BoxGeometry(w, h, d); if (uv) { const a = g.attributes.uv, sx = Math.max(w, d) / 2.2, sy = h / 2.2; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * sx, a.getY(i) * sy); }
      const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; room.add(o); return o;
    };
    const fl = box(W, 0.4, D, M.floor, cx, -0.2, cz); { const a = (fl.geometry as THREE.BoxGeometry).attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * W / 1.5, a.getY(i) * D / 1.5); }
    box(W + 0.3, 0.5, D + 0.3, plinth, cx, -0.65, cz); box(W + 0.34, 0.07, D + 0.34, M.trim, cx, -0.4, cz);
    // the two standing walls, cut for their windows
    const wz = F.z0 - 0.15, wx = F.x1 + 0.15;
    for (const run of ['back', 'right'] as const) {
      const back = run === 'back', start = back ? F.x0 - 0.15 : F.z0 - 0.15, end = back ? F.x1 + 0.3 : F.z1 + 0.15, o = back ? F.x0 : F.z0, mat = back ? M.wall : M.wallR;
      const seg = (a: number, b: number, y0: number, y1: number, m: THREE.Material, t = 0.3, off = 0) => { if (b - a < 1e-3 || y1 - y0 < 1e-3) return null; const c = (a + b) / 2, y = (y0 + y1) / 2; return back ? box(b - a, y1 - y0, t, m, c, y, wz + off, m === mat) : box(t, y1 - y0, b - a, m, wx + off, y, c, m === mat); };
      let cur = start;
      P.windows.map((w, k) => ({ w, k })).filter((e) => e.w.run === run).sort((a, b) => a.w.from - b.w.from).forEach(({ w, k }) => {
        const a = o + w.from, b = o + w.to, wl = b - a, hh = w.top - w.sill, c = (a + b) / 2;
        seg(cur, a, 0, HT, mat); seg(a, b, 0, w.sill, mat); seg(a, b, w.top, HT, mat);
        const gl = seg(a, b, w.sill, w.top, glass, 0.05); if (gl) gl.castShadow = false;
        const panes = Math.max(1, Math.round(wl / 2));
        for (let q = 0; q <= panes; q++) { const e = a + wl * q / panes; if (back) box(0.06, hh, 0.1, frame, e, (w.sill + w.top) / 2, wz + 0.02); else box(0.1, hh, 0.06, frame, wx - 0.02, (w.sill + w.top) / 2, e); }
        if (w.sill > 0.3) { if (back) box(wl + 0.2, 0.07, 0.38, frame, c, w.sill, wz + 0.04); else box(0.38, 0.07, wl + 0.2, frame, wx - 0.04, w.sill, c); }
        const sk = new THREE.Mesh(new THREE.PlaneGeometry(wl + 0.08, hh + 0.08), skyMat(`${P.id}${k}`, P.sky, Math.min(1, wl / 6), (k * 0.31) % 1));
        if (back) sk.position.set(c, (w.sill + w.top) / 2, wz - 0.1); else { sk.position.set(wx + 0.05, (w.sill + w.top) / 2, c); sk.rotation.y = -Math.PI / 2; }
        room.add(sk); cur = b;
      });
      seg(cur, end, 0, HT, mat);
    }
    box(W + 0.6, 0.12, 0.4, M.trim, cx + 0.15, HT + 0.06, wz); box(0.4, 0.12, D + 0.3, M.trim, F.x1 + 0.15, HT + 0.06, cz);
    box(W, 0.12, 0.05, skirt, cx, 0.06, F.z0 + 0.03); box(0.05, 0.12, D, skirt, F.x1 - 0.03, 0.06, cz);
    // half walls dividing the home into rooms: separate pieces (not baked into the room) so one can sink out of the way when the avatar is behind it
    const T = 0.1, mk = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, g: THREE.Group) => { const e = inked(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)); e.position.set(x, y, z); e.castShadow = e.receiveShadow = true; g.add(e); };
    for (const q of P.parts) {
      const e0 = meets(q, q.from) ? 0.05 : 0, e1 = meets(q, q.to) ? 0.05 : 0, a = q.from - e0, b = q.to + e1, len = b - a, mid = (a + b) / 2, g = new THREE.Group();
      if (q.axis === 'x') { mk(T, P.partH, len, M.wallR, P.x0 + q.at, P.partH / 2, P.z0 + mid, g); mk(T + 0.05, 0.06, len + 0.05, M.trim, P.x0 + q.at, P.partH + 0.03, P.z0 + mid, g); }
      else { mk(len, P.partH, T, M.wallR, P.x0 + mid, P.partH / 2, P.z0 + q.at, g); mk(len + 0.05, 0.06, T + 0.05, M.trim, P.x0 + mid, P.partH + 0.03, P.z0 + q.at, g); }
      room.add(g); keep.add(g); dividers.push({ g, axis: q.axis, at: q.at, from: q.from, to: q.to });
    }
    // structural columns
    for (const [i, j] of P.posts) { const x = P.x0 + i + 0.5, z = P.z0 + j + 0.5; box(0.5, HT - 0.04, 0.5, M.marble, x, (HT - 0.04) / 2, z); box(0.66, 0.14, 0.66, M.trim, x, 0.07, z); box(0.62, 0.12, 0.62, M.trim, x, HT - 0.06, z); }
    // furniture
    l.floor.forEach((p, n) => {
      const d = def(p.id); if (!d) return; const g = buildItem(p.id, p.colour, n * 7 + p.i * 3 + p.j, !!p.flip), s = pose(P, d, p); g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw;
      (d.layer === 'rug' ? rugs : room).add(g); g.updateMatrixWorld(true); picks.push({ box: new THREE.Box3().setFromObject(g), at: { kind: 'floor', index: n } });
      const dr = g.userData.doors as Anim['doors'] | undefined, sc = g.userData.screens as Anim['screens'] | undefined;
      if (dr || sc) { anims.set(n, { doors: dr ?? [], screens: sc ?? [] }); for (const q of dr ?? []) keep.add(q.pivot); }
    });
    l.wall.forEach((h, n) => {
      const d = def(h.id); if (!d) return; const g = buildItem(h.id, h.colour, n * 5 + h.at), s = wallPose(P, d, h); g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw;
      room.add(g); g.updateMatrixWorld(true); picks.push({ box: new THREE.Box3().setFromObject(g).expandByScalar(0.02), at: { kind: 'wall', index: n } });
    });
    bake(room, keep); bake(rugs, new Set(), { outline: false }); life?.reset();
  }
  build(layout);

  // ---- the avatar
  const fig = createPerson({ look: PLAYER_LOOK, hair: 'side', gear: false }); root.add(fig.group);
  let held: { ph: number; v: number } | null = null; const me = { x: P.spawn.x, z: P.spawn.z, yaw: P.spawn.yaw, vx: 0, vz: 0, phase: 0, speed: 0, gs: 0, t: 0 }, cam = { x: me.x, z: me.z };
  const hits = (x: number, z: number) => blocks.some((b) => { const px = Math.max(b.x0, Math.min(x, b.x1)), pz = Math.max(b.z0, Math.min(z, b.z1)); return (x - px) ** 2 + (z - pz) ** 2 < (R - 0.01) ** 2; });
  /** the nearest spot on a quarter-metre grid where the avatar is clear of furniture */
  const clearSpot = (x: number, z: number) => { if (!hits(x, z)) return { x, z }; let best: { x: number; z: number } | null = null, bd = 1e9; for (let a = F.x0 + R; a <= F.x1 - R; a += 0.25) for (let b = F.z0 + R; b <= F.z1 - R; b += 0.25) { const d = (a - x) ** 2 + (b - z) ** 2; if (d < bd && !hits(a, b)) { bd = d; best = { x: a, z: b }; } } return best ?? { x: P.spawn.x, z: P.spawn.z }; };
  const reset = () => { const s = clearSpot(P.spawn.x, P.spawn.z); Object.assign(me, { x: s.x, z: s.z, yaw: P.spawn.yaw, vx: 0, vz: 0, speed: 0 }); cam.x = me.x; cam.z = me.z; };
  let asp = 1.6, view = 0, viewTo = 0, zoom = 0, zoomTo = 0, spin = 0, look: AvatarLook = DEFAULT_LOOK;   // view: 0 follows the avatar, 1 shows the whole home for decorating
  const cview = { d: 4.5, y: 1.12 }; // the creator's camera: how far, and what height it looks at (a wider view for checking whole outfits)
  const clampCam = () => { const mx = Math.max(0, (W - 6.5 * Math.min(1, asp / 1.6)) / 2), mz = Math.max(0, (D - 3.4) / 2); return { x: cx + Math.max(-mx, Math.min(mx, me.x - cx)), z: cz + Math.max(-mz, Math.min(mz, me.z - cz)) }; };

  life = createActivity({ fig, me, parent: root, spots: () => spots(layout), anims: () => anims, clearSpot });

  /** a half wall between the camera and the avatar sinks to a low kerb so the avatar is never hidden behind it (all stand up again while decorating) */
  const sinkDividers = (dt: number) => {
    const dx = Math.sin(AZ), dz = Math.cos(AZ);
    for (const d of dividers) {
      let hide = false;
      if (!viewTo) {
        const along = d.axis === 'x' ? dx : dz, wx = d.axis === 'x' ? P.x0 + d.at : P.z0 + d.at, p = d.axis === 'x' ? me.x : me.z, q = d.axis === 'x' ? me.z : me.x, qd = d.axis === 'x' ? dz : dx, lo = (d.axis === 'x' ? P.z0 : P.x0) + d.from, hi = (d.axis === 'x' ? P.z0 : P.x0) + d.to;
        const t = (wx - p) / along; if (t > 0.1 && t < 3.2) { const at = q + qd * t; hide = at > lo - 0.35 && at < hi + 0.35; }
      }
      const cur = d.g.scale.y, want = hide ? 0.28 : 1; if (cur !== want) { const nx = cur + (want - cur) * Math.min(1, dt * 7); d.g.scale.y = Math.abs(nx - want) < 0.004 ? want : nx; }
    }
  };

  // ---- decorating helpers: the ghost under the cursor and the highlight on the selection
  const ghostMat = (ok: boolean) => new THREE.MeshLambertMaterial({ color: ok ? '#7dffa8' : '#ff6a5a', emissive: ok ? '#1c6b3a' : '#7a1c12', transparent: true, opacity: 0.7, depthWrite: false });
  const okMat = ghostMat(true), badMat = ghostMat(false), selMat = new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
  const quad = (r: { x0: number; x1: number; z0: number; z1: number }, m: THREE.Material, y = 0.045) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0 - 0.06, r.z1 - r.z0 - 0.06), m); q.rotation.x = -Math.PI / 2; q.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2); q.renderOrder = 5; return q; };
  const wallQuad = (d: ItemDef, h: Hung, m: THREE.Material) => { const s = wallPose(P, d, h), q = new THREE.Mesh(new THREE.PlaneGeometry((d.w ?? 1) - 0.06, 1.3), m); q.position.set(s.x, 1.55, s.z); q.rotation.y = s.yaw; q.translateZ(0.07); q.renderOrder = 5; return q; };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const rayAt = (camera: THREE.Camera, nx: number, ny: number) => { ndc.set(nx, ny); ray.setFromCamera(ndc, camera); return ray.ray; };
  const ghostify = (g: THREE.Object3D, m: THREE.Material) => g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.material = m; me.castShadow = me.receiveShadow = false; me.renderOrder = 4; } });

  return {
    root, reset, get blocks() { return blocks; }, get layout() { return layout; }, get plan() { return P; },
    /** rebuild the room from a layout (on its plan) and keep the avatar out of the furniture; a different home puts the avatar at its door */
    apply(l: HomeSave) { const moved = l.flat !== layout.flat; build(l); if (moved) reset(); else { const s = clearSpot(me.x, me.z); me.x = s.x; me.z = s.z; } },
    show(on: boolean) { root.visible = on; if (!on) { marks.clear(); viewTo = view = 0; } life!.reset(); if (on) reset(); },
    pos: () => ({ x: me.x, z: me.z, yaw: me.yaw }),
    /** the E key: do the nearest thing, or stop doing it; `prompt()` is what the screen should offer right now */
    avatar: fig, spotList: () => spots(layout), interact: () => life!.interact(), prompt: () => life!.prompt(), busy: () => life!.busy, state: () => life!.state(),
    /** test hook: hold the avatar at one point of the walk cycle (phase in turns) so frames can be compared; null releases it */
    hold(turns: number | null, speed = 1.3) { held = turns === null ? null : { ph: turns * Math.PI * 2, v: speed }; },
    /** test hook: put the avatar somewhere (still collides on the next step) */
    tp(x: number, z: number, yaw?: number) { me.x = x; me.z = z; cam.x = x; cam.z = z; if (yaw !== undefined) me.yaw = yaw; },
    /** advance by dt seconds; `ix`/`iz` is the held direction on the screen (D/A and W/S) */
    update(dt: number, ix: number, iz: number, brisk = false) {
      me.t += dt; view += (viewTo - view) * Math.min(1, dt * 5); if (Math.abs(viewTo - view) < 0.002) view = viewTo;
      zoom += (zoomTo - zoom) * Math.min(1, dt * 5); if (Math.abs(zoomTo - zoom) < 0.002) zoom = zoomTo;
      if (viewTo || zoomTo) { ix = 0; iz = 0; if (life!.busy) life!.reset(); }
      if (zoomTo && me.speed < 0.15) { let dy = AZ + spin - me.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); me.yaw += dy * Math.min(1, dt * 6); }
      sinkDividers(dt);
      if (life!.update(dt, ix, iz)) { const c = clampCam(), kc = Math.min(1, dt * 4); cam.x += (c.x - cam.x) * kc; cam.z += (c.z - cam.z) * kc; return; }
      if (held) { fig.group.position.set(me.x, 0, me.z); fig.group.rotation.y = me.yaw; fig.animate({ t: me.t, dt, seed: 3, speed: held.v, phase: held.ph, lean: 0, armL: { kind: 'rest' }, armR: { kind: 'rest' }, look: null, mood: 'focused', blink: 0, gesture: null }); return; }
      const want = heading(ix, iz, AZ), mag = Math.min(1, Math.hypot(ix, iz)), k = Math.min(1, dt * ACCEL);
      const top = brisk ? BRISK : WALK; me.vx += (want.x * top * mag - me.vx) * k; me.vz += (want.z * top * mag - me.vz) * k;
      const before = { x: me.x, z: me.z }, p = walk(before, me.vx * dt, me.vz * dt, R, F, blocks); me.x = p.x; me.z = p.z;
      const step = Math.hypot(me.x - before.x, me.z - before.z); me.speed = step / Math.max(dt, 1e-3); me.gs += (me.speed - me.gs) * Math.min(1, dt * 12); me.phase = advancePhase(me.phase, step, me.gs);
      if (me.speed > 0.15) { let dy = Math.atan2(me.vx, me.vz) - me.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); me.yaw += dy * Math.min(1, dt * 10); }
      fig.group.position.set(me.x, 0, me.z); fig.group.rotation.y = me.yaw;
      fig.animate({ t: me.t, dt, seed: 3, speed: me.gs, phase: me.phase, lean: 0, armL: { kind: 'rest' }, armR: { kind: 'rest' }, look: null, mood: 'focused', blink: blink(me.t, 3), gesture: me.speed > 0.15 ? null : idleGesture(me.t, 3) });
      const c = clampCam(), kc = Math.min(1, dt * 4); cam.x += (c.x - cam.x) * kc; cam.z += (c.z - cam.z) * kc;
    },
    /** the close, fixed-angle camera that follows the avatar; `side` is the width in pixels of a panel covering the right edge while decorating */
    frame(camera: THREE.PerspectiveCamera, w: number, h: number, side = 0) {
      asp = w / h; const e = view * view * (3 - 2 * view), ez = zoom * zoom * (3 - 2 * zoom), es = Math.max(e, ez), usable = Math.max(0.5, (w - side * es) / h);
      const near = 14 * Math.max(1, 1.62 / asp) * (1 + (HT - 3) * 0.08), far = 19.5 * scale * Math.max(1, 1.72 / usable), d0 = near + (far - near) * e, z = zoom * zoom * (3 - 2 * zoom), d = d0 + (cview.d - d0) * z, tx = (cam.x + (me.x - cam.x) * z) + (cx - (cam.x + (me.x - cam.x) * z)) * e, ty = (0.9 + (HT - 3) * 0.2 * e) * (1 - z) + cview.y * z, tz = (cam.z + (me.z - cam.z) * z) + (cz - (cam.z + (me.z - cam.z) * z)) * e;
      camera.fov = FOV; camera.aspect = asp; camera.near = 2; camera.far = 160;
      camera.position.set(tx + Math.sin(AZ) * Math.cos(ELEV) * d, ty + Math.sin(ELEV) * d, tz + Math.cos(AZ) * Math.cos(ELEV) * d); camera.lookAt(tx, ty, tz);
      if (side * es > 0.5) camera.setViewOffset(w, h, side * es / 2, 0, w, h); else camera.clearViewOffset();
      camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    },
    /** the character creator: the camera comes in on the avatar, who turns to face it; `turn` spins them (radians) */
    creator(on: boolean) { zoomTo = on ? 1 : 0; if (on) { spin = 0; me.vx = 0; me.vz = 0; me.speed = 0; } }, creating: () => zoomTo === 1, view(d: number, y: number) { cview.d = d; cview.y = y; }, turn(d: number) { spin += d; },
    look: () => look, setLook(l: AvatarLook) { look = l; fig.setBuild(frameOf(l)); fig.restyle({ hair: l.hair, hairColour: l.hairColour, beard: l.beard, skin: l.skin, iris: l.iris, helmet: l.helmet ?? 'arm' }); fig.recolour(l.suit, l.suitD); fig.dress(l.wear); },
    get shadowHalf() { return 8 * scale; }, head: () => v3(me.x, 1.7, me.z),
    // ---- decorating
    decorating: () => viewTo === 1, setDecorating(on: boolean) { viewTo = on ? 1 : 0; if (!on) marks.clear(); },
    /** the floor cell under a point on the screen (nx, ny in -1..1), or null */
    cellAt(camera: THREE.Camera, nx: number, ny: number) { const r = rayAt(camera, nx, ny); if (Math.abs(r.direction.y) < 1e-6) return null; const t = -r.origin.y / r.direction.y; if (t < 0) return null; const x = r.origin.x + r.direction.x * t, z = r.origin.z + r.direction.z * t, i = Math.floor(x - P.x0), j = Math.floor(z - P.z0); return i >= 0 && j >= 0 && i < W && j < D ? { i, j, fx: x - P.x0, fz: z - P.z0 } : null; },
    /** the wall slot (run and fractional position along it) under a point on the screen: the back wall z = z0, or the right wall x = x0 + cols, whichever the ray reaches inside the room first */
    wallAt(camera: THREE.Camera, nx: number, ny: number) {
      const r = rayAt(camera, nx, ny);
      let out: { run: 'back' | 'right'; at: number } | null = null, bt = 1e9;
      if (Math.abs(r.direction.z) > 1e-6) { const t = (P.z0 - r.origin.z) / r.direction.z, x = r.origin.x + r.direction.x * t, y = r.origin.y + r.direction.y * t; if (t > 0 && x >= F.x0 && x <= F.x1 && y > 0.2 && y < HT && t < bt) { bt = t; out = { run: 'back', at: x - P.x0 }; } }
      if (Math.abs(r.direction.x) > 1e-6) { const t = (F.x1 - r.origin.x) / r.direction.x, z = r.origin.z + r.direction.z * t, y = r.origin.y + r.direction.y * t; if (t > 0 && z >= F.z0 && z <= F.z1 && y > 0.2 && y < HT && t < bt) { bt = t; out = { run: 'right', at: z - P.z0 }; } }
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
      if (spec.floor) { const d = def(spec.floor.id); if (!d) return; for (const [i, j] of cellsOf(d, spec.floor)) marks.add(quad(cellRect(P, i, j), m));
        const g = buildItem(spec.floor.id, spec.floor.colour, 1, !!spec.floor.flip), s = pose(P, d, spec.floor); g.position.set(s.x, d.layer === 'rug' ? 0.03 : 0.02, s.z); g.rotation.y = s.yaw; ghostify(g, m); marks.add(g); }
      if (spec.wall) { const d = def(spec.wall.id); if (!d) return; const g = buildItem(spec.wall.id, spec.wall.colour, 1), s = wallPose(P, d, spec.wall); g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw; ghostify(g, m); marks.add(g); marks.add(wallQuad(d, spec.wall, m)); }
    },
    /** outline the selected placement in yellow */
    select(t: Target | null) {
      clearGroup(marks); if (!t) return;
      if (t.kind === 'floor') { const p = layout.floor[t.index], d = p && def(p.id); if (p && d) for (const [i, j] of cellsOf(d, p)) marks.add(quad(cellRect(P, i, j), selMat)); }
      else { const h = layout.wall[t.index], d = h && def(h.id); if (h && d) marks.add(wallQuad(d, h, selMat)); }
    },
    /** is a spot clear for the avatar (used by tests) */
    clear: (x: number, z: number) => !hits(x, z),
  };
}
export type Home = ReturnType<typeof createHome>;
