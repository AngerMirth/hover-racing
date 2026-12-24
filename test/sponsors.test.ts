import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSave, parseSave } from '../src/core/build.ts';
import { ensureWorld } from '../src/world/save.ts';
import * as F from '../src/world/finance.ts';
import { configOf } from '../src/world/advance.ts';
import * as cheats from '../src/world/cheats.ts';
import { LOAN_LIMIT, targetMet, blocker, emergencyLoan, fitOf, imageOf, minorSlots, newEcon, payRace, prizeFor, refuses, repay, rivalOf, type RaceFacts } from '../src/world/sponsors.ts';
import { buyMissing, lockReason, CATALOGUE } from '../src/core/parts.ts';
import type { SaveGame } from '../src/core/types.ts';

const fresh = (n = 0) => { const s = ensureWorld(newSave()); s.world!.seed = n * 977 + 13; return s; }; // fixed worlds, so a failure repeats
/** the team a cautious newcomer would put together: safe offers, every slot filled, counting what a perk saves as well as the fee */
const worth = (o: { fee: number; perk?: string }) => o.fee + ({ servicing: 55_000, cooling: 88_000, emitters: 63_000 }[o.perk ?? ''] ?? 0);
function playSafe(s: SaveGame) {
  for (const role of ['major', 'minor', 'minor'] as const) {
    const pick = F.offers(s).filter((o) => o.role === role && o.style === 'safe' && !blocker(s.econ!, o, 0)).sort((a, b) => worth(b) - worth(a))[0];
    assert.ok(pick, `a safe ${role} offer is always there`); assert.ok(F.signDeal(s, pick));
  }
}
const last: RaceFacts = { place: 20, start: 20, contacts: 9, scraps: 12, penalty: true, fastest: false };
const sure = (s: SaveGame) => s.econ!.contracts.reduce((x, c) => x + c.fee, 0) + prizeFor(20, 0);

test('a team that finishes last every race can stay afloat on safe deals, but cannot live on prize money', () => {
  for (let n = 0; n < 40; n++) {
    const s = fresh(n); assert.ok(prizeFor(1, 0) < F.running(s), 'even winning prize money does not cover a race');
    playSafe(s); assert.ok(sure(s) >= F.running(s), `seed ${n}: sure income ${sure(s)} covers running ${F.running(s)}`);
  }
});

test('winning a few races more than finishing 4th is worth about an extra part, not a new car', () => {
  const s = fresh(); playSafe(s);
  const earn = (place: number) => { const e = structuredClone(s.econ!); return payRace(e, `x${place}`, { place, start: 10, contacts: 0, scraps: 0, penalty: false, fastest: false }, 0, () => true, 9)!.total; };
  const extra = earn(1) - earn(4);
  assert.ok(extra > 80_000 && extra < 350_000, `a win is worth ${extra} more than 4th`);
});

test('slots, rivals and a supplier\'s part', () => {
  const s = fresh(); assert.equal(minorSlots(0), 2); assert.equal(minorSlots(4), 4);
  assert.ok(rivalOf('aurelle', 'halberd') && rivalOf('halberd', 'aurelle'));
  const tech = F.offers(s).find((o) => o.role === 'major' && o.supply)!;
  assert.ok(F.signDeal(s, tech)); const b = s.career.team.entries[0].build, [slot, model] = tech.supply!.part.split(':');
  assert.ok(F.carries(b, tech.supply!.part, tech.supply!.qty), `${slot} ${model} is fitted on signing`);
  assert.equal(F.accessOf(s).sponsors[0], tech.company);
  assert.ok(F.offers(s).filter((o) => o.role === 'major').every((o) => blocker(s.econ!, o, 0)), 'only one major');
  const lentOnly = buyMissing(F.ensureAssets(s), b, 0, F.accessOf(s)); assert.ok(lentOnly.ok);
  // take their part off and they keep their money back
  s.econ!.contracts[0].supply = { part: 'engine:nothing:std', qty: 2 };
  const r = payRace(s.econ!, 'k', last, 0, () => false, 9)!; assert.ok(!r.lines.some((l) => l.label.includes('race fee'))); assert.match(r.notes[0], /held back/);
});

test('a race pays once, and leaving a deal costs the exit fee and takes its parts off', () => {
  // a technical deal whose part the team does not own, so leaving it has something to take away
  let s = fresh(), tech: ReturnType<typeof F.offers>[number] | undefined;
  for (let n = 1; !(tech = F.offers(s).find((o) => o.role === 'major' && o.supply && !F.ensureAssets(s).owned[o.supply.part])); n++) s = fresh(n);
  F.signDeal(s, tech);
  assert.ok(payRace(s.econ!, 'r1', last, 0, () => true, 9)); assert.equal(payRace(s.econ!, 'r1', last, 0, () => true, 9), null);
  const a = F.ensureAssets(s), c = s.econ!.contracts[0], cash = a.cash, risk = F.partsAtRisk(s, [c.company]);
  assert.ok(risk.length, 'the warning names what would go');
  const left = F.leaveDeal(s, c.company); assert.ok(left.ok); assert.deepEqual(left.off, risk); assert.equal(a.cash, cash - c.exitFee);
  assert.ok(!F.carries(s.career.team.entries[0].build, tech.supply!.part, tech.supply!.qty));
  assert.ok(!F.offers(s).some((o) => o.company === c.company), 'they do not come back this season');
});

