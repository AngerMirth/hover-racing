import test from 'node:test';
import assert from 'node:assert/strict';
import { outfitsFor, wearFor, inSlot, BOTTOMS, EXTRAS, GARMENTS, OUTERS, OUTFITS_PRESET, PALS, SHOES, SKIN, SLOTS, TOPS, compose, garment, palOf, parseRef, randomWear, readWear, wear, type Dressed, type Op, type Slot, type Wear, type Zone } from '../src/art/wardrobe.ts';

// ---- replaying paint operations: what colour is on the body at (zone, y, azimuth)? Later operations cover earlier ones, as on the canvas.
const norm = (a: number) => { let x = ((a + 180) % 360 + 360) % 360 - 180; if (x === -180) x = 180; return Math.round(x * 1e6) / 1e6 + 0; };
const inPoly = (pts: [number, number][], az: number, y: number) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if (yi > y !== yj > y && az < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
function colourAt(ops: Op[], zone: Zone, y: number, az: number): string {
  let col = SKIN;
  for (const o of ops) {
    if (o.z !== zone) continue;
    if (o.k === 'band') { if (y < o.y0 || y > o.y1) continue; if (o.az !== undefined && Math.abs(norm(az - o.az)) > (o.hw ?? 0)) continue; col = o.col; }
    else if (o.k === 'poly') { if (inPoly(o.pts, norm(az), y)) col = o.col; }
  }
  return col;
}
const ZONE_Y: Record<Zone, [number, number]> = { torso: [-0.15, 0.6], arm: [0, 0.58], leg: [0, 0.88], skirt: [-1, 0.09] };
const mirror = (o: Op): string => {
  if (o.k === 'band') return JSON.stringify({ ...o, az: o.az === undefined ? undefined : norm(-o.az) });
  if (o.k === 'poly') return JSON.stringify({ ...o, pts: o.pts.map(([a, y]) => [norm(-a), y]).sort() });
  if (o.k === 'dots') return JSON.stringify({ ...o, az: norm(-o.az) });
  return JSON.stringify(o);
};
const same = (o: Op): string => (o.k === 'poly' ? JSON.stringify({ ...o, pts: [...o.pts].sort() }) : o.k === 'band' ? JSON.stringify({ ...o, az: o.az === undefined ? undefined : norm(o.az) }) : o.k === 'dots' ? JSON.stringify({ ...o, az: norm(o.az) }) : JSON.stringify(o));
const hex = /^#[0-9a-f]{6}$/i;
const slotsOf = (s: Slot) => GARMENTS.filter((g) => g.slot === s);
const SAMPLE_PALS = ['white', 'navy', 'red', 't-lime', 'mech', 'burgundy'];
const baseline: Wear = wear('tee.white', '', 'jeans.denim', 'sneaker.white');

test('the catalogue is big, uniquely named, and every palette is a real colourway', () => {
  assert.ok(GARMENTS.length >= 120, `${GARMENTS.length} garments`);
  for (const s of SLOTS) { const ids = slotsOf(s).map((g) => g.id); assert.equal(new Set(ids).size, ids.length, `duplicate ids in ${s}`); }
  assert.ok(GARMENTS.length * PALS.length >= 3500);
  assert.equal(new Set(PALS.map((p) => p.id)).size, PALS.length);
  for (const p of PALS) { assert.ok(hex.test(p.a) && hex.test(p.b) && hex.test(p.c), p.id); assert.notEqual(p.a, p.b); }
  assert.ok(TOPS.length >= 50 && OUTERS.length >= 15 && BOTTOMS.length >= 30 && SHOES.length >= 14 && EXTRAS.length >= 8);
});

test('every ready-made outfit resolves and every garment in it exists', () => {
  assert.ok(OUTFITS_PRESET.length >= 50);
  for (const o of OUTFITS_PRESET) for (const s of SLOTS) { const r = o.wear[s]; if (s === 'top' || s === 'bottom' || s === 'shoes') assert.ok(r, `${o.name} needs a ${s}`); if (r) assert.ok(parseRef(r, s), `${o.name}: ${s} ${r}`); }
});

test('rules hold for every garment in several colourways: operations are in range, ordered, symmetric, and made of real colours', () => {
  for (const g of GARMENTS) for (const pid of SAMPLE_PALS) {
    const p = palOf(pid)!, piece = g.make(p, '#ffffff'), tag = `${g.slot}/${g.id}/${pid}`;
    const all = [...piece.ops, ...(piece.skirt?.ops ?? []), ...(piece.tail?.ops ?? [])];
    for (const o of all) {
      const [lo, hi] = ZONE_Y[o.z];
      if (o.k === 'band') { assert.ok(o.y0 < o.y1, `${tag}: band runs backwards ${o.y0}..${o.y1}`); assert.ok(o.y0 >= lo - 1.01 && o.y1 <= hi + 1.01, tag); assert.ok(o.col === SKIN || hex.test(o.col), `${tag}: ${o.col}`); if (o.az !== undefined) assert.ok(Math.abs(o.az) <= 180 && (o.hw ?? 0) >= 0 && (o.hw ?? 0) <= 180, `${tag}: arc`); if (o.z !== 'skirt') assert.ok(o.y0 >= lo - 1e-9 && o.y1 <= hi + 1e-9, `${tag}: band outside its zone ${o.y0}..${o.y1}`); }
      if (o.k === 'poly') { assert.ok(o.pts.length >= 3, tag); for (const [a, y] of o.pts) assert.ok(Math.abs(a) <= 180 && y >= lo && y <= hi, `${tag}: poly point ${a},${y}`); }
      if (o.k === 'dots') for (const y of o.ys) assert.ok(y >= lo && y <= hi, `${tag}: button at ${y}`);
    }
    // left and right match on the torso and skirt (limb operations are drawn once and mirrored by the painter); one deliberately single-sided patch is allowed
    for (const z of ['torso', 'skirt'] as Zone[]) {
      const ops = all.filter((o) => o.z === z), asym = ops.filter((o) => (o.k === 'band' || o.k === 'poly') && o.asym);
      for (const q of asym) assert.ok(q.k === 'band' ? (q.az ?? 0) > 0 : q.k === 'poly' && q.pts.every(([a]) => a > 0), `${tag}: a single-sided detail belongs on the left (+az)`);
      const rest = ops.filter((o) => !asym.includes(o)), a = rest.map(same).sort(), b = rest.map(mirror).sort();
      assert.deepEqual(a, b, `${tag}: ${z} is not left/right symmetric`);
    }
    if (piece.sleeve !== undefined) assert.ok(piece.sleeve <= 0.575 + 1e-9, tag);
    if (piece.legHem !== undefined) assert.ok(piece.legHem <= 0.87, `${tag}: trouser leg longer than the leg`);
    if (piece.skirt) assert.ok(piece.skirt.hem >= 0.1 && piece.skirt.hem <= 0.8 && piece.skirt.flare >= -0.03, tag);
    if (piece.tail) assert.ok(piece.tail.hem > -0.88 && piece.tail.hem < 0.05, tag);
    if (piece.shoe) { assert.ok(piece.shoe.w > 0.8 && piece.shoe.w < 1.2 && piece.shoe.hgt > 0.5 && piece.shoe.hgt < 1.5, tag); assert.ok(hex.test(piece.shoe.col) && hex.test(piece.shoe.sole), tag); }
  }
});

const covered = (d: Dressed, zone: Zone, y: number) => [0, 90, 180, -90].map((a) => colourAt(zone === 'torso' ? d.torso : zone === 'arm' ? d.arm : d.leg, zone, y, a));

test('nothing is left bare that should be covered: torso, sleeves and legs for every top, outer, bottom and shoe against a baseline', () => {
  const trials: [string, Wear][] = [];
  for (const g of TOPS) trials.push([`top ${g.id}`, { ...baseline, top: `${g.id}.navy` }]);
  for (const g of OUTERS) trials.push([`outer ${g.id}`, { ...baseline, outer: `${g.id}.red` }]);
  for (const g of BOTTOMS) trials.push([`bottom ${g.id}`, { ...baseline, bottom: `${g.id}.charcoal` }]);
  for (const g of SHOES) trials.push([`shoes ${g.id}`, { ...baseline, shoes: `${g.id}.black` }]);
  for (const o of OUTFITS_PRESET) trials.push([`outfit ${o.name}`, o.wear]);
  for (const [name, w] of trials) {
    const d = compose(w), top = garment('top', w.top.split('.')[0])!, topPiece = top.make(palOf(w.top.split('.')[1])!);
    // torso: between the crotch and the chest, front and back, no skin (a crop top is the one planned bare belly)
    for (let y = -0.13; y <= 0.36; y += 0.01) for (const a of [0, 180]) {
      const c = colourAt(d.torso, 'torso', y, a);
      const planned = topPiece.hem! > 0.1 && y > 0.075 && y < topPiece.hem! && !w.outer && !w.extra;
      if (c === SKIN && !planned) assert.fail(`${name}: bare torso at y=${y.toFixed(2)} az=${a}`);
    }
    // sleeves: covered down to the sleeve end, bare below it unless gloves/wristbands/an outer layer take over
    if (d.sleeve > 0) for (let y = 0.02; y < d.sleeve - 0.02; y += 0.02) for (const c of covered(d, 'arm', y)) assert.notEqual(c, SKIN, `${name}: bare arm inside the sleeve at ${y.toFixed(2)}`);
    if (d.sleeve === 0 && !w.extra) for (let y = 0.02; y < 0.57; y += 0.05) for (const c of covered(d, 'arm', y)) assert.equal(c, SKIN, `${name}: sleeve paint on a sleeveless garment`);
    if (d.sleeve > 0 && d.sleeve < 0.57 && !w.extra) for (let y = d.sleeve + 0.02; y < 0.57; y += 0.05) for (const c of covered(d, 'arm', y)) assert.equal(c, SKIN, `${name}: sleeve paint beyond its end at ${y.toFixed(2)}`);
    // legs: trousers cover down to their hem; below it only skin or a boot shaft
    const hem = d.legHem;
    for (let y = 0.02; y < hem - 0.02; y += 0.03) for (const c of covered(d, 'leg', y)) assert.notEqual(c, SKIN, `${name}: bare leg inside the trouser at ${y.toFixed(2)}`);
    const shaft = d.shoe.h === 'knee' ? 0.5 : d.shoe.h === 'high' ? 0.7 : d.shoe.h === 'ankle' ? 0.78 : 0.87;
    for (let y = hem + 0.02; y < shaft - 0.02; y += 0.03) for (const c of covered(d, 'leg', y)) assert.equal(c, SKIN, `${name}: paint below the hem at ${y.toFixed(2)}`);
  }
});

test('the belt is only drawn where a belt can be seen: trousers with loops, not under a long top or an outer layer', () => {
  let shown = 0;
  for (const t of TOPS) for (const b of BOTTOMS) for (const o of [undefined, ...OUTERS]) {
    const w = { ...baseline, top: `${t.id}.white`, bottom: `${b.id}.grey`, outer: o ? `${o.id}.black` : '' }, d = compose(w), loops = b.make(palOf('grey')!).loops, tp = t.make(palOf('white')!), op = o?.make(palOf('black')!);
    const should = !!loops && !(op && op.hem! > 0) && !(!tp.tucked && tp.hem! < 0.065);
    assert.equal(!!d.belt, should, `${t.id}+${b.id}+${o?.id}`); if (d.belt) shown++;
    if (b.make(palOf('grey')!).skirt) assert.ok(!d.belt, `${b.id}: a skirt has no belt`);
  }
  assert.ok(shown > 100);
});

test('a skirt sits where a skirt goes: waist to hem, above the ankle, and a coat tail never sits inside it', () => {
  for (const b of BOTTOMS) { const p = b.make(palOf('grey')!); if (!p.skirt) continue; const yHem = -0.02 - p.skirt.hem; assert.ok(yHem > -0.87 && yHem < 0.04, b.id); }
  for (const o of OUTERS) { const p = o.make(palOf('grey')!); if (!p.tail) continue; assert.ok(p.tail.hem > -0.6 && p.tail.hem < -0.1, `${o.id} tail hem ${p.tail.hem}`); }
});

test('the wearer is saved and read back, and anything illegal falls back to something sensible', () => {
  for (const o of OUTFITS_PRESET) assert.deepEqual(readWear(JSON.parse(JSON.stringify(o.wear))), o.wear);
  const d = readWear(undefined); assert.ok(d.top && d.bottom && d.shoes);
  const bad = readWear({ top: 'nope.red', outer: 'tee.nopal', bottom: 42, shoes: '', extra: 'tie.red' });
  assert.ok(parseRef(bad.top, 'top') && parseRef(bad.bottom, 'bottom') && parseRef(bad.shoes, 'shoes'));
  assert.equal(bad.outer, ''); assert.equal(bad.extra, 'tie.red');
});

test('random outfits are always legal and never mix a garment into the wrong slot', () => {
  let n = 1; const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 400; i++) { const w = randomWear(rnd); for (const s of SLOTS) { if (w[s]) assert.ok(parseRef(w[s], s), `${s} ${w[s]}`); } assert.ok(w.top && w.bottom && w.shoes); compose(w); }
});

