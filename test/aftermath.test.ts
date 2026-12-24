import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MECHANIC, OWNER, reactions, resultKind, rivalMood, setting, type AfterFacts } from '../src/world/aftermath.ts';

const facts = (o: Partial<AfterFacts> = {}): AfterFacts => ({
  place: 8, start: 8, of: 16, round: 'Round 1', circuit: 'Kestrel', seed: 0, top: [], rival: { name: 'R', place: 14, gap: 9, clashed: false },
  damage: [], repairs: 0, pits: 0, money: [], total: 0, notes: [], champ: { pos: 8, of: 16, points: 4, gained: 4 }, seasonOver: false, ...o,
});

test('a top-three finish goes to the podium, everything else to the garage', () => {
  for (const place of [1, 2, 3]) assert.equal(setting(facts({ place })), 'podium');
  for (const place of [4, 16, null]) assert.equal(setting(facts({ place })), 'garage');
});

test('the rival only speaks after a clash or a close finish', () => {
  assert.equal(rivalMood(facts()), null);
  assert.equal(rivalMood(facts({ rival: { name: 'R', place: 14, gap: 9, clashed: true } })), 'clash');
  assert.equal(rivalMood(facts({ rival: { name: 'R', place: 7, gap: 0.4, clashed: false } })), 'beatYou');
  assert.equal(rivalMood(facts({ rival: { name: 'R', place: 10, gap: -3, clashed: false } })), 'beaten');
  assert.equal(rivalMood(facts({ place: null, rival: { name: 'R', place: 2, gap: null, clashed: false } })), null);
  assert.equal(rivalMood(facts({ rival: null })), null);
  assert.equal(reactions(facts()).some((l) => l.who === 'rival'), false);
});

test('the owner answers to how the race went and the mechanic to the car', () => {
  assert.equal(resultKind(facts({ place: 1 })), 'win');
  assert.equal(resultKind(facts({ place: 6, start: 14 })), 'climb');
  assert.equal(resultKind(facts({ place: 13, start: 5 })), 'poor');
  assert.equal(resultKind(facts({ place: null })), 'dnf');
  const [owner, mech] = reactions(facts({ damage: ['Front wing damaged'] }));
  assert.ok(OWNER.solid.includes(owner.text));
  assert.match(mech.text, /front wing damaged/);
  assert.ok(MECHANIC.clean.includes(reactions(facts())[1].text));
});

test('the same result two rounds running is not met with the same words', () => {
  for (const place of [1, 2, 8, 15, null]) {
    const a = reactions(facts({ place, seed: 4 })), b = reactions(facts({ place, seed: 5 }));
    assert.notEqual(a[0].text, b[0].text); assert.notEqual(a[1].text, b[1].text);
  }
});

test('every line has its parts filled in', () => {
  for (const damage of [[], ['Front wing lost'], ['Front wing lost', '2 emitters lost', 'Diffuser damaged']]) for (let seed = 0; seed < 6; seed++)
    for (const l of reactions(facts({ damage, seed }))) assert.ok(l.text.length > 10 && !l.text.includes('{'), l.text);
});