test('a sponsor-only part cannot be run once the deal is gone, even if it was bought', () => {
  const s = fresh(), a = F.ensureAssets(s), p = Object.values(CATALOGUE).find((x) => x.sponsor && !x.partner && x.maker === 'brannoch')!;
  a.owned[p.id] = 1; assert.equal(lockReason(p, F.accessOf(s)), 'sponsor');
  s.econ!.contracts.push({ company: 'brannoch', role: 'minor', style: 'safe', fee: 1, win: 0, podium: 0, target: 'finish', bonus: 0, exitFee: 3, run: 0, met: 0 });
  assert.equal(lockReason(p, F.accessOf(s)), null);
});

test('a sponsor that likes what it sees offers to extend; other deals end with the season', () => {
  const s = fresh(); playSafe(s); const e = s.econ!;
  e.contracts.forEach((c) => (c.target = 'finish'));
  for (let i = 0; i < 9; i++) payRace(e, `r${i}`, { ...last, place: 8, contacts: 1, penalty: false }, 0, () => true, 11 - i);
  const keen = e.contracts.filter((c) => c.extend); assert.ok(keen.length, 'extensions are on the table in the last term');
  assert.ok(keen[0].extend!.fee >= keen[0].fee);
  assert.ok(F.extendDeal(s, keen[0].company));
  const year = e.season; s.world!.seasons.push({ ...structuredClone(s.world!.seasons.at(-1)!), year: year + 1, results: {} });
  F.syncMoney(s);
  assert.deepEqual(s.econ!.contracts.map((c) => c.company), [keen[0].company]); assert.equal(s.econ!.contracts[0].run, 0);
});

test('the lender bails the team out a few times, takes a share of what comes in, and then stops', () => {
  const e = newEcon(1);
  assert.equal(emergencyLoan(e, 100, 0), 0);
  for (let i = 0; i < LOAN_LIMIT; i++) assert.ok(emergencyLoan(e, -200_000, 500_000) >= 700_000);
  assert.ok(!e.folded); const owed = e.loan!.owed; assert.equal(repay(e, 1_000_000), 200_000); assert.equal(e.loan!.owed, owed - 200_000);
  assert.equal(emergencyLoan(e, -1, 0), 0); assert.ok(e.folded);
});

test('a bill the team cannot pay brings the loan, which forces bare-minimum servicing until paid', () => {
  const s = fresh(), a = F.ensureAssets(s); a.cash = 1000;
  const w = s.world!, season = w.seasons.at(-1)!, term = F.nextBill(s)!;
  assert.ok(term);
  const results = (season as unknown as { results: Record<string, unknown> }).results;
  for (const id of configOf(w, season).terms[0].rounds) results[id] = { order: [], dnf: [] };
  assert.equal(F.settleTerms(s), 1);
  assert.ok(s.econ!.loan && a.cash > 0, 'the loan covers the bill and leaves something over');
  assert.equal(s.career.team.entries[0].build.upkeep, 'minimum');
  a.cash += s.econ!.loan!.owed; assert.ok(F.payOffLoan(s)); assert.equal(s.career.team.entries[0].build.upkeep, undefined);
});

test('a save with deals survives a round trip and a broken one is refused', () => {
  const s = fresh(); playSafe(s);
  const back = parseSave(JSON.stringify(s)); assert.ok(back); assert.deepEqual(back!.econ, s.econ);
  const bad = JSON.parse(JSON.stringify(s)); bad.econ.contracts[0].company = 'nobody'; assert.equal(parseSave(JSON.stringify(bad)), null);
});

test('however rough or clean you drive there are safe deals that keep a last-place team afloat', () => {
  for (const image of [-1, 1]) for (let n = 0; n < 40; n++) {
    const s = fresh(n); F.ensureEcon(s).image = image;
    playSafe(s); assert.ok(sure(s) >= F.running(s) * 0.9, `image ${image}, seed ${n}: ${sure(s)} against ${F.running(s)}`);
  }
});

test('driving decides who likes you: tidy firms back a clean driver and turn from a rough one', () => {
  const e = newEcon(); const clean: RaceFacts = { place: 8, start: 8, contacts: 0, scraps: 0, penalty: false, fastest: false };
  assert.equal(imageOf(e), 'open'); assert.equal(fitOf(e, 'nightingale'), 0);
  for (let i = 0; i < 4; i++) payRace(e, `c${i}`, clean, 0, () => true, 9);
  assert.equal(imageOf(e), 'clean'); assert.equal(fitOf(e, 'nightingale'), 1); assert.equal(fitOf(e, 'riot'), -1);
  for (let i = 0; i < 12; i++) payRace(e, `r${i}`, { ...last, place: 8 }, 0, () => true, 9);
  assert.equal(imageOf(e), 'rough'); assert.equal(fitOf(e, 'riot'), 1); assert.ok(refuses(e, 'nightingale'));
});

