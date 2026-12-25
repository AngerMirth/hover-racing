/**
 * TESTING ONLY: shortcuts to things that take many races to reach, for the debug panel. Each one drives the game's real rules, so what is on screen afterwards is what
 * a player would have got by playing there: races are decided by the same simulation the other leagues use, and pay, bills, loans and seasons follow as usual.
 */
import { rivalPace } from '../core/adaptive.ts';
import { bondOf, newBond, remember } from './people.ts';
import { type Topic, quietTopic, ring, EXCHANGES } from './calls.ts';
import { moodOf } from './people.ts';
import { advance, currentSeason, nextRound, playerLeague } from './advance.ts';
import { playRound, simulateLeagueRound } from './simulate.ts';
import { FEUD } from './rival.ts';
import { money } from '../core/parts.ts';
import { newDamage, repairPlan } from '../race/damage.ts';
import { addRepairs, levelOf, seasonLeft, accessOf, ensureAssets, ensureEcon, offers, payDay, running, settleTerms, signDeal, syncMoney, termNow } from './finance.ts';
import { type Offer, coverOf, minorSlots, sign, blocker, emergencyLoan, extensionOf } from './sponsors.ts';
import { lockReason, CATALOGUE } from '../core/parts.ts';
import type { SaveGame } from '../core/types.ts';

/** signs the safe deal that pays best into every empty slot */
function fillSlots(save: SaveGame) {
  for (;;) {
    const e = ensureEcon(save), lvl = accessOf(save).lvl;
    const best = offers(save).filter((o) => o.style === 'safe' && !blocker(e, o, lvl)).sort((a, b) => b.fee - a.fee)[0];
    if (!best || !signDeal(save, best)) return;
  }
}
/** every signed sponsor (safe deals are signed first if there are none) reaches Partner */
export function toPartner(save: SaveGame): string {
  const e = ensureEcon(save); if (!e.contracts.length) fillSlots(save);
  for (const c of e.contracts) e.bond[c.company] = Math.max(70, e.bond[c.company] ?? 0);
  syncMoney(save);
  const parts = Object.values(CATALOGUE).filter((p) => p.partner && !lockReason(p, accessOf(save))).map((p) => p.name);
  return `Partner with all ${e.contracts.length} sponsors.${parts.length ? ` Partner parts now open: ${parts.join(', ')}.` : ' None of them is a parts maker open to this league, so there is no Partner part yet.'}`;
}
export function offerExtensions(save: SaveGame): string {
  const e = ensureEcon(save); if (!e.contracts.length) fillSlots(save);
  for (const c of e.contracts) if (!c.extended) c.extend = extensionOf(c);
  return 'Every sponsor is offering to extend. See the Sponsors window.';
}
export function setImage(save: SaveGame, image: number): string {
  ensureEcon(save).image = image; delete ensureEcon(save).talks;
  return `You are now known as ${image > 0 ? 'a clean driver' : image < 0 ? 'a hard racer' : 'nobody in particular'}. New offers reflect it.`;
}
/** a public feud with someone on your grid (someone other than your lifelong rival) */
export function startFeud(save: SaveGame): string {
  const w = save.world!, me = save.career.driver.id, who = currentSeason(w).grids[playerLeague(w)].find((id) => id !== me && id !== w.rivalId && (w.heat?.[id] ?? 0) < FEUD);
  if (!who) return 'There is nobody left to fall out with.';
  (w.heat ??= {})[who] = FEUD; return `A public feud with ${w.drivers[who].name} has started.`;
}

/**
 * Plays the next round without driving it, with your car finishing in `place` (1 = the win). Returns false when the season has no rounds left
 * or the team has folded.
 */
export function skipRace(save: SaveGame, place: number): boolean {
  if (!save.world || ensureEcon(save).folded || !nextRound(save.world)) return false;
  if (currentSeason(save.world).phase === 'between') save.world = advance(save.world, { type: 'travelToNext' }).world;
  const w = save.world, me = save.career.driver.id, lid = playerLeague(w), round = nextRound(w)!.round.id, year = currentSeason(w).year;
  const base = simulateLeagueRound(w, lid, round), order = base.order.filter((id) => id !== me), at = Math.max(1, Math.min(order.length + 1, place));
  order.splice(at - 1, 0, me);
  save.world = playRound(w, { [lid]: { order, dnf: base.dnf.filter((id) => id !== me) } }).world;
  payDay(save, round, { place: at, start: at, contacts: 0, scraps: 1, penalty: false, fastest: at === 1 }, year);
  settleTerms(save); return true;
}
/** skips on until the next quarterly bill has been paid */
export function skipTerm(save: SaveGame, place: number): number {
  const term = termNow(save); let n = 0;
  while (skipRace(save, place)) { n++; if (termNow(save) !== term) break; }
  return n;
}
export function skipSeason(save: SaveGame, place: number): number { let n = 0; while (skipRace(save, place)) n++; return n; }

