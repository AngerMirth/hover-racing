import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../src/core/build.ts';
import { newDamage, repairPlan } from '../src/race/damage.ts';
import { aeroPart } from '../src/core/parts.ts';
import { type Offer, asksFor, coverDamage, coverOf, newEcon, poolOf, sign } from '../src/world/sponsors.ts';

const insurer = (perk: 'cover' | 'pool'): Offer => ({ company: 'nightingale', role: 'minor', style: 'safe', fee: 35_000, win: 10_000, podium: 0, target: 'clean', bonus: 5_000, perk });

test('a damaged part costs the share of it that is broken; only a lost part is bought new', () => {
  const b = PRESETS[0].build, d = newDamage(b), price = aeroPart(b, 'frontWing').price;
  d.aero.frontWing = 0.6; assert.ok(Math.abs(repairPlan(b, d).cost - price * 0.4) < 1000);
  d.aero.frontWing = 0; assert.equal(repairPlan(b, d).cost, price);
});

test('per-race cover pays up to its limit each weekend, and what is unused is lost', () => {
  const e = newEcon(); sign(e, insurer('cover'), 0);
  const limit = coverOf(insurer('cover'), 0, false).race;
  assert.equal(coverDamage(e, 'r1', 100_000, 0), 100_000);
  assert.equal(coverDamage(e, 'r1', 900_000, 0), limit - 100_000, 'qualifying and race share the weekend limit');
  assert.equal(coverDamage(e, 'r2', 900_000, 0), limit);
});

test('a season pool pays any one race in full until it runs out, and is smaller if signed late', () => {
  const e = newEcon(); sign(e, insurer('pool'), 0);
  const size = coverOf(insurer('pool'), 0, false).pool;
  assert.equal(coverDamage(e, 'r1', 700_000, 0), 700_000);
  assert.equal(coverDamage(e, 'r2', 900_000, 0), size - 700_000);
  assert.equal(coverDamage(e, 'r3', 50_000, 0), 0); assert.equal(poolOf(e, e.contracts[0], 0).left, 0);
  const late = newEcon(); sign(late, insurer('pool'), 0, 0.25);
  assert.ok(poolOf(late, late.contracts[0], 0).size < size / 3);
});

test('a counter-offer can ask for more cover', () => { assert.ok(asksFor(insurer('cover')).includes('cover')); assert.ok(!asksFor({ ...insurer('cover'), perk: 'pit' }).includes('cover')); });