test('one counter-offer each: the answer is fixed by the save, and a safe offer is never lost by asking', () => {
  const seen = new Set<string>();
  for (let n = 0; n < 60; n++) {
    const s = fresh(n), before = F.offers(s), reload = structuredClone(s);
    for (const o of before) {
      const got = F.haggle(s, o, 'fee')!; seen.add(got); assert.equal(F.haggle(s, o, 'results'), null, 'only the once');
      const after = F.offers(s).find((x) => x.company === o.company && x.role === o.role);
      if (got === 'walk') { assert.notEqual(o.style, 'safe'); assert.equal(after, undefined); }
      else { assert.equal(after!.talk, got); assert.ok(got === 'held' ? after!.fee === o.fee : after!.fee > o.fee); }
    }
    for (const o of before) F.haggle(reload, o, 'fee'); // reloading and asking again gets the same answers
    assert.deepEqual(F.offers(reload), F.offers(s));
  }
  assert.deepEqual([...seen].sort(), ['half', 'held', 'walk', 'yes']);
});

test('Partner brings the maker\u2019s own part, their paint and a stronger perk, and they go if the deal does', () => {
  const s = fresh(), e = F.ensureEcon(s), a = F.ensureAssets(s), part = CATALOGUE['aero:fenders:keepsake'];
  e.contracts.push({ company: 'brannoch', role: 'minor', style: 'safe', fee: 1, win: 0, podium: 0, target: 'finish', bonus: 0, exitFee: 0, perk: 'parts', run: 0, met: 0 });
  assert.equal(lockReason(part, F.accessOf(s)), 'partner'); assert.equal(F.accessOf(s).off!.brannoch, 0.15);
  e.bond.brannoch = 70;
  assert.equal(lockReason(part, F.accessOf(s)), null); assert.equal(F.accessOf(s).off!.brannoch, 0.3); assert.deepEqual(F.accessOf(s).colours, ['brannoch']);
  const car = s.career.team.entries[0].build; a.owned[part.id] = 1; car.aero.fenders = true; car.aeroStyles = { fenders: 'keepsake' };
  F.syncMoney(s); car.livery = 'co-brannoch'; F.syncMoney(s); assert.equal(car.livery, 'co-brannoch');
  assert.ok(F.leaveDeal(s, 'brannoch').ok);
  assert.notEqual(s.career.team.entries[0].build.livery, 'co-brannoch');
  assert.notEqual(s.career.team.entries[0].build.aeroStyles?.fenders, 'keepsake');
  assert.ok(parseSave(JSON.stringify(s)));
});

test('only hard hits count against a driver, and only the ones they drove into', () => {
  const race = { cars: [{ id: 'me', finished: true, bestClean: 60 }], finishOrder: ['me'], events: [
    { time: 1, kind: 'contact', cars: ['me', 'a'], detail: '4.0', by: 'me' }, { time: 2, kind: 'contact', cars: ['a', 'me'], detail: '20.0', by: 'a' }, { time: 3, kind: 'contact', cars: ['me', 'b'], detail: '15.0', by: 'me' }] };
  const f = F.raceFacts(race as unknown as Parameters<typeof F.raceFacts>[0], 'me', 1);
  assert.equal(f.contacts, 1); assert.equal(f.scraps, 2); assert.ok(targetMet('clean', f)); assert.ok(!targetMet('fight', f));
});

test('a team in debt is never trapped in a deal: the lender covers an exit fee it cannot pay, and adds it to the loan', () => {
  const s = fresh(); playSafe(s); const a = F.ensureAssets(s), e = F.ensureEcon(s), c = e.contracts[0];
  a.cash = 0; assert.equal(F.leaveDeal(s, c.company).ok, false, 'not in debt: no help');
  e.loan = { owed: 500_000, taken: 1 }; assert.equal(F.exitPayer(s, c), 'lender');
  assert.ok(F.leaveDeal(s, c.company).ok); assert.equal(a.cash, 0); assert.ok(e.loan.owed > 500_000 + c.exitFee);
});

test('testing shortcuts run the real season: races are paid, bills billed, the season ends, and the lender gives up after three', () => {
  const s = fresh(); playSafe(s); const start = F.ensureAssets(s).cash;
  assert.equal(cheats.skipTerm(s, 10), 3); assert.ok(F.ensureAssets(s).charged.length === 1); assert.ok(F.ensureAssets(s).cash !== start);
  assert.equal(cheats.skipSeason(s, 1), 9); assert.equal(cheats.skipRace(s, 1), false);
  assert.match(cheats.toPartner(s), /Partner/); assert.ok(F.ensureEcon(s).contracts.every((c) => (F.ensureEcon(s).bond[c.company] ?? 0) >= 70));
  for (let i = 0; i < 3; i++) assert.match(cheats.goBroke(s), /stepped in/); assert.match(cheats.goBroke(s), /folded/);
  assert.ok(parseSave(JSON.stringify(s)));
});
