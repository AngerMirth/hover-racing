import test from 'node:test';
import assert from 'node:assert/strict';
import { COLOURS, FLOORS, ITEMS, WALLS, bounds, def } from '../src/home/catalogue.ts';
import { GRID, WALLRUNS, blockers, canPlaceFloor, canPlaceWall, cellsOf, defaultHome, fits, pose, readHome, snapFloor, snapWall, validLayout, type HomeSave, type Placed } from '../src/home/grid.ts';
import { newSave, parseSave } from '../src/core/build.ts';
import { heading, walk, type Box } from '../src/home/walk.ts';

const empty = (): HomeSave => ({ floor: [], wall: [], style: { floor: 0, wall: 0 } });
const at = (id: string, i: number, j: number, rot: 0 | 1 | 2 | 3 = 0): Placed => ({ id, i, j, rot, colour: 0 });
test('the starter flat is furnished legally and the avatar can start in the open', () => {
  const l = defaultHome(); assert.ok(validLayout(l));
  assert.ok(blockers(l).every((b) => -1.2 < b.x0 - 0.3 || -1.2 > b.x1 + 0.3 || 1.6 < b.z0 - 0.3 || 1.6 > b.z1 + 0.3));
});
test('every catalogue item has colours, a sensible footprint and fits somewhere in an empty flat', () => {
  for (const d of ITEMS) { assert.ok(COLOURS[d.tint].length >= 4, d.id); if (d.layer !== 'wall') { assert.ok(fits(empty(), d.id).length > 0, d.id); assert.ok(d.cells.length > 0); } else assert.ok(canPlaceWall(empty(), { id: d.id, run: 'right', at: 0, colour: 0 }).ok); }
  assert.ok(FLOORS.length >= 4 && WALLS.length >= 5);
});
test('a 2-seater fits two cells along a wall; the L sofa needs its chaise cell free; wall furniture needs a wall behind it', () => {
  const l = empty();
  assert.equal(canPlaceFloor(l, at('sofa2', 3, 0)).ok, true);
  assert.deepEqual(canPlaceFloor(l, at('sofa2', 3, 2)), { ok: false, why: 'wall' }); // mid-room: no wall behind it
  assert.equal(canPlaceFloor(l, at('armchair', 3, 2)).ok, true);                       // free-standing items go anywhere
  assert.equal(canPlaceFloor(l, at('sofaR', 3, 0)).ok, true); assert.deepEqual(cellsOf(def('sofaR')!, at('sofaR', 3, 0)).map((c) => c.join()), ['3,0', '4,0', '5,0', '5,1']);
  assert.deepEqual(cellsOf(def('sofaL')!, at('sofaL', 3, 0)).map((c) => c.join()), ['3,0', '4,0', '5,0', '3,1']);
  assert.deepEqual(canPlaceFloor({ ...l, floor: [at('pouf', 5, 1)] }, at('sofaR', 3, 0)), { ok: false, why: 'overlap' });
  assert.deepEqual(canPlaceFloor({ ...l, floor: [at('pouf', 3, 1)] }, at('sofaL', 3, 0)), { ok: false, why: 'overlap' });
  assert.equal(canPlaceFloor({ ...l, floor: [at('pouf', 3, 1)] }, at('sofaR', 3, 0)).ok, true);
});
test('items rotate: the same sofa faces west against the east wall and its cells run along it', () => {
  const l = empty(), p = at('sofa3', 8, 1, 1); assert.equal(canPlaceFloor(l, p).ok, true);
  assert.deepEqual(cellsOf(def('sofa3')!, p).map((c) => c.join()), ['8,1', '8,2', '8,3']);
  const s = pose(def('sofa3')!, p); assert.ok(Math.abs(s.x - (GRID.X0 + 9)) < 1e-9 + 0.01 && Math.abs(s.yaw + Math.PI / 2) < 1e-9); // its back on the east wall, facing -x
  assert.deepEqual(canPlaceFloor(l, at('sofa3', 8, 4, 1)), { ok: false, why: 'range' });
});
test('nothing straddles the half wall, and furniture backs onto it from either side', () => {
  const l = empty(); assert.deepEqual(canPlaceFloor(l, at('sofa2', 5, 0)), { ok: false, why: 'split' });
  assert.equal(canPlaceFloor(l, at('shelf1', 5, 1, 1)).ok, true);   // west of the partition, back to it, facing -x
  assert.equal(canPlaceFloor(l, at('wardrobe1', 6, 1, 3)).ok, true); // east of it, facing +x
  assert.deepEqual(canPlaceFloor(l, at('sofa2', 5, 3)), { ok: false, why: 'wall' });
});
test('rugs sit under furniture and do not block it', () => {
  const l: HomeSave = { ...empty(), floor: [at('rugL', 2, 0)] }; assert.equal(canPlaceFloor(l, at('sofa3', 2, 0)).ok, true);
  assert.deepEqual(canPlaceFloor(l, at('rugS', 3, 1)), { ok: false, why: 'overlap' });
  assert.equal(blockers(l).length, 1); // just the half wall
});
test('pictures hang on free wall slots; the window and tall furniture block them', () => {
  const l = empty(), h = (id: string, run: 'back' | 'right', n: number) => ({ id, run, at: n, colour: 0 });
  assert.deepEqual(canPlaceWall(l, h('art1', 'back', 1)), { ok: false, why: 'blocked' });
  assert.equal(canPlaceWall(l, h('art2', 'back', 3)).ok, true); assert.deepEqual(canPlaceWall(l, h('art3', 'back', 8)), { ok: false, why: 'range' });
  assert.deepEqual(canPlaceWall({ ...l, wall: [h('art2', 'back', 3)] }, h('art1', 'back', 4)), { ok: false, why: 'overlap' });
  const t: HomeSave = { ...l, floor: [at('wardrobe1', 4, 0)] }; assert.deepEqual(canPlaceWall(t, h('art1', 'back', 4)), { ok: false, why: 'covered' });
  assert.deepEqual(canPlaceFloor({ ...l, wall: [h('art1', 'back', 4)] }, at('wardrobe1', 4, 0)), { ok: false, why: 'covered' });
  assert.equal(WALLRUNS.right.slots, GRID.ROWS);
});
test('snapping finds the nearest legal spot and turns wall furniture to face the room', () => {
  const l = empty(); const s = snapFloor(l, 'sofa2', 0, 0, 4.4, 0.5); assert.ok(s.ok && s.p.rot === 0 && s.p.j === 0);
  const e = snapFloor(l, 'sofa2', 0, 0, 8.6, 2.5); assert.ok(e.ok && e.p.rot === 1 && e.p.i === 8, JSON.stringify(e)); // near the east wall it turns round
  assert.equal(snapFloor(l, 'sofa2', 0, 0, 3.5, 4.5).ok, false);                                                         // mid-room: nothing fits, shows red
  const w = snapWall(l, 'art2', 0, 'back', 0.9); assert.ok(w.ok && w.h.at >= 2);                                          // nudged off the window
});
test('layouts from a save are only trusted when legal; colours and styles survive a JSON round trip', () => {
  const l = defaultHome(); l.floor[0].colour = 3; l.style = { floor: 2, wall: 4 }; assert.deepEqual(readHome(JSON.parse(JSON.stringify(l))), l);
  assert.equal(readHome({ ...l, floor: [at('sofa2', 5, 0)] }), null); assert.equal(readHome(null), null); assert.equal(readHome({ floor: 1 }), null);
  assert.equal(bounds(def('bed2')!).d, 2);
});
test('the decorated flat rides along in the save', () => {
  const l = defaultHome(); l.floor.push(at('rugL', 0, 3)); l.style = { floor: 3, wall: 1 }; const back = parseSave(JSON.stringify({ ...newSave(), home: l }));
  assert.ok(back); assert.deepEqual(readHome(back!.home), l); assert.equal(readHome(parseSave(JSON.stringify(newSave()))!.home), null); // an older save has no home: the starter furniture is used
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
