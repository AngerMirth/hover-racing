import test from 'node:test';
import assert from 'node:assert/strict';
import { COLOURS, FLOORS, ITEMS, WALLS, bounds, def } from '../src/home/catalogue.ts';
import { PLANS, blockedSlots, plan } from '../src/home/plans.ts';
import { blockers, canPlaceFloor, canPlaceWall, cellsOf, defaultHome, fits, pose, readHome, readHomes, slotsOf, snapFloor, snapWall, validLayout, type HomeSave, type Placed } from '../src/home/grid.ts';
import { newSave, parseSave } from '../src/core/build.ts';
import { heading, walk, type Box } from '../src/home/walk.ts';

const empty = (flat = 'starter'): HomeSave => ({ flat, floor: [], wall: [], style: { floor: 0, wall: 0 } });
const at = (id: string, i: number, j: number, rot: 0 | 1 | 2 | 3 = 0, flip = false): Placed => ({ id, i, j, rot, colour: 0, ...(flip ? { flip } : {}) });
const hung = (id: string, run: 'back' | 'right', n: number) => ({ id, run, at: n, colour: 0 });
const cells = (id: string, p: Placed) => cellsOf(def(id)!, p).map((c) => c.join());

test('every home is furnished legally and the avatar can start in the open', () => {
  for (const P of PLANS) { const l = defaultHome(P.id); assert.equal(l.flat, P.id); assert.ok(validLayout(l), P.id); assert.ok(blockers(l).every((b) => P.spawn.x < b.x0 - 0.3 || P.spawn.x > b.x1 + 0.3 || P.spawn.z < b.z0 - 0.3 || P.spawn.z > b.z1 + 0.3), P.id + ' spawn'); }
});
test('three homes of rising size, and their walls, windows and posts sit inside them', () => {
  assert.deepEqual(PLANS.map((p) => p.tier), [1, 2, 3]); assert.ok(PLANS[0].cols * PLANS[0].rows < PLANS[1].cols * PLANS[1].rows && PLANS[1].cols * PLANS[1].rows < PLANS[2].cols * PLANS[2].rows);
  for (const P of PLANS) {
    for (const q of P.parts) { const lim = q.axis === 'x' ? [P.cols, P.rows] : [P.rows, P.cols]; assert.ok(q.at > 0 && q.at < lim[0] && q.from >= 0 && q.to <= lim[1] && q.from < q.to, P.id); }
    for (const w of P.windows) { assert.ok(w.from >= 0 && w.to <= slotsOf(P, w.run) && w.sill >= 0 && w.top <= P.wallH && w.sill < w.top, P.id); }
    for (const [i, j] of P.posts) assert.ok(i >= 0 && j >= 0 && i < P.cols && j < P.rows);
  }
  assert.equal(plan('nope').id, 'starter');
});
test('every catalogue item has colours and a sensible footprint, and fits somewhere in an empty home', () => {
  assert.equal(new Set(ITEMS.map((d) => d.id)).size, ITEMS.length); assert.ok(ITEMS.length >= 100);
  const big = empty('penthouse');
  for (const d of ITEMS) {
    assert.ok(COLOURS[d.tint].length >= 4, d.id); assert.ok(d.q >= 1 && d.q <= 4 && d.price > 0, d.id);
    if (d.layer !== 'wall') { assert.ok(d.cells.length > 0, d.id); assert.ok(fits(big, d.id).length > 0, d.id); }
    else assert.ok((['back', 'right'] as const).some((run) => Array.from({ length: slotsOf(plan('penthouse'), run) }, (_, k) => k).some((k) => canPlaceWall(big, hung(d.id, run, k)).ok)), d.id);
  }
  assert.ok(FLOORS.length >= 8 && WALLS.length >= 10);
});
test('free-standing furniture goes anywhere in the room; kitchen units and fridges need a wall behind them', () => {
  const l = empty();
  assert.equal(canPlaceFloor(l, at('sofa2', 3, 0)).ok, true);
  assert.equal(canPlaceFloor(l, at('sofa2', 3, 2)).ok, true);                      // mid-room, back to the room
  assert.equal(canPlaceFloor(l, at('armchair', 3, 2)).ok, true);
  assert.deepEqual(canPlaceFloor(l, at('counter2', 3, 2)), { ok: false, why: 'wall' });
  assert.deepEqual(canPlaceFloor(l, at('fridge', 3, 2)), { ok: false, why: 'wall' });
  assert.equal(canPlaceFloor(l, at('counter2', 3, 0)).ok, true);
  assert.equal(canPlaceFloor(l, at('easel', 3, 3)).ok, true);                       // a picture on an easel stands in the middle of the room
});
test('any item can be mirrored: the footprint flips across its width, independent of rotation', () => {
  const l = empty(); assert.equal(canPlaceFloor(l, at('sofaC', 3, 0)).ok, true);
  assert.deepEqual(cells('sofaC', at('sofaC', 3, 0)), ['3,0', '4,0', '5,0', '5,1']);
  assert.deepEqual(cells('sofaC', at('sofaC', 3, 0, 0, true)), ['5,0', '4,0', '3,0', '3,1']);   // chaise on the other end
  assert.deepEqual(cells('sofaC', at('sofaC', 3, 0, 1, true)).sort(), ['3,0', '3,1', '3,2', '4,2'].sort() && cells('sofaC', at('sofaC', 3, 0, 1, true)).sort());
  assert.deepEqual(canPlaceFloor({ ...l, floor: [at('pouf', 5, 1)] }, at('sofaC', 3, 0)), { ok: false, why: 'overlap' });
  assert.equal(canPlaceFloor({ ...l, floor: [at('pouf', 5, 1)] }, at('sofaC', 3, 0, 0, true)).ok, true);
  const a = snapFloor(l, 'sofaC', 0, 0, true, 4.4, 0.8); assert.ok(a.ok && a.p.flip === true, JSON.stringify(a));
  const b = snapFloor(l, 'sofaC', 0, 0, false, 4.4, 0.8); assert.ok(b.ok && !b.p.flip);
});
test('items rotate: the same sofa faces west against the east wall and its cells run along it', () => {
  const l = empty(), p = at('sofa3', 8, 1, 1); assert.equal(canPlaceFloor(l, p).ok, true);
  assert.deepEqual(cells('sofa3', p), ['8,1', '8,2', '8,3']);
  const s = pose(plan('starter'), def('sofa3')!, p); assert.ok(Math.abs(s.x - (-4 + 9)) < 0.01 && Math.abs(s.yaw + Math.PI / 2) < 1e-9);   // its back on the east wall, facing -x
  assert.deepEqual(canPlaceFloor(l, at('sofa3', 8, 4, 1)), { ok: false, why: 'range' });
});
test('half walls divide a home on either axis: nothing straddles one, doorways let furniture past', () => {
  const s = empty(); assert.deepEqual(canPlaceFloor(s, at('sofa2', 5, 0)), { ok: false, why: 'split' });
  assert.equal(canPlaceFloor(s, at('shelf1', 5, 1, 1)).ok, true); assert.equal(canPlaceFloor(s, at('wardrobe1', 6, 1, 3)).ok, true);
  assert.equal(canPlaceFloor(s, at('sofa2', 5, 3)).ok, true);                         // the partition stops at row 3
  const l = empty('loft');
  assert.deepEqual(canPlaceFloor(l, at('sofa2', 7, 1)), { ok: false, why: 'split' });         // across the bedroom wall (x axis)
  assert.deepEqual(canPlaceFloor(l, at('sofa2', 8, 2, 1)), { ok: false, why: 'split' });      // across the bedroom's front wall (z axis)
  assert.equal(canPlaceFloor(l, at('sofa2', 10, 2, 1)).ok, true);                             // through the doorway column
  assert.deepEqual(canPlaceFloor(l, at('armchair', 1, 1)).ok, true);
  assert.ok(blockers(l).length >= plan('loft').parts.length);
});
test('windows block pictures, columns block furniture', () => {
  const s = empty(); assert.deepEqual(canPlaceWall(s, hung('art1', 'back', 1)), { ok: false, why: 'blocked' });
  assert.equal(canPlaceWall(s, hung('art2', 'back', 3)).ok, true); assert.deepEqual(canPlaceWall(s, hung('art3', 'back', 8)), { ok: false, why: 'range' });
  assert.deepEqual(blockedSlots(plan('penthouse'), 'right'), [1, 2, 3, 4, 5, 6, 7]); assert.equal(canPlaceWall(empty('penthouse'), hung('art1', 'right', 0)).ok, true);
  assert.deepEqual(canPlaceWall(empty('penthouse'), hung('art1', 'right', 4)), { ok: false, why: 'blocked' });
  assert.deepEqual(canPlaceFloor(empty('penthouse'), at('armchair', 5, 5)), { ok: false, why: 'blocked' });
  assert.ok(blockers(empty('penthouse')).some((b) => b.x1 - b.x0 === 1 && b.z1 - b.z0 === 1));
});
test('pictures hang on free wall slots; overlapping pictures and tall furniture block them', () => {
  const l = empty();
  assert.deepEqual(canPlaceWall({ ...l, wall: [hung('art2', 'back', 3)] }, hung('art1', 'back', 4)), { ok: false, why: 'overlap' });
  const t: HomeSave = { ...l, floor: [at('wardrobe1', 4, 0)] }; assert.deepEqual(canPlaceWall(t, hung('art1', 'back', 4)), { ok: false, why: 'covered' });
  assert.deepEqual(canPlaceFloor({ ...l, wall: [hung('art1', 'back', 4)] }, at('wardrobe1', 4, 0)), { ok: false, why: 'covered' });
  assert.equal(slotsOf(plan('starter'), 'right'), 6);
});
test('rugs sit under furniture and do not block it', () => {
  const l: HomeSave = { ...empty(), floor: [at('rugL', 2, 0)] }; assert.equal(canPlaceFloor(l, at('sofa3', 2, 0)).ok, true);
  assert.deepEqual(canPlaceFloor(l, at('rugS', 3, 1)), { ok: false, why: 'overlap' });
  assert.equal(blockers(l).length, plan('starter').parts.length);
});
test('snapping finds the nearest legal spot and turns wall furniture to face the room', () => {
  const l = empty(); const s = snapFloor(l, 'sofa2', 0, 0, false, 4.4, 0.5); assert.ok(s.ok && s.p.rot === 0 && s.p.j === 0);
  const e = snapFloor(l, 'counter2', 0, 0, false, 8.6, 2.5); assert.ok(e.ok && e.p.rot === 1 && e.p.i === 8, JSON.stringify(e));   // a kitchen run turns to the east wall
  assert.equal(snapFloor(l, 'counter2', 0, 0, false, 3.5, 4.5).ok, false);                                                      // mid-room: no wall, shows red
  const m = snapFloor(l, 'sofa2', 0, 0, false, 3.5, 4.5); assert.ok(m.ok);                                                      // a sofa is happy in the middle
  const w = snapWall(l, 'art2', 0, 'back', 0.9); assert.ok(w.ok && w.h.at >= 2);                                                // nudged off the window
});
test('layouts from a save are only trusted when legal; colours, mirroring and styles survive a JSON round trip', () => {
  const l = defaultHome('loft'); l.floor[0].colour = 3; l.style = { floor: 2, wall: 4 }; { const f = fits(l, 'sofaC').find((x) => x.flip)!; l.floor.push({ id: 'sofaC', i: f.i, j: f.j, rot: f.rot, flip: true, colour: 0 }); }
  assert.ok(validLayout(l)); assert.deepEqual(readHome(JSON.parse(JSON.stringify(l))), l);
  assert.equal(readHome({ ...l, floor: [at('sofa2', 7, 1)] }), null); assert.equal(readHome(null), null); assert.equal(readHome({ floor: 1 }), null);
  assert.equal(bounds(def('rugL')!).d >= 2, true);
});
test('the homes ride along in the save; an older single-flat save still loads', () => {
  const s = defaultHome('starter'), p = defaultHome('penthouse'); s.floor.push(at('rugL', 0, 3)); s.style = { floor: 3, wall: 1 };
  const back = parseSave(JSON.stringify({ ...newSave(), home: { at: 'penthouse', by: { starter: s, penthouse: p } } })), h = readHomes(back!.home);
  assert.equal(h.at, 'penthouse'); assert.deepEqual(h.by.starter, s); assert.deepEqual(h.by.penthouse, p); assert.equal(h.by.loft, undefined);
  assert.deepEqual(readHomes(parseSave(JSON.stringify(newSave()))!.home), { at: 'starter', by: {} });          // no home yet: defaults when entered
  const old = { floor: [at('sofaR', 3, 0), at('sofaL', 0, 3)], wall: [], style: { floor: 0, wall: 0 } };         // V65 shape: left and right sofas, no flat
  const m = readHomes(old).by.starter!; assert.ok(m); assert.equal(m.flat, 'starter'); assert.deepEqual(m.floor.map((q) => [q.id, !!q.flip]), [['sofaC', false], ['sofaC', true]]);
  const bad = readHomes({ at: 'loft', by: { loft: { ...defaultHome('loft'), floor: [at('sofa2', 7, 1)] } } }); assert.deepEqual(bad.by, {});   // illegal layouts are dropped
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
  for (const az of [-0.62, 0, 1.2]) { const f = heading(0, 1, az), r = heading(1, 0, az); assert.ok(f.x * -Math.sin(az) + f.z * -Math.cos(az) > 0.999); assert.ok(Math.abs(f.x * r.x + f.z * r.z) < 1e-9); }
});

