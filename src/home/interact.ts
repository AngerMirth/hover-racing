import { bounds, def, type ItemDef } from './catalogue.ts';
import { cellsOf, pose, wallPose, type HomeSave } from './grid.ts';
import { plan, type Plan } from './plans.ts';

/**
 * What the avatar can do with the furniture. Each model offers anchors in its own frame (x along its width from the middle, z out from its back, y up; yaw 0 = facing the item's front);
 * `spots(layout)` turns the anchors of everything placed in a home into world positions, mirrored with the piece, and works out context (a sofa facing a TV, a chair at a desk).
 * Pure data and maths, no graphics: the room (src/art/home.ts) plays the activities and the avatar (src/art/figure.ts) poses.
 */
export type Act = 'sit' | 'lounge' | 'lie' | 'soak' | 'wash' | 'shower' | 'mirror' | 'look' | 'fridge' | 'cook' | 'tv' | 'piano' | 'bike' | 'paint' | 'warm' | 'outfit' | 'drink';
export type Pose = 'stand' | 'sit' | 'lie' | 'cycle';
export interface ActSpec { label: string; pose: Pose; loop: boolean; secs: number; lean: number; arms: [string, string]; mood: 'focused' | 'pleased' | 'unimpressed' }
/** arms are [left, right] goals (names from figure.ts); `secs` is how long a one-off activity takes */
export const ACTS: Record<Act, ActSpec> = {
  sit: { label: 'Sit', pose: 'sit', loop: true, secs: 0, lean: -0.1, arms: ['lap', 'lap'], mood: 'pleased' },
  lounge: { label: 'Lounge', pose: 'sit', loop: true, secs: 0, lean: -0.4, arms: ['sprawl', 'headhand'], mood: 'pleased' },
  lie: { label: 'Lie down', pose: 'lie', loop: true, secs: 0, lean: 0, arms: ['rest', 'rest'], mood: 'pleased' },
  soak: { label: 'Soak in the bath', pose: 'sit', loop: true, secs: 0, lean: -0.35, arms: ['sprawl', 'headhand'], mood: 'pleased' },
  wash: { label: 'Wash hands', pose: 'stand', loop: false, secs: 4.5, lean: 0.12, arms: ['wash', 'wash'], mood: 'focused' },
  shower: { label: 'Take a shower', pose: 'stand', loop: false, secs: 7, lean: -0.05, arms: ['up', 'up'], mood: 'pleased' },
  mirror: { label: 'Admire yourself', pose: 'stand', loop: true, secs: 0, lean: 0, arms: ['hip', 'face'], mood: 'pleased' },
  look: { label: 'Look', pose: 'stand', loop: true, secs: 0, lean: 0, arms: ['hip', 'face'], mood: 'pleased' },
  fridge: { label: 'Grab a drink', pose: 'stand', loop: false, secs: 7, lean: 0.05, arms: ['reach', 'reach'], mood: 'pleased' },
  drink: { label: 'Pour a drink', pose: 'stand', loop: false, secs: 5, lean: 0.05, arms: ['rest', 'drink'], mood: 'pleased' },
  cook: { label: 'Cook', pose: 'stand', loop: true, secs: 0, lean: 0.1, arms: ['hip', 'stir'], mood: 'focused' },
  tv: { label: 'Watch TV', pose: 'stand', loop: true, secs: 0, lean: 0, arms: ['cross', 'cross'], mood: 'pleased' },
  piano: { label: 'Play the piano', pose: 'sit', loop: true, secs: 0, lean: 0.12, arms: ['keys', 'keys'], mood: 'pleased' },
  bike: { label: 'Work out', pose: 'cycle', loop: true, secs: 0, lean: 0.5, arms: ['bar', 'bar'], mood: 'focused' },
  paint: { label: 'Paint', pose: 'stand', loop: true, secs: 0, lean: 0.08, arms: ['hip', 'paint'], mood: 'focused' },
  warm: { label: 'Warm up by the fire', pose: 'stand', loop: true, secs: 0, lean: 0.05, arms: ['warm', 'warm'], mood: 'pleased' },
  outfit: { label: 'Change outfit', pose: 'stand', loop: false, secs: 3.2, lean: 0, arms: ['hip', 'hip'], mood: 'pleased' },
};
export interface Anchor {
  act: Act; label?: string; x: number; z: number; yaw: number;
  /** sit: hip height; lie: height of the avatar's origin above the floor */
  y?: number; /** sit: how far forward and how high the feet go */ fz?: number; fy?: number; lean?: number; arms?: [string, string];
  /** where to stand to start and where to step back to */ sx: number; sz: number; look?: [number, number, number];
  /** where water or steam comes from */ fx?: [number, number, number];
}
const n = (v: unknown, d = 0) => (typeof v === 'number' ? v : d);
const SOFA = { basic: { d: 0.84, arm: 0.1, leg: 0.17, seat: 0.17 }, classic: { d: 0.92, arm: 0.16, leg: 0, seat: 0.2 }, designer: { d: 0.98, arm: 0.2, leg: 0.13, seat: 0.24 }, chester: { d: 0.96, arm: 0.2, leg: 0.08, seat: 0.24 } } as Record<string, { d: number; arm: number; leg: number; seat: number }>;
const CHAIR_TOP: Record<string, number> = { basic: 0.45, gaming: 0.49, exec: 0.5 };
const SCREEN_Y: Record<string, number> = { basic: 0.72, classic: 1.06, wall: 1.45, lux: 1.35 };