/** spends the bank down to nothing and past it, so the lender steps in (or, the fourth time, the team folds) */
export function goBroke(save: SaveGame): string {
  const a = ensureAssets(save), e = ensureEcon(save), per = running(save);
  a.ledger.push({ day: save.world?.day ?? 0, text: 'Testing: cash removed', amount: -100_000 - a.cash, kind: 'test' }); a.cash = -100_000;
  const lent = emergencyLoan(e, a.cash, per * 3);
  if (lent) { a.cash += lent; a.ledger.push({ day: save.world?.day ?? 0, text: 'Emergency loan', amount: lent, kind: 'loan' }); }
  syncMoney(save);
  return e.folded ? 'The lender refused: the team has folded.' : `Broke. The lender has stepped in (${e.loan!.taken} of 3).`;
}

/** put an insurer's cover deal on the team, of either kind, without waiting for one to be offered (it replaces any cover already signed) */
export function signCover(save: SaveGame, form: 'cover' | 'pool'): string {
  const e = ensureEcon(save), lvl = levelOf(save);
  e.contracts = e.contracts.filter((c) => c.perk !== 'cover' && c.perk !== 'pool');
  if (e.contracts.filter((c) => c.role === 'minor').length >= minorSlots(lvl)) e.contracts.splice(e.contracts.findIndex((c) => c.role === 'minor'), 1);
  const o: Offer = { company: 'nightingale', role: 'minor', style: 'safe', fee: 35_000, win: 10_000, podium: 0, target: 'clean', bonus: 5_000, perk: form };
  e.contracts = e.contracts.filter((c) => c.company !== o.company);
  sign(e, o, lvl, seasonLeft(save)); syncMoney(save);
  const w = coverOf(o, lvl, false, seasonLeft(save));
  return `Nightingale Mutual signed: ${form === 'pool' ? `a season pool of ${money(w.pool)}` : `up to ${money(w.race)} of repairs every race`}.`;
}
/** the repair bill of a truly bad race (every part more than half broken), put through your cover as a real one would be */
export function crashBill(save: SaveGame): string {
  const nr = save.world && nextRound(save.world); if (!nr) return 'No race left this season.';
  const b = save.career.team.entries[0].build, d = newDamage(b); d.em = d.em.map(() => 0.4); for (const k of Object.keys(d.aero) as (keyof typeof d.aero)[]) d.aero[k] = 0.4; d.ctl = 0.4;
  const cost = repairPlan(b, d).cost, r = addRepairs(save, currentSeason(save.world!).year, nr.round.id, cost);
  return `A ${money(cost)} repair bill: cover paid ${money(r.covered)}, ${money(r.billed)} goes on the quarterly bill.`;
}

/** Test how the field behaves for a driver of a given pace, without having to earn it on track (it drifts again as you race). */
export function setPace(save: SaveGame, index: number): string {
  save.career.adapt = { index };
  return `The field now treats you as ${index ? `${Math.round(index * 100)}% quicker than the reference driver` : 'a new driver'}: the best rival aims for ${Math.round(rivalPace(index, save.career.league, 1) * 1000) / 10}% of the reference lap.`;
}

/** the rival rings about something that "happened": the memory is added as if it had, then the call */
export function rivalCall(save: SaveGame, what: Topic | 'quiet'): string {
  const w = save.world!, b = bondOf(w, w.rivalId!), at = { season: currentSeason(w).year, round: 'Testing round', circuit: 'Kestrel Ridge' };
  delete b.call; delete b.talked;
  const kind = what === 'blame' ? { fault: 'you' as const } : what === 'unsure' ? { fault: 'unsure' as const } : what === 'sorry' || what === 'shrug' ? { fault: 'them' as const } : null;
  const m = kind ? remember(b, { kind: 'contact', heavy: true, ...kind, ...at }) : what === 'clean' ? remember(b, { kind: 'cleanFight', fault: 'none', ...at }) : what === 'gloat' ? remember(b, { kind: 'theyBeat', fault: 'none', ...at }) : what === 'sore' ? remember(b, { kind: 'youBeat', fault: 'none', ...at }) : undefined;
  let topic: Topic = what === 'quiet' ? quietTopic(moodOf(b)) : what === 'sorry' && moodOf(b) === 'bitter' ? 'shrug' : what;
  if (!ring(w, topic, m?.id)) { b.said = b.said.filter((id) => !EXCHANGES.some((e) => e.id === id && e.topic === topic)); ring(w, topic, m?.id); } // testing may hear them again
  return 'Your rival is calling.';
}
export function rivalFeels(save: SaveGame, how: 'bitter' | 'warm' | 'fresh' | 'week'): string {
  const w = save.world!, b = bondOf(w, w.rivalId!);
  if (how === 'fresh') { (w.bonds ??= {})[w.rivalId!] = newBond(currentSeason(w).year); return 'The rivalry is back to how a career starts.'; }
  if (how === 'week') { delete b.talked; return 'You can ring them again.'; }
  Object.assign(b.feel, how === 'bitter' ? { resentment: 85, trust: 5, friendship: 8, respect: 30 } : { resentment: 8, trust: 72, friendship: 68, respect: 72 });
  return how === 'bitter' ? 'They are furious with you. Expect no room.' : 'You are on good terms. Expect a clean fight.';
}