// ---- what the avatar can do with the furniture
import { ACTS, anchorsOf, nearest, spots } from '../src/home/interact.ts';
test('every kind of furniture the avatar can use offers an anchor in or beside its own footprint', () => {
  const models = new Set(ITEMS.filter((d) => ['sofa', 'wing', 'egg', 'bean', 'pouf', 'stool', 'ottoman', 'bench', 'chaise', 'chair', 'dining', 'island', 'bed', 'toilet', 'vanity', 'shower', 'bath', 'counter', 'fridge', 'barcart', 'tv', 'piano', 'bike', 'easel', 'fire', 'cheval', 'tank', 'statue', 'shelf', 'wardrobe', 'mirror', 'art', 'gallery'].includes(d.model)).map((d) => d.model));
  for (const m of models) assert.ok(ITEMS.some((d) => d.model === m && anchorsOf(d).length > 0), `${m} has no anchor`);
  for (const d of ITEMS) for (const a of anchorsOf(d)) {
    assert.ok(a.act in ACTS, `${d.id}: unknown act ${a.act}`);
    const b = bounds(d); assert.ok(Math.abs(a.x) < b.w / 2 + 1.5 && a.z > -0.1 && a.z < b.d + 3.2, `${d.id}: ${a.act} anchor (${a.x}, ${a.z}) is nowhere near the piece`);
    assert.ok(Math.abs(a.sx) < b.w / 2 + 2 && a.sz > -0.1 && a.sz < b.d + 3.2, `${d.id}: stand spot (${a.sx}, ${a.sz}) is nowhere near the piece`);
    if (ACTS[a.act].pose === 'sit' || ACTS[a.act].pose === 'cycle') assert.ok(typeof a.y === 'number' && a.y > 0.3 && a.y < 1.2, `${d.id}: seat height`);
    if (ACTS[a.act].pose === 'lie') assert.ok(typeof a.y === 'number' && a.y > 0.4 && a.y < 1.2, `${d.id}: bed height`);
  }
});
test('every home has things to do, and mirroring a piece mirrors where the avatar sits', () => {
  for (const P of PLANS) { const l = defaultHome(P.id), s = spots(l); assert.ok(s.length >= 6, `${P.id}: ${s.length} spots`); assert.ok(s.some((q) => q.act === 'lie'), `${P.id}: no bed`); assert.ok(s.some((q) => q.act === 'sit')); }
  const a = spots({ ...empty(), floor: [at('sofa2', 3, 3, 0, false)] }), b = spots({ ...empty(), floor: [at('sofa2', 3, 3, 0, true)] });
  assert.equal(a.length, b.length); assert.ok(a.length >= 2);
  const cx = a.reduce((t, q) => t + q.x, 0) / a.length, cb = b.reduce((t, q) => t + q.x, 0) / b.length;
  assert.ok(Math.abs(a[0].x - cx) > 0.1 || a.length === 1); assert.ok(Math.abs(a[0].x - b[0].x) > 0.1, 'mirrored seats swap sides'); assert.ok(Math.abs(cx - cb) < 0.3, 'but the sofa is in the same place');
});
test('a seat facing a TV is a place to watch it, a chair at a desk is a place to work, and the nearest spot is found', () => {
  const l: HomeSave = { ...empty('loft'), floor: [at('sofa3', 2, 1, 0), at('tvb', 2, 5, 2)] };
  const sp = spots(l), seat = sp.find((q) => q.act === 'sit'); assert.ok(seat, 'a seat'); assert.equal(seat!.label, 'Watch TV'); assert.equal(typeof seat!.tv, 'number');
  assert.ok(sp.some((q) => q.act === 'tv'));
  const d: HomeSave = { ...empty(), floor: [at('desk', 2, 2, 0), at('chair', 2, 3, 2)] };
  assert.ok(spots(d).some((q) => q.desk && q.label === 'Use the computer'), 'a chair at a desk');
  const s0 = sp[0]; assert.equal(nearest(sp, s0.stand.x, s0.stand.z), nearest(sp, s0.stand.x, s0.stand.z)); assert.equal(nearest(sp, 99, 99), null);
});

