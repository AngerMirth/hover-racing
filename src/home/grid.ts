import { ITEMS, bounds, def, type ItemDef } from './catalogue.ts';
import { PLANS, blockedSlots, plan, type Plan } from './plans.ts';

/**
 * A home as a grid of 1 m cells plus the rules for what can go where. Pure (no three.js): the scene, the decorating screen and the save all use it. The plan (src/home/plans.ts) says how big
 * the home is, where the half walls, windows and columns are; a layout (`HomeSave`) says what the player put in it. Items can be rotated in quarter turns and mirrored.
 */
export type RunId = 'back' | 'right';
export interface Placed { id: string; i: number; j: number; rot: 0 | 1 | 2 | 3; flip?: boolean; colour: number }
export interface Hung { id: string; run: RunId; at: number; colour: number }
export interface HomeSave { flat: string; floor: Placed[]; wall: Hung[]; style: { floor: number; wall: number } }
/** everything about the player's homes in the save: which one they live in and what is in each */
export interface HomesSave { at: string; by: Record<string, HomeSave> }
export type Why = 'unknown' | 'range' | 'split' | 'overlap' | 'wall' | 'blocked' | 'covered';
export type Fit = { ok: true } | { ok: false; why: Why };

/** along the item's width and toward its front, for each rotation (0 faces +z, 1 faces -x, 2 faces -z, 3 faces +x) */
export const ALONG: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const FWD: [number, number][] = [[0, 1], [-1, 0], [0, -1], [1, 0]];
const key = (i: number, j: number) => i * 100 + j;
export const slotsOf = (p: Plan, run: RunId) => (run === 'back' ? p.cols : p.rows);

export const cellsOf = (d: ItemDef, p: { i: number; j: number; rot: number; flip?: boolean }): [number, number][] => {
  const w = bounds(d).w;
  return d.cells.map(([u0, v]) => { const u = p.flip ? w - 1 - u0 : u0; return [p.i + ALONG[p.rot][0] * u + FWD[p.rot][0] * v, p.j + ALONG[p.rot][1] * u + FWD[p.rot][1] * v] as [number, number]; });
};
export const inGrid = (p: Plan, i: number, j: number) => i >= 0 && j >= 0 && i < p.cols && j < p.rows;
/** is there a wall on the far side of cell (i, j) in direction (dx, dz)? */
export function wallBehind(p: Plan, i: number, j: number, dx: number, dz: number) {
  if (dz === -1 && j === 0) return true;
  if (dx === 1 && i === p.cols - 1) return true;
  return partBehind(p, i, j, dx, dz);
}
/** is the wall behind (i, j) in direction (dx, dz) a half wall (which sticks 5 cm into each cell) rather than an outer wall? */
export const partBehind = (p: Plan, i: number, j: number, dx: number, dz: number) => p.parts.some((q) => q.axis === 'x' ? j >= q.from && j < q.to && ((dx === 1 && i === q.at - 1) || (dx === -1 && i === q.at)) : i >= q.from && i < q.to && ((dz === 1 && j === q.at - 1) || (dz === -1 && j === q.at)));
const crossesPart = (p: Plan, cells: [number, number][]) => {
  const has = new Set(cells.map(([i, j]) => key(i, j)));
  return p.parts.some((q) => q.axis === 'x' ? cells.some(([i, j]) => i === q.at - 1 && j >= q.from && j < q.to && has.has(key(q.at, j))) : cells.some(([i, j]) => j === q.at - 1 && i >= q.from && i < q.to && has.has(key(i, q.at))));
};
/** which floor cell sits in front of a wall slot: used to hang pictures over furniture */
const frontCell = (p: Plan, run: RunId, k: number): [number, number] => (run === 'back' ? [k, 0] : [p.cols - 1, k]);