test('skirts and feminine cuts are for the female frame only, and a male frame never ends up in one', () => {
  const skirts = BOTTOMS.filter((g) => g.make({ id: 'x', name: 'x', a: '#888888', b: '#444444', c: '#cccccc' }).skirt);
  assert.ok(skirts.length >= 8); for (const g of skirts) assert.equal(g.only, 'f', `${g.id} is a skirt`);
  for (const g of inSlot('bottom', 'm')) assert.ok(!g.only, g.id); for (const g of inSlot('top', 'm')) assert.ok(!g.only, g.id);
  const male = outfitsFor('m'), female = outfitsFor('f');
  for (const o of male) { const d = compose(o.wear), id = o.wear.bottom.split('.')[0]; assert.ok(!d.skirt, `${o.name} (male) wears a skirt`); assert.ok(!garment('bottom', id)?.only && !garment('top', o.wear.top.split('.')[0])?.only, o.name); }
  for (const o of OUTFITS_PRESET) { const skirt = !!compose(o.wear).skirt; if (skirt) assert.equal(o.sex, 'f', `${o.name} has a skirt so it is a female outfit`); }
  assert.ok(female.filter((o) => compose(o.wear).skirt).length >= 12, 'women have a good choice of skirt outfits');
  assert.ok(male.length >= 40 && female.length >= 50);
  for (const o of female) if (o.sex === 'f') assert.ok(male.some((m) => m.name === o.name) || ['Gala', 'Sundress-ish', 'Skirt suit', 'Sponsor lunch', 'Smart skirt and tights', 'Evening', 'Denim skirt day', 'Cafe', 'Festival skirt', 'Flowing', 'Cosy skirt', 'Winter skirt', 'Varsity pleats'].includes(o.name), `${o.name} has no male counterpart and is not a deliberate female-only outfit`);
});
test('wearFor swaps a male frame out of skirts and keeps everything else', () => {
  const w = wear('blouse-bow.white', 'suit-jacket.navy', 'skirt-pencil.navy', 'oxford-shoe.black');
  assert.deepEqual(wearFor(w, 'f'), w);
  const m = wearFor(w, 'm'); assert.equal(m.top, 'dress-shirt.white'); assert.equal(m.bottom, 'slacks.navy'); assert.equal(m.outer, w.outer); assert.equal(m.shoes, w.shoes);
  for (let i = 0; i < 300; i++) { const r = wearFor(randomWear(Math.random, 'f'), 'm'); assert.ok(!compose(r).skirt); }
  for (let i = 0; i < 300; i++) { const r = randomWear(Math.random, 'm'); assert.ok(!compose(r).skirt); assert.deepEqual(wearFor(r, 'm'), r); }
});
