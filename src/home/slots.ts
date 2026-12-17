/**
 * The home's decoration slots. A wall (a "run") is a row of 1 m slots. Every item is a whole number of slots wide, so a 2-slot sofa fits in either pair of a 3-slot run and a 1-slot table
 * takes the slot that is left. There are two layers on a run: the floor (furniture) and the wall (pictures, shelves), which only interact through `tall` furniture covering the wall
 * above it and through architecture (a window) blocking slots. Pure data and rules: no three.js, so it is testable and the save only has to hold a list of placements.
 */
export const SLOT = 1;
export type Layer = 'floor' | 'wall';

export interface Run {
  id: string;
  /** where slot 0 starts, on the wall surface (metres) */
  x: number; z: number;
  /** unit vector along the run; items face the room, which is the left-hand perpendicular (-az, ax) */
  ax: number; az: number;
  slots: number;
  /** slots that architecture takes on the wall layer (a window) */
  wallBlocked?: number[];
}
export interface ItemDef { id: string; name: string; layer: Layer; /** width in slots */ w: number; /** how far it stands out from the wall (m) */ depth: number; /** reaches the wall layer above it, so nothing can hang there */ tall?: boolean }
export interface Placement { run: string; at: number; item: string }
export type Layout = Placement[];
export type Fit = { ok: true } | { ok: false; why: 'unknown' | 'range' | 'blocked' | 'overlap' | 'covered' };

export const normal = (r: Run) => ({ x: -r.az, z: r.ax });
const find = <T extends { id: string }>(list: T[], id: string) => list.find((q) => q.id === id);

/** can `item` go into `run` starting at slot `at`, given what is already placed? `ignore` is a placement being moved. */
export function canPlace(runs: Run[], defs: ItemDef[], layout: Layout, run: string, at: number, item: string, ignore?: Placement): Fit {
  const r = find(runs, run), d = find(defs, item);
  if (!r || !d || !Number.isInteger(at)) return { ok: false, why: 'unknown' };
  if (at < 0 || at + d.w > r.slots) return { ok: false, why: 'range' };
  const mine = (a: number, w: number) => a < at + d.w && at < a + w;
  if (d.layer === 'wall' && (r.wallBlocked ?? []).some((s) => s >= at && s < at + d.w)) return { ok: false, why: 'blocked' };
  for (const p of layout) {
    if (p === ignore || p.run !== run) continue;
    const q = find(defs, p.item); if (!q) continue;
    if (q.layer === d.layer) { if (mine(p.at, q.w)) return { ok: false, why: 'overlap' }; }
    else if (mine(p.at, q.w) && (d.layer === 'wall' ? q.tall : d.tall)) return { ok: false, why: 'covered' };
  }
  return { ok: true };
}
/** the layout with the item added, or null when it does not fit */
export function place(runs: Run[], defs: ItemDef[], layout: Layout, run: string, at: number, item: string): Layout | null {
  return canPlace(runs, defs, layout, run, at, item).ok ? [...layout, { run, at, item }] : null;
}
export const remove = (layout: Layout, run: string, at: number, layer: Layer, defs: ItemDef[]): Layout => layout.filter((p) => !(p.run === run && p.at === at && find(defs, p.item)?.layer === layer));
/** every starting slot where the item fits on this run: what the decorating screen highlights */
export function freeFits(runs: Run[], defs: ItemDef[], layout: Layout, run: string, item: string): number[] {
  const r = find(runs, run), d = find(defs, item), out: number[] = [];
  if (r && d) for (let a = 0; a + d.w <= r.slots; a++) if (canPlace(runs, defs, layout, run, a, item).ok) out.push(a);
  return out;
}
/** are all placements legal together? (a saved layout is checked on load) */
export const validLayout = (runs: Run[], defs: ItemDef[], layout: Layout) => layout.every((p, i) => canPlace(runs, defs, layout.filter((_, j) => j !== i), p.run, p.at, p.item).ok);

/** world pose of a placed item: the point on the wall under its middle, and the yaw that turns the item's +x along the wall and +z into the room */
export function pose(r: Run, at: number, d: ItemDef) {
  const c = (at + d.w / 2) * SLOT;
  return { x: r.x + r.ax * c, z: r.z + r.az * c, yaw: Math.atan2(-r.az, r.ax) };
}
/** the floor rectangle an item occupies, for collision (items are axis-aligned) */
export function footprint(r: Run, at: number, d: ItemDef) {
  const p = pose(r, at, d), n = normal(r), cx = p.x + n.x * d.depth / 2, cz = p.z + n.z * d.depth / 2;
  const hx = Math.abs(r.ax) * d.w * SLOT / 2 + Math.abs(n.x) * d.depth / 2, hz = Math.abs(r.az) * d.w * SLOT / 2 + Math.abs(n.z) * d.depth / 2;
  return { x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz };
}