export function canPlaceFloor(layout: HomeSave, pl: Placed, ignore = -1): Fit {
  const P = plan(layout.flat), d = def(pl.id); if (!d || d.layer === 'wall') return { ok: false, why: 'unknown' };
  const cells = cellsOf(d, pl);
  if (!cells.every(([i, j]) => inGrid(P, i, j))) return { ok: false, why: 'range' };
  if (cells.some(([i, j]) => P.posts.some((q) => q[0] === i && q[1] === j))) return { ok: false, why: 'blocked' };
  if (crossesPart(P, cells)) return { ok: false, why: 'split' };
  const taken = new Set<number>(); layout.floor.forEach((q, n) => { const e = def(q.id); if (n === ignore || !e || e.layer !== d.layer) return; for (const [i, j] of cellsOf(e, q)) taken.add(key(i, j)); });
  if (cells.some(([i, j]) => taken.has(key(i, j)))) return { ok: false, why: 'overlap' };
  if (d.wall) { const [fx, fz] = FWD[pl.rot]; for (let n = 0; n < d.cells.length; n++) if (d.cells[n][1] === 0 && !wallBehind(P, cells[n][0], cells[n][1], -fx, -fz)) return { ok: false, why: 'wall' }; }
  if (d.tall) for (const h of layout.wall) { const hd = def(h.id); if (hd && Array.from({ length: hd.w ?? 1 }, (_, k) => frontCell(P, h.run, h.at + k)).some(([i, j]) => cells.some(([a, b]) => a === i && b === j))) return { ok: false, why: 'covered' }; }
  return { ok: true };
}
export function canPlaceWall(layout: HomeSave, h: Hung, ignore = -1): Fit {
  const P = plan(layout.flat), d = def(h.id); if (!d || d.layer !== 'wall') return { ok: false, why: 'unknown' };
  if (h.run !== 'back' && h.run !== 'right') return { ok: false, why: 'unknown' };
  const w = d.w ?? 1, slots = slotsOf(P, h.run); if (!Number.isInteger(h.at) || h.at < 0 || h.at + w > slots) return { ok: false, why: 'range' };
  const blocked = blockedSlots(P, h.run); if (Array.from({ length: w }, (_, k) => h.at + k).some((s) => blocked.includes(s))) return { ok: false, why: 'blocked' };
  for (let n = 0; n < layout.wall.length; n++) { const o = layout.wall[n], od = def(o.id); if (n === ignore || !od || o.run !== h.run) continue; if (h.at < o.at + (od.w ?? 1) && o.at < h.at + w) return { ok: false, why: 'overlap' }; }
  const tall = new Set<number>(); for (const q of layout.floor) { const e = def(q.id); if (e?.tall) for (const [i, j] of cellsOf(e, q)) tall.add(key(i, j)); }
  for (let k = 0; k < w; k++) { const [i, j] = frontCell(P, h.run, h.at + k); if (tall.has(key(i, j))) return { ok: false, why: 'covered' }; }
  return { ok: true };
}
export function validLayout(l: HomeSave) {
  return PLANS.some((p) => p.id === l.flat) && l.floor.every((p, n) => Number.isInteger(p.i) && Number.isInteger(p.j) && [0, 1, 2, 3].includes(p.rot) && canPlaceFloor(l, p, n).ok) && l.wall.every((h, n) => canPlaceWall(l, h, n).ok);
}
const OLD: Record<string, [string, boolean]> = { sofaR: ['sofaC', false], sofaL: ['sofaC', true], counterL: ['counterC', false] };
/** a home from the save: accepts the V65 single-flat shape (no `flat`, left/right sofas) and only trusts layouts that are legal */
function readOne(x: unknown, flat: string): HomeSave | null {
  try {
    const h = x as HomeSave; if (!h || !Array.isArray(h.floor) || !Array.isArray(h.wall) || !h.style) return null;
    const l: HomeSave = { flat: h.flat ?? flat, floor: h.floor.map((p) => { const o = OLD[p.id]; return o ? { ...p, id: o[0], flip: o[1] || undefined } : p; }), wall: h.wall, style: h.style };
    return validLayout(l) ? l : null;
  } catch { return null; }
}
export const readHome = (x: unknown): HomeSave | null => readOne(x, 'starter');
/** the save's homes (old saves hold one starter-flat layout directly); anything illegal is dropped and the default is used when entered */
export function readHomes(x: unknown): HomesSave {
  const out: HomesSave = { at: 'starter', by: {} };
  try {
    const s = x as HomesSave | HomeSave | null | undefined; if (!s || typeof s !== 'object') return out;
    if ('by' in s && s.by && typeof s.by === 'object') { for (const p of PLANS) { const h = readOne(s.by[p.id], p.id); if (h && h.flat === p.id) out.by[p.id] = h; } if (PLANS.some((p) => p.id === s.at)) out.at = s.at; }
    else { const h = readOne(s, 'starter'); if (h) out.by.starter = h; }
  } catch { /* fall back to the defaults */ }
  return out;
}
/** every anchor, rotation and mirroring where the item can go right now */
export function fits(layout: HomeSave, id: string, colour = 0, ignore = -1): { i: number; j: number; rot: 0 | 1 | 2 | 3; flip: boolean }[] {
  const P = plan(layout.flat), out: { i: number; j: number; rot: 0 | 1 | 2 | 3; flip: boolean }[] = [];
  for (let i = 0; i < P.cols; i++) for (let j = 0; j < P.rows; j++) for (const rot of [0, 1, 2, 3] as const) for (const flip of [false, true]) if (canPlaceFloor(layout, { id, i, j, rot, flip, colour }, ignore).ok) out.push({ i, j, rot, flip });
  return out;
}
export const cellRect = (p: Plan, i: number, j: number) => ({ x0: p.x0 + i, x1: p.x0 + i + 1, z0: p.z0 + j, z1: p.z0 + j + 1 });
/** collision boxes for the half walls, columns and furniture the avatar cannot walk through (rugs are flat and walkable) */
export function blockers(l: HomeSave) {
  const P = plan(l.flat), out: { x0: number; x1: number; z0: number; z1: number }[] = [];
  for (const q of P.parts) out.push(q.axis === 'x' ? { x0: P.x0 + q.at - 0.05, x1: P.x0 + q.at + 0.05, z0: P.z0 + q.from, z1: P.z0 + q.to } : { x0: P.x0 + q.from, x1: P.x0 + q.to, z0: P.z0 + q.at - 0.05, z1: P.z0 + q.at + 0.05 });
  for (const [i, j] of P.posts) out.push(cellRect(P, i, j));
  for (const p of l.floor) { const d = def(p.id); if (d && d.layer === 'floor') for (const [i, j] of cellsOf(d, p)) out.push(cellRect(P, i, j)); }
  return out;
}
/** where an item's model goes: the middle of its back edge, and the yaw that turns its +x along its width and +z toward its front */
export function pose(P: Plan, d: ItemDef, p: { i: number; j: number; rot: number }) {
  const [ax, az] = ALONG[p.rot], [fx, fz] = FWD[p.rot], w = bounds(d).w, cx = P.x0 + p.i + 0.5, cz = P.z0 + p.j + 0.5;
  const off = d.cells.some(([u, v]) => v === 0 && partBehind(P, p.i + ax * u, p.j + az * u, -fx, -fz)) ? 0.05 : 0;   // backed onto a half wall: stand clear of it
  return { x: cx - fx * (0.5 - off) + ax * (w / 2 - 0.5), z: cz - fz * (0.5 - off) + az * (w / 2 - 0.5), yaw: Math.atan2(fx, fz) };
}
/** the middle of a wall slot run and the yaw of a hung item, on the wall surface */
export function wallPose(P: Plan, d: ItemDef, h: Hung) {
  const c = h.at + (d.w ?? 1) / 2;
  return h.run === 'back' ? { x: P.x0 + c, z: P.z0, yaw: 0 } : { x: P.x0 + P.cols, z: P.z0 + c, yaw: -Math.PI / 2 };
}
const F = (id: string, i: number, j: number, rot: 0 | 1 | 2 | 3 = 0, colour = 0, flip?: boolean): Placed => ({ id, i, j, rot, colour, ...(flip ? { flip } : {}) });
const W = (id: string, run: RunId, at: number, colour = 0): Hung => ({ id, run, at, colour });
/** what each home starts with */
export function defaultHome(flat = 'starter'): HomeSave {
  const P = plan(flat), style = { floor: P.floor, wall: P.wall };
  if (flat === 'loft') return { flat, style, floor: [
    F('toilet', 0, 0), F('shower', 2, 0), F('counter3', 4, 0, 0, 4), F('fridge', 7, 0, 0, 1), F('island', 4, 2, 0, 4), F('dining4', 0, 4), F('rugL', 5, 4, 0, 3), F('sofa3d', 6, 3, 0, 3), F('coffeeg', 6, 4), F('tvw', 6, 6, 2), F('arml', 9, 4, 1, 1),
    F('bed2u', 9, 0, 0, 3), F('nightd', 8, 0), F('nightd', 11, 0), F('wardrobe2', 8, 2), F('plant', 3, 3), F('palm', 11, 6)],
    wall: [W('art1', 'back', 3), W('art1', 'back', 11, 1), W('neon', 'right', 0)] } as HomeSave;
  if (flat === 'penthouse') return { flat, style, floor: [
    F('counter3p', 10, 0, 1, 1), F('fridge', 10, 3, 1, 1), F('islandL', 6, 1, 0, 1), F('dining6', 2, 0), F('sofaCd', 3, 4, 0, 3, true), F('coffeem', 3, 6), F('arml', 7, 6, 1, 1), F('tvl', 3, 8, 2), F('rugP', 1, 5, 0, 2), F('piano', 12, 6), F('fire', 15, 5, 1),
    F('bed4p', 11, 0, 0, 1), F('nightd', 14, 0), F('wardrobe2', 14, 2), F('statue', 1, 3), F('cheval', 15, 8, 1), F('palm', 15, 4), F('fig', 0, 8), F('flampa', 6, 8)],
    wall: [W('clock', 'back', 5), W('art1', 'back', 10), W('mirror', 'back', 11), W('sconce', 'back', 0), W('art1', 'right', 0)] } as HomeSave;
  return { flat, style, floor: [F('counter2', 0, 0), F('fridge', 2, 0), F('sofa2', 3, 0), F('nightstand', 5, 0, 0, 1), F('shelf1', 5, 1, 1), F('plant', 5, 2, 1), F('armchair', 4, 2, 0, 1), F('bed1', 6, 0, 0, 2), F('wardrobe2', 8, 0, 1), F('desk', 8, 3, 1), F('rugS', 3, 1, 0, 4), F('shower', 0, 4, 3)],
    wall: [W('art2', 'back', 3), W('art1', 'right', 3, 1)] };
}
/** the placement of a floor item nearest to a point on the floor (fx, fz in cells from the corner), preferring a rotation and mirroring; `ok` false means nothing fits near the point and `p` is just where it would sit under the cursor */
export function snapFloor(layout: HomeSave, id: string, colour: number, pref: number, flip: boolean, fx: number, fz: number, ignore = -1): { p: Placed; ok: boolean } {
  const P = plan(layout.flat), d = def(id), naive: Placed = { id, i: Math.min(P.cols - 1, Math.max(0, Math.floor(fx))), j: Math.min(P.rows - 1, Math.max(0, Math.floor(fz))), rot: ((pref % 4 + 4) % 4) as 0 | 1 | 2 | 3, flip: flip || undefined, colour };
  if (!d) return { p: naive, ok: false };
  let best: Placed | null = null, bs = 1.7;
  for (let i = 0; i < P.cols; i++) for (let j = 0; j < P.rows; j++) for (const rot of [0, 1, 2, 3] as const) for (const fl of [false, true]) {
    const q: Placed = { id, i, j, rot, flip: fl || undefined, colour }, cells = cellsOf(d, q), mx = cells.reduce((a, c) => a + c[0] + 0.5, 0) / cells.length, mz = cells.reduce((a, c) => a + c[1] + 0.5, 0) / cells.length;
    const sc = Math.hypot(mx - fx, mz - fz) + (rot === naive.rot ? 0 : 0.5) + (fl === flip ? 0 : 0.35);
    if (sc < bs && canPlaceFloor(layout, q, ignore).ok) { bs = sc; best = q; }
  }
  return best ? { p: best, ok: true } : { p: naive, ok: canPlaceFloor(layout, naive, ignore).ok };
}
/** the wall slot nearest to a point along a wall (`at` in slots from the wall's start) */
export function snapWall(layout: HomeSave, id: string, colour: number, run: RunId, at: number, ignore = -1): { h: Hung; ok: boolean } {
  const P = plan(layout.flat), d = def(id), w = d?.w ?? 1, base = Math.min(slotsOf(P, run) - w, Math.max(0, Math.round(at - w / 2)));
  for (const k of [0, 1, -1, 2, -2]) { const h: Hung = { id, run, at: base + k, colour }; if (canPlaceWall(layout, h, ignore).ok) return { h, ok: true }; }
  return { h: { id, run, at: base, colour }, ok: false };
}
export { ITEMS };
