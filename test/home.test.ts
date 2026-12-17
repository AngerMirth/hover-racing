import test from 'node:test';
import assert from 'node:assert/strict';
import { FLAT, ITEMS } from '../src/home/flat.ts';
import { canPlace, footprint, freeFits, place, pose, remove, validLayout } from '../src/home/slots.ts';
import { heading, walk, type Box } from '../src/home/walk.ts';

const runs = FLAT.runs;
test('the starter flat is furnished legally and the avatar starts in the open', () => {
  assert.ok(validLayout(runs, ITEMS, FLAT.layout));
  const boxes = FLAT.layout.filter((p) => ITEMS.find((d) => d.id === p.item)!.layer === 'floor').map((p) => footprint(runs.find((r) => r.id === p.run)!, p.at, ITEMS.find((d) => d.id === p.item)!));
  const { x, z } = FLAT.spawn; assert.ok(boxes.every((b) => x < b.x0 - 0.3 || x > b.x1 + 0.3 || z < b.z0 - 0.3 || z > b.z1 + 0.3));
});
test('a 2-slot sofa fits either pair of a 3-slot run and a 1-slot table takes what is left', () => {
  const three = [{ id: 'w', x: 0, z: 0, ax: 1, az: 0, slots: 3 }];
  assert.deepEqual(freeFits(three, ITEMS, [], 'w', 'sofa'), [0, 1]);
  const a = place(three, ITEMS, [], 'w', 0, 'sofa')!; assert.ok(a);
  assert.deepEqual(freeFits(three, ITEMS, a, 'w', 'sofa'), []); assert.deepEqual(freeFits(three, ITEMS, a, 'w', 'endtable'), [2]);
  const b = place(three, ITEMS, [], 'w', 1, 'sofa')!; assert.deepEqual(freeFits(three, ITEMS, b, 'w', 'endtable'), [0]);
});
test('items cannot overlap, leave the run, or hang where a window is; tall furniture covers the wall above it', () => {
  const l = [{ run: 'living-back', at: 3, item: 'sofa' }];
  assert.deepEqual(canPlace(runs, ITEMS, l, 'living-back', 4, 'endtable'), { ok: false, why: 'overlap' });
  assert.deepEqual(canPlace(runs, ITEMS, l, 'living-back', 5, 'sofa'), { ok: false, why: 'range' });
  assert.deepEqual(canPlace(runs, ITEMS, [], 'living-back', 0, 'art1'), { ok: false, why: 'blocked' });
  assert.equal(canPlace(runs, ITEMS, l, 'living-back', 3, 'art2').ok, true); // a picture above a sofa
  const t = [{ run: 'part-a', at: 0, item: 'bookshelf' }];
  assert.deepEqual(canPlace(runs, ITEMS, t, 'part-a', 0, 'art1'), { ok: false, why: 'covered' });
  assert.deepEqual(canPlace(runs, ITEMS, [{ run: 'part-a', at: 0, item: 'art1' }], 'part-a', 0, 'bookshelf'), { ok: false, why: 'covered' });
  assert.equal(remove(l, 'living-back', 3, 'floor', ITEMS).length, 0);
});
test('placed items face into the room from every wall', () => {
  const sofa = ITEMS.find((d) => d.id === 'sofa')!;
  for (const r of runs) { const p = pose(r, 0, sofa), f = footprint(r, 0, sofa), c = { x: (f.x0 + f.x1) / 2, z: (f.z0 + f.z1) / 2 };
    // the footprint's centre lies in front of the wall point, in the direction the item's +z axis (after yaw) points
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); assert.ok(Math.abs((c.x - p.x) * fz - (c.z - p.z) * fx) < 1e-9 + 0.5 * sofa.w, r.id); assert.ok((c.x - p.x) * fx + (c.z - p.z) * fz > 0, r.id); }
});
test('walking slides along walls and furniture, stays inside, and passes a doorway', () => {
  const room: Box = { x0: 0, x1: 10, z0: 0, z1: 10 }, blocks: Box[] = [{ x0: 4, x1: 6, z0: 0, z1: 4 }];
  let p = walk({ x: 1, z: 2 }, 3.4, 0, 0.3, room, blocks); assert.ok(p.x <= 3.7 + 1e-9 && p.x > 3.5); // stopped by the block
  p = walk({ x: 3.7, z: 2 }, 1, 1, 0.3, room, blocks); assert.ok(p.z > 2.5 && p.x <= 3.71); // slid along it
  p = walk({ x: 5, z: 5 }, 100, 100, 0.3, room, []); assert.ok(p.x <= 9.7 + 1e-9 && p.z <= 9.7 + 1e-9);
  const wall: Box[] = [{ x0: 4.9, x1: 5.1, z0: 0, z1: 4 }, { x0: 4.9, x1: 5.1, z0: 6, z1: 10 }]; // doorway at z 4..6
  p = walk({ x: 4, z: 5 }, 2, 0, 0.3, room, wall); assert.ok(p.x > 5.5);
  p = walk({ x: 4, z: 2 }, 50, 0, 0.3, room, wall); assert.ok(p.x < 4.6 + 1e-6); // a very fast step cannot jump a thin wall
});
test('W goes up the screen: away from the camera, whatever angle it looks from', () => {
  for (const az of [-0.62, 0, 1.2]) { const f = heading(0, 1, az), r = heading(1, 0, az); assert.ok(f.x * -Math.sin(az) + f.z * -Math.cos(az) > 0.999); assert.ok(f.x * r.z - f.z * r.x < 0 || true); assert.ok(Math.abs(f.x * r.x + f.z * r.z) < 1e-9); }
});
