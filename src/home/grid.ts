import { ITEMS, bounds, def, type ItemDef } from './catalogue.ts';

/**
 * The flat as a grid of 1 m cells plus rules for what can go where. Pure (no three.js): the scene, the decorating screen and the save all use it.
 * Cell (i, j) covers x from X0 + i and z from Z0 + j. The camera looks in from the front left, so the north (z = Z0) and east (x = X0 + COLS) walls stand and the west and south sides are open.
 * A half-height partition stands on the line between columns 5 and 6 for the northern three rows (the bedroom side).
 */
export const GRID = { X0: -4, Z0: -3, COLS: 9, ROWS: 6, split: 6, splitRows: 3, wallH: 3, partitionH: 1.15 };
/** the wall layer: pictures and shelves hang on two walls. `blocked` slots are taken by the window. */
export const WALLRUNS = { back: { slots: GRID.COLS, blocked: [0, 1] as number[] }, right: { slots: GRID.ROWS, blocked: [] as number[] } };
export type RunId = keyof typeof WALLRUNS;
export interface Placed { id: string; i: number; j: number; rot: 0 | 1 | 2 | 3; colour: number }
export interface Hung { id: string; run: RunId; at: number; colour: number }
export interface HomeSave { floor: Placed[]; wall: Hung[]; style: { floor: number; wall: number } }
export type Why = 'unknown' | 'range' | 'split' | 'overlap' | 'wall' | 'blocked' | 'covered';
export type Fit = { ok: true } | { ok: false; why: Why };

/** along the item's width and toward its front, for each rotation (0 faces +z, 1 faces -x, 2 faces -z, 3 faces +x) */
export const ALONG: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const FWD: [number, number][] = [[0, 1], [-1, 0], [0, -1], [1, 0]];
const key = (i: number, j: number) => i * 100 + j;

export const cellsOf = (d: ItemDef, p: { i: number; j: number; rot: number }): [number, number][] =>
  d.cells.map(([u, v]) => [p.i + ALONG[p.rot][0] * u + FWD[p.rot][0] * v, p.j + ALONG[p.rot][1] * u + FWD[p.rot][1] * v]);
export const inGrid = (i: number, j: number) => i >= 0 && j >= 0 && i < GRID.COLS && j < GRID.ROWS;
/** is there a wall on the far side of cell (i, j) in direction (dx, dz)? */
export function wallBehind(i: number, j: number, dx: number, dz: number) {
  if (dz === -1 && j === 0) return true;
  if (dx === 1 && i === GRID.COLS - 1) return true;
  if (j < GRID.splitRows && ((dx === 1 && i === GRID.split - 1) || (dx === -1 && i === GRID.split))) return true;
  return false;
}
const crossesSplit = (cells: [number, number][]) => cells.some(([i, j]) => j < GRID.splitRows && i === GRID.split - 1 && cells.some(([a, b]) => a === GRID.split && b === j));
/** which wall slots (run, index) sit directly behind a floor cell's front row: used to hang pictures over furniture */
const frontCell = (run: RunId, k: number): [number, number] => (run === 'back' ? [k, 0] : [GRID.COLS - 1, k]);

