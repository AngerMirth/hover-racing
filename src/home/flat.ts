import type { ItemDef, Layout, Run } from './slots.ts';
import type { Box } from './walk.ts';

/**
 * The starter flat: a living room with a kitchen along the back wall and a bedroom beyond a partition wall with a doorway. The camera looks in from the front left, so the back and
 * right walls stand and the front and left sides are open. Metres; the floor is y = 0.
 */
export const FLAT = {
  id: 'starter',
  name: 'Starter flat',
  /** the walkable floor */
  room: { x0: -4, x1: 5.2, z0: -3, z1: 3 } as Box,
  /** the partition between the rooms: a half wall at the back (z -3..0), open at the front so the two rooms run into each other */
  partition: { x: 2.0, t: 0.2, door: [0, 3] as [number, number], h: 1.15 },
  spawn: { x: -1.2, z: 1.6, yaw: 0.6 },
  runs: [
    { id: 'living-back', x: -4, z: -3, ax: 1, az: 0, slots: 6, wallBlocked: [0, 1] },
    { id: 'part-a', x: 2.0, z: -3, ax: 0, az: 1, slots: 3 },
    { id: 'bed-back', x: 2.2, z: -3, ax: 1, az: 0, slots: 3 },
    { id: 'bed-right', x: 5.2, z: -3, ax: 0, az: 1, slots: 6 },
  ] as Run[],
  /** what the flat is furnished with to begin with */
  layout: [
    { run: 'living-back', at: 0, item: 'kitchen' }, { run: 'living-back', at: 2, item: 'fridge' }, { run: 'living-back', at: 3, item: 'sofa' }, { run: 'living-back', at: 5, item: 'endtable' },
    { run: 'living-back', at: 3, item: 'art2' },
    { run: 'part-a', at: 0, item: 'bookshelf' }, { run: 'part-a', at: 1, item: 'plant' }, { run: 'part-a', at: 2, item: 'armchair' },
    { run: 'bed-back', at: 0, item: 'bed' }, { run: 'bed-back', at: 2, item: 'nightstand' }, { run: 'bed-back', at: 0, item: 'art2' },
    { run: 'bed-right', at: 0, item: 'wardrobe' }, { run: 'bed-right', at: 3, item: 'desk' }, { run: 'bed-right', at: 3, item: 'art1' },
  ] as Layout,
};

/** everything that can be put on a wall. Widths are in slots; depth is how far the item stands out (m). */
export const ITEMS: ItemDef[] = [
  { id: 'kitchen', name: 'Kitchen counter', layer: 'floor', w: 2, depth: 0.65 },
  { id: 'fridge', name: 'Fridge', layer: 'floor', w: 1, depth: 0.7, tall: true },
  { id: 'sofa', name: 'Sofa', layer: 'floor', w: 2, depth: 0.95 },
  { id: 'armchair', name: 'Armchair', layer: 'floor', w: 1, depth: 0.9 },
  { id: 'endtable', name: 'End table', layer: 'floor', w: 1, depth: 0.5 },
  { id: 'bookshelf', name: 'Bookshelf', layer: 'floor', w: 1, depth: 0.38, tall: true },
  { id: 'plant', name: 'Plant', layer: 'floor', w: 1, depth: 0.55 },
  { id: 'bed', name: 'Bed', layer: 'floor', w: 2, depth: 2.05 },
  { id: 'nightstand', name: 'Nightstand', layer: 'floor', w: 1, depth: 0.5 },
  { id: 'wardrobe', name: 'Wardrobe', layer: 'floor', w: 2, depth: 0.62, tall: true },
  { id: 'desk', name: 'Desk', layer: 'floor', w: 2, depth: 0.75 },
  { id: 'art1', name: 'Small picture', layer: 'wall', w: 1, depth: 0.05 },
  { id: 'art2', name: 'Wide picture', layer: 'wall', w: 2, depth: 0.05 },
];