/** the anchors a piece offers, in its own frame (before mirroring) */
export function anchorsOf(d: ItemDef): Anchor[] {
  const o = d.o, out: Anchor[] = [], st = String(o.style), w = bounds(d).w, A = (a: Anchor) => out.push(a);
  const stand = (act: Act, x: number, z: number, look?: [number, number, number], extra: Partial<Anchor> = {}) => A({ act, x, z, yaw: Math.PI, sx: x, sz: z, look, ...extra });
  switch (d.model) {
    case 'sofa': case 'wing': {
      const ww = d.model === 'wing' ? 1 : n(o.w, 2), P = SOFA[d.model === 'wing' ? 'classic' : st] ?? SOFA.classic, W = ww - 0.1, inner = W / 2 - P.arm, top = P.leg + P.seat + (P.leg ? 0.02 : 0.1), arms = st === 'chester' || st === 'designer' ? ['sprawl', 'lap'] as [string, string] : undefined;
      for (let i = 0; i < ww; i++) { const x = ww === 1 ? 0 : -inner + (2 * inner * (i + 0.5)) / ww; A({ act: 'sit', x, z: P.d / 2, yaw: 0, y: top + 0.09, sx: x, sz: P.d + 0.6, arms }); }
      if (o.chaise) { const x1 = W / 2 - P.arm, x0 = ww / 2 - 0.98, cx = (x0 + x1) / 2; A({ act: 'lounge', x: cx, z: P.d - 0.05, yaw: 0, y: top + 0.09, fz: 0.82, fy: top + 0.07, sx: cx, sz: P.d + 1.25 }); }
      break;
    }
    case 'egg': A({ act: 'sit', x: 0, z: 0.55, yaw: 0, y: 0.6, lean: -0.3, sx: 0, sz: 1.35 }); break;
    case 'bean': A({ act: 'sit', x: 0, z: 0.5, yaw: 0, y: 0.5, lean: -0.45, fz: 0.55, fy: 0.15, sx: 0, sz: 1.2 }); break;
    case 'pouf': A({ act: 'sit', x: 0, z: 0.5, yaw: 0, y: 0.51, sx: 0, sz: 1.2 }); break;
    case 'stool': A({ act: 'sit', x: 0, z: 0.5, yaw: 0, y: 0.62, sx: 0, sz: 1.2 }); break;
    case 'ottoman': A({ act: 'sit', x: 0, z: 0.5, yaw: 0, y: 0.53, sx: 0, sz: 1.3 }); break;
    case 'bench': for (const x of [-0.45, 0.45]) A({ act: 'sit', x, z: 0.5, yaw: 0, y: 0.56, sx: x, sz: 1.2 }); break;
    case 'chaise': A({ act: 'lounge', x: -0.5, z: 0.5, yaw: Math.PI / 2, y: 0.5, fz: 0.8, fy: 0.42, sx: 0.4, sz: 1.2 }); break;
    case 'chair': A({ act: 'sit', x: 0, z: 0.47, yaw: 0, y: (CHAIR_TOP[st] ?? 0.46) + 0.09, sx: 0, sz: 1.2 }); break;
    case 'dining': {
      const seats = n(o.seats, 4), zc = 1, tw = seats === 6 ? 2.0 : seats === 4 ? 1.3 : 0.7, td = seats === 2 ? 0.7 : 0.8, list: [number, number, number][] = [];
      if (st === 'round') list.push([0, 0.28, 0], [0, 1.72, Math.PI], [-0.72, 1, Math.PI / 2], [0.72, 1, -Math.PI / 2]);
      else { const xs = seats === 6 ? [-0.6, 0, 0.6] : seats === 4 ? [-0.35, 0.35] : [0]; for (const x of xs) list.push([x, zc - td / 2 - 0.04, 0], [x, zc + td / 2 + 0.04, Math.PI]); }
      void tw; for (const [x, z, yaw] of list) A({ act: 'sit', x, z, yaw, y: 0.565, sx: x, sz: z });   // the exit is the nearest clear floor, found when standing up
      break;
    }
    case 'island': { const big = !!o.big, ww = big ? 2.9 : 1.9, dd = big ? 0.9 : 0.7, z = big ? 0.62 : 0.4, ns = big ? 4 : 2; for (let i = 0; i < ns; i++) { const x = -ww / 2 + (i + 0.5) * (ww / ns), zz = z + dd / 2 + 0.32; A({ act: 'sit', x, z: zz, yaw: Math.PI, y: 0.735, sx: x, sz: zz + 0.55 }); } break; }
    case 'bed': { const bw = n(o.w, 1) - 0.08, xs = n(o.w, 1) >= 2 ? [-bw / 4, bw / 4] : [0]; xs.forEach((x, i) => A({ act: 'lie', x, z: 1.93, yaw: 0, y: 0.74, sx: (x >= 0 ? 1 : -1) * (bw / 2 + 0.5) * (xs.length === 1 ? 1 : 1) + (xs.length === 2 ? 0 : 0), sz: 1.2, label: i === 0 && xs.length === 2 ? 'Lie down' : undefined })); break; }
    case 'toilet': A({ act: 'sit', x: 0, z: 0.5, yaw: 0, y: 0.55, sx: 0, sz: 1.2, label: 'Sit' }); break;
    case 'vanity': { const nn = n(o.n, 1), ww = nn - 0.1; for (let i = 0; i < nn; i++) { const x = -ww / 2 + (i + 0.5) * (ww / nn); stand('wash', x, 0.95, [x, 0.84, 0.28], { fx: [x, 0.97, 0.2] }); } break; }
    case 'shower': { const ww = n(o.w, 1) - 0.1, hx = ww / 2 - 0.2; A({ act: 'shower', x: hx, z: 0.32, yaw: 0, sx: hx, sz: 1.4, look: [hx, 2.2, 0.6], fx: [hx, 1.92, 0.2] }); break; }
    case 'bath': { const free = o.style === 'free'; A({ act: 'soak', x: free ? 0.4 : 0.35, z: 0.5, yaw: -Math.PI / 2, y: 0.4, fz: 0.85, fy: 0.42, sx: free ? 0.4 : 0.35, sz: 1.35 }); break; }
    case 'counter': { const nn = n(o.n, 2), ww = nn - 0.06; stand('wash', -ww / 2 + 0.38, 1.1, [-ww / 2 + 0.38, 0.95, 0.34], { fx: [-ww / 2 + 0.38, 1.06, 0.2] }); if (nn > 1) stand('cook', ww / 2 - 0.4, 1.1, [ww / 2 - 0.4, 0.95, 0.34], { fx: [ww / 2 - 0.4, 1.0, 0.34] }); break; }
    case 'fridge': { const dbl = st === 'double'; A({ act: 'fridge', x: dbl ? 0 : 0.12, z: 1.05, yaw: Math.PI, sx: dbl ? 0 : 0.12, sz: 1.05, look: [dbl ? 0 : -0.1, 1.2, 0.5] }); break; }
    case 'barcart': stand('drink', 0, 1.1, [0, 1.0, 0.45]); break;
    case 'tv': A({ act: 'tv', x: 0, z: 2.2, yaw: Math.PI, sx: 0, sz: 2.2, look: [0, SCREEN_Y[st] ?? 1.1, 0.2] }); break;
    case 'piano': A({ act: 'piano', x: 0, z: 2.0, yaw: Math.PI, y: 0.62, sx: 0, sz: 2.7, look: [0, 0.9, 1.7] }); break;
    case 'bike': A({ act: 'bike', x: 0, z: 0.3, yaw: 0, y: 1.02, sx: 0.65, sz: 0.4 }); break;
    case 'easel': stand('paint', 0, 1.05, [0, 1.0, 0.52]); break;
    case 'fire': stand('warm', 0, 1.1, [0, 0.5, 0.56]); break;
    case 'cheval': stand('mirror', 0, 1.0, [0, 1.35, 0.53]); break;
    case 'tank': stand('look', 0, 1.2, [0, 1.15, 0.4], { label: 'Watch the fish' }); break;
    case 'statue': stand('look', 0, 1.1, [0, 1.3, 0.5], { label: 'Admire the statue' }); break;
    case 'shelf': stand('look', 0, 0.95, [0, 1.1, 0.3], { label: 'Browse the shelves' }); break;
    case 'wardrobe': stand('outfit', 0, 1.15, undefined); break;
    // wall pieces: the frame is x along the wall, z out of it
    case 'mirror': stand('mirror', 0, 0.95, [0, 1.5, 0.05]); break;
    case 'art': case 'gallery': stand('look', 0, 1.35, [0, 1.55, 0.05], { label: 'Admire the art' }); break;
    default: break;
  }
  return out;
}
export interface Spot {
  act: Act; label: string; item: { kind: 'floor' | 'wall'; index: number }; model: string;
  x: number; z: number; yaw: number; y?: number; fz?: number; fy?: number; lean?: number; arms?: [string, string];
  stand: { x: number; z: number }; look?: { x: number; y: number; z: number }; fx?: { x: number; y: number; z: number };
  /** context: the index of the TV this seat faces, and whether a desk is in front of it */
  tv?: number; desk?: boolean; deskAt?: { x: number; z: number };
}
/** every interaction available in a home, in world coordinates */
export function spots(layout: HomeSave): Spot[] {
  const P: Plan = plan(layout.flat), out: Spot[] = [], tvs: { index: number; x: number; z: number }[] = [], desks: { x: number; z: number }[] = [];
  const place = (kind: 'floor' | 'wall', index: number, d: ItemDef, base: { x: number; z: number; yaw: number }, flip: boolean) => {
    const c = Math.cos(base.yaw), s = Math.sin(base.yaw), f = flip ? -1 : 1;
    const wx = (lx: number, lz: number) => base.x + f * lx * c + lz * s, wz = (lx: number, lz: number) => base.z - f * lx * s + lz * c;
    for (const a of anchorsOf(d)) {
      const lk = a.look, fx = a.fx;
      out.push({ act: a.act, label: a.label ?? ACTS[a.act].label, item: { kind, index }, model: d.model, x: wx(a.x, a.z), z: wz(a.x, a.z), yaw: base.yaw + f * a.yaw, y: a.y, fz: a.fz, fy: a.fy, lean: a.lean, arms: a.arms,
        stand: { x: wx(a.sx, a.sz), z: wz(a.sx, a.sz) }, look: lk && { x: wx(lk[0], lk[2]), y: lk[1], z: wz(lk[0], lk[2]) }, fx: fx && { x: wx(fx[0], fx[2]), y: fx[1], z: wz(fx[0], fx[2]) } });
    }
  };
  layout.floor.forEach((p, i) => {
    const d = def(p.id); if (!d || d.layer !== 'floor') return; const b = pose(P, d, p); place('floor', i, d, b, !!p.flip);
    const cs = cellsOf(d, p), mx = cs.reduce((a, q) => a + q[0] + 0.5, 0) / cs.length + P.x0, mz = cs.reduce((a, q) => a + q[1] + 0.5, 0) / cs.length + P.z0;
    if (d.model === 'tv') tvs.push({ index: i, x: b.x, z: b.z }); if (d.model === 'desk') desks.push({ x: mx, z: mz });
  });
  layout.wall.forEach((h, i) => { const d = def(h.id); if (d && d.layer === 'wall') place('wall', i, d, wallPose(P, d, h), false); });
  // a seat that faces a TV within a few metres is a place to watch it; a chair with a desk right in front is a place to work
  for (const s of out) {
    if (s.act !== 'sit' && s.act !== 'lounge') continue; const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    let best = 1e9; for (const t of tvs) { const vx = t.x - s.x, vz = t.z - s.z, dist = Math.hypot(vx, vz); if (dist < 7 && dist > 0.8 && (vx * fx + vz * fz) / dist > 0.8 && dist < best) { best = dist; s.tv = t.index; } }
    if (s.tv !== undefined) { s.label = 'Watch TV'; continue; }
    if (s.model === 'chair') for (const k of desks) { const vx = k.x - s.x, vz = k.z - s.z, along = vx * fx + vz * fz, side = Math.abs(vx * fz - vz * fx); if (along > 0.3 && along < 1.5 && side < 1.1) { s.desk = true; s.deskAt = k; s.label = 'Use the computer'; } }
  }
  return out;
}
/** the spot within reach of a position, nearest first; `taken` hides one already in use */
export function nearest(list: Spot[], x: number, z: number, reach = 1.4) {
  let best: Spot | null = null, bd = reach; for (const s of list) { const d = Math.min(Math.hypot(s.x - x, s.z - z), Math.hypot(s.stand.x - x, s.stand.z - z) + 0.15); if (d < bd) { bd = d; best = s; } } return best;
}