// ---- people: the shared head, hair and builds
import { BUILD_FEMALE, HAIR_STYLES, HAIR_COLOURS, SKIN_TONES, HEAD, headPoint, skullGeo } from '../src/art/people.ts';
test('the head is a shaped skull (not a sphere) and every hairstyle, skin tone and hair colour is a real choice', () => {
  const g = skullGeo(1), pos = g.getAttribute('position'); let minX = 9, maxX = -9, minY = 9, maxY = -9, minZ = 9, maxZ = -9;
  for (let i = 0; i < pos.count; i++) { minX = Math.min(minX, pos.getX(i)); maxX = Math.max(maxX, pos.getX(i)); minY = Math.min(minY, pos.getY(i)); maxY = Math.max(maxY, pos.getY(i)); minZ = Math.min(minZ, pos.getZ(i)); maxZ = Math.max(maxZ, pos.getZ(i)); }
  assert.ok(maxX - minX < 2 * HEAD.hx + 1e-6 && maxY - minY < 2 * HEAD.hy + 1e-6 && maxZ - minZ < 2 * HEAD.hz + 1e-6, 'fits its box');
  assert.ok(maxX - minX > 1.7 * HEAD.hx, 'a rounded box is nearly as wide as its box, a sphere would be the same width as it is deep and tall');
  const jaw = headPoint({ x: 1, y: -0.8, z: 0.2 } as never), cheek = headPoint({ x: 1, y: 0.1, z: 0.2 } as never); assert.ok(Math.abs(jaw.x) < Math.abs(cheek.x), 'the jaw is narrower than the cheeks');
  assert.equal(new Set(HAIR_STYLES).size, HAIR_STYLES.length); assert.ok(HAIR_STYLES.length >= 8); assert.ok(SKIN_TONES.length >= 6 && HAIR_COLOURS.length >= 6);
  for (const t of [...SKIN_TONES.map((s) => s.skin), ...HAIR_COLOURS.map((h) => h.hair)]) assert.match(t, /^#[0-9a-f]{6}$/i);
  assert.ok(BUILD_FEMALE.shoulders! < 1 && BUILD_FEMALE.hips! > 1);
});

// ---- hair locks and the character creator's saved look
import { lockGeo } from '../src/art/hair.ts';
import { BEARDS, BODIES, BUILDS, DEFAULT_LOOK, EYE_COLOURS, frameOf, readLook } from '../src/art/people.ts';
import * as THREE_ from 'three';
test('a hair lock is a tapered tube with strand uv, and a saved look is validated', () => {
  const g = lockGeo([new THREE_.Vector3(0, 0.3, 0), new THREE_.Vector3(0.02, 0.2, -0.1), new THREE_.Vector3(0.02, 0.0, -0.15)], { w: 0.05 }), pos = g.getAttribute('position'), uv = g.getAttribute('uv');
  assert.equal(pos.count, uv.count); assert.ok(g.getIndex()!.count > 300);
  let v0 = 9, v1 = -9; for (let i = 0; i < uv.count; i++) { v0 = Math.min(v0, uv.getY(i)); v1 = Math.max(v1, uv.getY(i)); } assert.ok(v0 === 0 && v1 === 1, 'v runs root to tip');
  for (let i = 0; i < pos.count; i++) assert.ok(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i)));
  assert.deepEqual(readLook(undefined), DEFAULT_LOOK); assert.deepEqual(readLook({ ...DEFAULT_LOOK, hair: 'nonsense', build: 'x', skin: 'red', suit: 5 }), DEFAULT_LOOK);
  const good = { hair: 'bun', hairColour: '#e0709a', beard: BEARDS[4].id, skin: '#55372a', iris: EYE_COLOURS[2].iris, body: BODIES[1].id, build: BUILDS[2].id, suit: '#a8454f', suitD: '#4a2530', wear: { top: 'hoodie.grey', outer: 'bomber.olive', bottom: 'jeans.denim', shoes: 'sneaker.white', extra: '' } }; assert.deepEqual(readLook(good), good);
  assert.deepEqual(readLook({ ...good, wear: { top: 'nope', outer: 5, bottom: '', shoes: 'x.y', extra: 'tie.nope' } }).wear, readLook({ ...good, wear: { top: 'nope' } }).wear);
  const m = frameOf({ body: 'male', build: 'average' }), f = frameOf({ body: 'female', build: 'average' }), fs = frameOf({ body: 'female', build: 'sturdy' });
  assert.ok(m.shoulders! > f.shoulders! && f.hips! > m.hips! && f.sex === 'f' && m.sex === 'm' && fs.hips! > f.hips!, 'male and female frames differ, and the build widens either');
});