export function canPlaceFloor(layout: HomeSave, p: Placed, ignore = -1): Fit {
  const d = def(p.id); if (!d || d.layer === 'wall') return { ok: false, why: 'unknown' };
  const cells = cellsOf(d, p);
  if (!cells.every(([i, j]) => inGrid(i, j))) return { ok: false, why: 'range' };
  if (crossesSplit(cells)) return { ok: false, why: 'split' };
  const taken = new Set<number>(); layout.floor.forEach((q, n) => { const e = def(q.id); if (n === ignore || !e || e.layer !== d.layer) return; for (const [i, j] of cellsOf(e, q)) taken.add(key(i, j)); });
  if (cells.some(([i, j]) => taken.has(key(i, j)))) return { ok: false, why: 'overlap' };
  if (d.wall) { const [fx, fz] = FWD[p.rot]; for (let n = 0; n < d.cells.length; n++) if (d.cells[n][1] === 0 && !wallBehind(cells[n][0], cells[n][1], -fx, -fz)) return { ok: false, why: 'wall' }; }
  if (d.tall) for (const h of layout.wall) { const hd = def(h.id); if (hd && Array.from({ length: hd.w ?? 1 }, (_, k) => frontCell(h.run, h.at + k)).some(([i, j]) => cells.some(([a, b]) => a === i && b === j))) return { ok: false, why: 'covered' }; }
  return { ok: true };
}
export function canPlaceWall(layout: HomeSave, h: Hung, ignore = -1): Fit {
  const d = def(h.id); if (!d || d.layer !== 'wall') return { ok: false, why: 'unknown' };
  const run = WALLRUNS[h.run], w = d.w ?? 1; if (!run || !Number.isInteger(h.at) || h.at < 0 || h.at + w > run.slots) return { ok: false, why: 'range' };
  if (Array.from({ length: w }, (_, k) => h.at + k).some((s) => run.blocked.includes(s))) return { ok: false, why: 'blocked' };
  for (let n = 0; n < layout.wall.length; n++) { const o = layout.wall[n], od = def(o.id); if (n === ignore || !od || o.run !== h.run) continue; if (h.at < o.at + (od.w ?? 1) && o.at < h.at + w) return { ok: false, why: 'overlap' }; }
  const tall = new Set<number>(); for (const q of layout.floor) { const e = def(q.id); if (e?.tall) for (const [i, j] of cellsOf(e, q)) tall.add(key(i, j)); }
  for (let k = 0; k < w; k++) { const [i, j] = frontCell(h.run, h.at + k); if (tall.has(key(i, j))) return { ok: false, why: 'covered' }; }
  return { ok: true };
}
export function validLayout(l: HomeSave) {
  return l.floor.every((p, n) => Number.isInteger(p.i) && Number.isInteger(p.j) && [0, 1, 2, 3].includes(p.rot) && canPlaceFloor(l, p, n).ok) && l.wall.every((h, n) => canPlaceWall(l, h, n).ok);
}
/** a saved home from the outside world is only trusted if it parses and is legal */
export function readHome(x: unknown): HomeSave | null {
  try { const h = x as HomeSave; if (!h || !Array.isArray(h.floor) || !Array.isArray(h.wall) || !h.style) return null; return validLayout(h) ? h : null; } catch { return null; }
}
/** every anchor cell + rotation where the item can go right now (the decorating screen can use this to show where something fits) */
export function fits(layout: HomeSave, id: string, colour = 0, ignore = -1): { i: number; j: number; rot: 0 | 1 | 2 | 3 }[] {
  const out: { i: number; j: number; rot: 0 | 1 | 2 | 3 }[] = [];
  for (let i = 0; i < GRID.COLS; i++) for (let j = 0; j < GRID.ROWS; j++) for (const rot of [0, 1, 2, 3] as const) if (canPlaceFloor(layout, { id, i, j, rot, colour }, ignore).ok) out.push({ i, j, rot });
  return out;
}
export const cellRect = (i: number, j: number) => ({ x0: GRID.X0 + i, x1: GRID.X0 + i + 1, z0: GRID.Z0 + j, z1: GRID.Z0 + j + 1 });
/** collision boxes for the walls and furniture the avatar cannot walk through (rugs are flat and walkable) */
export function blockers(l: HomeSave) {
  const out: { x0: number; x1: number; z0: number; z1: number }[] = [];
  const x = GRID.X0 + GRID.split;
  out.push({ x0: x - 0.1, x1: x + 0.1, z0: GRID.Z0, z1: GRID.Z0 + GRID.splitRows });
  for (const p of l.floor) { const d = def(p.id); if (d && d.layer === 'floor') for (const [i, j] of cellsOf(d, p)) out.push(cellRect(i, j)); }
  return out;
}
/** where an item's model goes: the middle of its back edge, and the yaw that turns its +x along its width and +z toward its front */
export function pose(d: ItemDef, p: { i: number; j: number; rot: number }) {
  const [ax, az] = ALONG[p.rot], [fx, fz] = FWD[p.rot], w = bounds(d).w, cx = GRID.X0 + p.i + 0.5, cz = GRID.Z0 + p.j + 0.5;
  return { x: cx - fx * 0.5 + ax * (w / 2 - 0.5), z: cz - fz * 0.5 + az * (w / 2 - 0.5), yaw: Math.atan2(fx, fz) };
}
/** the middle of a wall slot run and the yaw of a hung item, on the wall surface */
export function wallPose(d: ItemDef, h: Hung) {
  const c = h.at + (d.w ?? 1) / 2;
  return h.run === 'back' ? { x: GRID.X0 + c, z: GRID.Z0, yaw: 0 } : { x: GRID.X0 + GRID.COLS, z: GRID.Z0 + c, yaw: -Math.PI / 2 };
}
const F = (id: string, i: number, j: number, rot: 0 | 1 | 2 | 3, colour = 0): Placed => ({ id, i, j, rot, colour });
/** the furnishing the player starts with */
export function defaultHome(): HomeSave {
  return {
    floor: [F('counter2', 0, 0, 0), F('fridge', 2, 0, 0, 0), F('sofa2', 3, 0, 0), F('nightstand', 5, 0, 0, 1), F('shelf1', 5, 1, 1), F('plant', 5, 2, 1), F('armchair', 4, 2, 0, 1),
      F('bed1', 6, 0, 0, 2), F('wardrobe2', 8, 0, 1), F('desk', 8, 3, 1), F('rugS', 3, 1, 0, 4)],
    wall: [{ id: 'art2', run: 'back', at: 3, colour: 0 }, { id: 'art1', run: 'right', at: 3, colour: 1 }],
    style: { floor: 0, wall: 0 },
  };
}
/** the placement of a floor item nearest to a point on the floor (fx, fz in cells from the corner), preferring rotation `pref`; `ok` false means nothing fits near the point and `p` is just where it would sit under the cursor */
export function snapFloor(layout: HomeSave, id: string, colour: number, pref: number, fx: number, fz: number, ignore = -1): { p: Placed; ok: boolean } {
  const d = def(id); const naive: Placed = { id, i: Math.min(GRID.COLS - 1, Math.max(0, Math.floor(fx))), j: Math.min(GRID.ROWS - 1, Math.max(0, Math.floor(fz))), rot: ((pref % 4 + 4) % 4) as 0 | 1 | 2 | 3, colour };
  if (!d) return { p: naive, ok: false };
  let best: Placed | null = null, bs = 1.7;
  for (let i = 0; i < GRID.COLS; i++) for (let j = 0; j < GRID.ROWS; j++) for (const rot of [0, 1, 2, 3] as const) {
    const q: Placed = { id, i, j, rot, colour }, cells = cellsOf(d, q), mx = cells.reduce((a, c) => a + c[0] + 0.5, 0) / cells.length, mz = cells.reduce((a, c) => a + c[1] + 0.5, 0) / cells.length, sc = Math.hypot(mx - fx, mz - fz) + (rot === naive.rot ? 0 : 0.5);
    if (sc < bs && canPlaceFloor(layout, q, ignore).ok) { bs = sc; best = q; }
  }
  return best ? { p: best, ok: true } : { p: naive, ok: canPlaceFloor(layout, naive, ignore).ok };
}
/** the wall slot nearest to a point along a wall (`at` in slots from the wall's start) */
export function snapWall(layout: HomeSave, id: string, colour: number, run: RunId, at: number, ignore = -1): { h: Hung; ok: boolean } {
  const d = def(id), w = d?.w ?? 1, slots = WALLRUNS[run].slots, base = Math.min(slots - w, Math.max(0, Math.round(at - w / 2)));
  for (const k of [0, 1, -1, 2, -2]) { const h: Hung = { id, run, at: base + k, colour }; if (canPlaceWall(layout, h, ignore).ok) return { h, ok: true }; }
  return { h: { id, run, at: base, colour }, ok: false };
}
export { ITEMS };
