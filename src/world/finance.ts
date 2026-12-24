/** The team's money: what it may buy, the quarterly bills, sponsor and prize income, loans, and keeping the car legal when a deal ends. The sponsorship rules are in sponsors.ts. */
import { LIVERIES, newSave } from '../core/build.ts';
import { CATALOGUE, aeroPart, chassisPart, controlPart, emitterPart, enginePart, newAssets, runningPerRace, unrunnable, money, type Access, type Assets, type Part } from '../core/parts.ts';
import type { Aero, CarBuild, SaveGame } from '../core/types.ts';
import type { MakerId } from '../core/models.ts';
import type { RaceState } from '../race/sim.ts';
import { DEFAULT_CONFIG, leagueOf } from './config.ts';
import { configOf, currentSeason, nextRound, playerLeague } from './advance.ts';
import { leagueStandings } from './standings.ts';
import { COMPANIES, HARD, LOAN_INTEREST, coverDamage, bondLevel, feeOf, prizeFor, counter, emergencyLoan, isMaker, newEcon, offersFor, partnersOf, payRace, perksOf, quit, repay, rollSeason, seasonPrize, sign, type Ask, type CompanyId, type Contract, type Econ, type Offer, type RaceFacts, type Report } from './sponsors.ts';

/** 0 in the Feeder League .. 4 in League 1 */
export function levelOf(save: SaveGame): number {
  const id = save.world ? playerLeague(save.world) : save.career.league, lg = DEFAULT_CONFIG.leagues.find((l) => l.id === id) ?? leagueOf(DEFAULT_CONFIG, 'feeder');
  return Math.max(0, 4 - lg.tier);
}
export function ensureEcon(save: SaveGame): Econ {
  const e = (save.econ ??= newEcon(save.world ? currentSeason(save.world).year : 1));
  // saves from before damage cover had a discount on repairs instead
  for (const c of e.contracts) for (const d of [c, c.extend]) if (d && (d.perk as string) === 'repairs') d.perk = 'cover';
  return e;
}

/** what the team may buy and at what price: its league, its sponsors and the testing switch */
export function accessOf(save: SaveGame): Access {
  const e = ensureEcon(save), a: Access = { lvl: levelOf(save), sponsors: [], early: [], supplied: {}, off: {}, cuts: {}, all: save.unlockAll };
  const cut = (k: 'servicing' | 'cooling' | 'emitters', v: number) => (a.cuts![k] = Math.min(a.cuts![k] ?? 1, v));
  for (const { perk, strong } of perksOf(e)) {
    if (perk === 'servicing') cut('servicing', strong ? 0 : 0.5);
    if (perk === 'cooling') { cut('cooling', 0); if (strong) cut('emitters', 0.5); }
    if (perk === 'emitters') cut('emitters', strong ? 0 : 0.5);
  }
  a.colours = partnersOf(e); a.partners = a.colours.filter((id): id is MakerId => isMaker(id as CompanyId));
  for (const c of e.contracts) {
    if (!isMaker(c.company)) continue;
    a.sponsors.push(c.company);
    if (bondLevel(e.bond[c.company] ?? 0) >= 2) a.early!.push(c.company);
    if (c.supply) a.supplied![c.supply.part] = (a.supplied![c.supply.part] ?? 0) + c.supply.qty;
    a.off![c.company] = Math.max(a.off![c.company] ?? 0, (c.role === 'major' ? 0.25 : 0.15) + (a.partners!.includes(c.company) ? 0.15 : 0));
  }
  return a;
}
const share = (save: SaveGame, p: Contract['perk'], plain: number, partner: number) => Math.min(1, ...perksOf(ensureEcon(save)).filter((x) => x.perk === p).map((x) => (x.strong ? partner : plain)));
/** how long the player's pit stops take, as a share of normal */
export const crewOf = (save: SaveGame) => share(save, 'pit', 0.75, 0.65);
const carOf = (save: SaveGame) => save.career.team.entries[0].build;
/** is a supplier's part on the car */
export function carries(b: CarBuild, part: string, qty: number): boolean {
  const [slot, model] = part.split(':');
  if (slot === 'engine') return b.engines.filter((x) => x === model).length >= Math.min(2, qty);
  if (slot === 'chassis') return b.chassis === model;
  if (slot === 'control') return b.control === model;
  if (slot === 'emitter') return (b.emitterModel ?? 'emitter') === model;
  return slot === 'frame' ? b.frame === model : true;
}
export const running = (save: SaveGame) => runningPerRace(carOf(save), accessOf(save).cuts);

/** a save always carries assets: older saves get them seeded from the current car */
export function ensureAssets(save: SaveGame): Assets {
  if (!save.assets) {
    save.assets = newAssets(carOf(save));
    // terms already finished before the parts system existed are not billed retroactively
    for (const s of save.world?.seasons ?? []) for (const t of configOf(save.world!, s).terms) if (t.rounds.every((r) => s.results[r])) save.assets.charged.push(`${s.year}:${t.id}`);
  }
  return save.assets;
}
const note = (save: SaveGame, text: string, amount: number, kind: NonNullable<Assets['ledger'][number]['kind']>) => {
  const a = ensureAssets(save); a.cash += amount; a.ledger.push({ day: save.world?.day ?? 0, text, amount, kind });
  if (a.ledger.length > 80) a.ledger.splice(0, a.ledger.length - 80);
};

// ---------------------------------------------------------------------------------------------------- keeping the car legal
/** Takes parts the team has lost the right to off the car, putting back the best thing it owns in that place (or nothing, for optional kit). Returns what came off. */
export function refit(b: CarBuild, lost: (p: Part) => boolean, owned: Record<string, number>): string[] {
  const off: string[] = [], base = newSave().career.team.entries[0].build;
  const best = (slot: string, n: number) => Object.entries(owned).filter(([id, q]) => id.startsWith(`${slot}:`) && q >= n && CATALOGUE[id] && !lost(CATALOGUE[id])).map(([id]) => CATALOGUE[id]).sort((x, y) => y.price - x.price)[0]?.id.split(':');
  const gone = (p: Part) => { if (!lost(p)) return false; off.push(p.name); return true; };
  b.grades = { ...b.grades };
  if (gone(chassisPart(b))) { const [, m, g] = best('chassis', 1) ?? ['', base.chassis, 'std']; b.chassis = m as CarBuild['chassis']; b.grades.chassis = g as never; }
  for (const i of [0, 1] as const) if (gone(enginePart(b, i))) { const [, m, g] = best('engine', 1) ?? ['', base.engines[i], 'std']; b.engines[i] = m as CarBuild['engines'][number]; b.grades[i ? 'e1' : 'e0'] = g as never; }
  if (gone(controlPart(b))) { const [, m, g] = best('control', 1) ?? ['', base.control, 'std']; b.control = m as CarBuild['control']; b.grades.control = g as never; }
  if (gone(emitterPart(b))) { const [, m, g] = best('emitter', b.emitters) ?? ['', 'emitter', 'std']; b.emitterModel = m as CarBuild['emitterModel']; b.grades.emitter = (m === 'emitter' ? g : 'std') as never; }
  for (const k of Object.keys(b.aero) as (keyof Aero)[]) {
    if (!b.aero[k] || !gone(aeroPart(b, k))) continue;
    b.aeroStyles = { ...b.aeroStyles, [k]: 'std' }; const std = `aero:${k}:std`; if (!owned[std]) b.aero = { ...b.aero, [k]: false };
  }
  if (b.frame && gone(CATALOGUE[`frame:${b.frame}:std`])) delete b.frame;
  if (b.assist && gone(CATALOGUE[`assist:${b.assist}:std`])) delete b.assist;
  return off;
}
/** what would come off the car if these deals ended */
export function partsAtRisk(save: SaveGame, ids: CompanyId[]): string[] {
  const a = ensureAssets(save), lent = ensureEcon(save).contracts.filter((c) => ids.includes(c.company) && c.supply).map((c) => c.supply!.part);
  return refit(structuredClone(carOf(save)), (p) => (p.sponsor && (ids as string[]).includes(p.maker)) || (lent.includes(p.id) && !a.owned[p.id]), a.owned);
}

/**
 * Brings everything into line after any change: a new season ends the deals that were not extended (and their parts come off), a team in debt may only do minimum servicing,
 * and the car carries its sponsors' names. Returns anything the player should be told.
 */
export function syncMoney(save: SaveGame): string[] {
  const e = ensureEcon(save), a = ensureAssets(save), out: string[] = [], b = carOf(save);
  if (save.world && currentSeason(save.world).year !== e.season) {
    const lent = e.contracts.filter((c) => !c.extended && c.supply).map((c) => c.supply!.part);
    const ended = rollSeason(e, currentSeason(save.world).year);
    if (ended.length) {
      const acc = accessOf(save), off = refit(b, (p) => (p.sponsor && !acc.sponsors.includes(p.maker as never)) || (lent.includes(p.id) && !a.owned[p.id] && !acc.supplied?.[p.id]), a.owned);
      out.push(`Last season's deals have ended: ${ended.map((c) => COMPANIES[c.company].name).join(', ')}.${off.length ? ` Off the car: ${off.join(', ')}.` : ''} New offers are waiting.`);
    }
  }
  if (e.loan) { if ((b.upkeep ?? 'full') === 'full') { b.upkeep = 'minimum'; e.restore = true; } }
  else if (e.restore) { if (b.upkeep === 'minimum') delete b.upkeep; delete e.restore; }
  const names = [...e.contracts].sort((x, y) => Number(y.role === 'major') - Number(x.role === 'major')).map((c) => COMPANIES[c.company].name.toUpperCase());
  b.decals = names;
  // a sponsor's colours come off with the partnership
  const worn = LIVERIES[b.livery]?.company;
  if (!worn) e.paint = b.livery;
  else if (!save.unlockAll && !partnersOf(e).includes(worn as CompanyId)) { b.livery = e.paint ?? 'ember'; out.push(`${COMPANIES[worn as CompanyId].name}\u2019s colours have come off the car.`); }
  return out;
}

// ---------------------------------------------------------------------------------------------------- deals
/** which term of the season it is (0 based): a fresh set of offers each term */
export function termNow(save: SaveGame): number {
  const w = save.world; if (!w) return 0; const nr = nextRound(w), c = configOf(w); if (!nr) return c.terms.length;
  return Math.max(0, c.terms.findIndex((t) => t.rounds.includes(nr.round.id)));
}
export function offers(save: SaveGame): Offer[] {
  const w = save.world; if (!w) return [];
  return offersFor(ensureEcon(save), w.seed, currentSeason(w).year, termNow(save), levelOf(save));
}
/** a supplier's part goes straight on the car: running it is the condition of the deal */
function fitSupply(b: CarBuild, part: string) {
  const [slot, model, grade] = part.split(':'), g = grade as never; b.grades = { ...b.grades };
  if (slot === 'engine') { b.engines = [model, model] as CarBuild['engines']; b.grades.e0 = b.grades.e1 = g; }
  else if (slot === 'chassis') { b.chassis = model as CarBuild['chassis']; b.grades.chassis = g; }
  else if (slot === 'control') { b.control = model as CarBuild['control']; b.grades.control = g; }
  else if (slot === 'emitter') { b.emitterModel = model as CarBuild['emitterModel']; b.grades.emitter = g; }
  else if (slot === 'frame') b.frame = model as CarBuild['frame'];
}
/** one counter-offer on a deal that is on the table */
export function haggle(save: SaveGame, o: Offer, ask: Ask) {
  const w = save.world; if (!w) return null;
  return counter(ensureEcon(save), o, ask, w.seed, currentSeason(w).year, termNow(save));
}
export function signDeal(save: SaveGame, o: Offer): boolean { const ok = sign(ensureEcon(save), o, levelOf(save), seasonLeft(save)); if (ok) { if (o.supply) fitSupply(carOf(save), o.supply.part); syncMoney(save); } return ok; }
export function extendDeal(save: SaveGame, id: CompanyId): boolean { const c = ensureEcon(save).contracts.find((x) => x.company === id); if (!c?.extend) return false; c.extended = true; return true; }
/** who would pay to get out of a deal: the team, the lender (who adds it to the loan) when the team is in debt and cannot, or nobody */
export function exitPayer(save: SaveGame, c: Contract): 'team' | 'lender' | null { return ensureAssets(save).cash >= c.exitFee ? 'team' : ensureEcon(save).loan ? 'lender' : null; }
/** walk out of a deal: pay the exit fee, lose what came with it. A team already in debt is never trapped in a deal it cannot afford to leave. */
export function leaveDeal(save: SaveGame, id: CompanyId): { ok: boolean; off: string[] } {
  const e = ensureEcon(save), a = ensureAssets(save), c = e.contracts.find((x) => x.company === id);
  const payer = c ? exitPayer(save, c) : null; if (!c || !payer) return { ok: false, off: [] };
  const lent = c.supply && !a.owned[c.supply.part] ? c.supply.part : null;
  quit(e, id);
  if (payer === 'team') note(save, `${COMPANIES[id].name}: exit fee`, -c.exitFee, 'sponsor');
  else e.loan!.owed += Math.round(c.exitFee * (1 + LOAN_INTEREST));
  const off = refit(carOf(save), (p) => (p.sponsor && p.maker === id) || p.id === lent, a.owned);
  syncMoney(save); return { ok: true, off };
}
export function payOffLoan(save: SaveGame): boolean {
  const e = ensureEcon(save), a = ensureAssets(save); if (!e.loan || a.cash < e.loan.owed) return false;
  note(save, 'Loan paid off', -e.loan.owed, 'loan'); delete e.loan; syncMoney(save); return true;
}

// ---------------------------------------------------------------------------------------------------- race day
/** what the sponsors and the championship need to know about the player's race */
export function raceFacts(r: RaceState, id: string, start: number): RaceFacts {
  const me = r.cars.find((c) => c.id === id), place = r.finishOrder.indexOf(id) + 1, best = Math.min(...r.cars.map((c) => c.bestClean));
  return {
    place: me?.finished && place ? place : null, start,
    contacts: r.events.filter((e) => e.kind === 'contact' && e.by === id && Number(e.detail) >= HARD).length,
    scraps: r.events.filter((e) => e.kind === 'contact' && e.cars.includes(id) && Number(e.detail) >= HARD).length,
    penalty: r.events.some((e) => e.kind === 'limit' && e.detail === 'penalty' && e.cars[0] === id),
    fastest: !!me && Number.isFinite(best) && me.bestClean === best,
  };
}
/** Pays prize money and sponsors for one race, once, and takes the lender's cut. Also the championship payout after the last round. */
export function payDay(save: SaveGame, roundId: string, f: RaceFacts, year: number): Report | null {
  const e = ensureEcon(save), w = save.world!, s = w.seasons.find((x) => x.year === year)!, b = carOf(save), lvl = levelOf(save);
  const calendar = configOf(w, s).calendar, left = calendar.filter((r) => !s.results[r.id]).length;
  const report = payRace(e, `${year}:${roundId}`, f, lvl, (part, qty) => carries(b, part, qty), left);
  if (!report) return null;
  const prize = report.lines.filter((l) => l.label === 'Series prize money').reduce((x, l) => x + l.amount, 0), name = calendar.find((r) => r.id === roundId)?.name ?? roundId;
  if (prize) note(save, `${name}: prize money`, prize, 'prize');
  if (report.total - prize) note(save, `${name}: sponsors`, report.total - prize, 'sponsor');
  let income = report.total;
  if (!left && !e.paid.includes(`${year}:season`)) {
    const lid = playerLeague(w), pos = leagueStandings(w, s, lid).findIndex((r) => r.driverId === save.career.driver.id) + 1;
    if (pos) { const bonus = seasonPrize(pos, lvl); note(save, `Season ${year} championship payout (${pos}${['st', 'nd', 'rd'][pos - 1] ?? 'th'})`, bonus, 'prize'); report.lines.push({ label: 'Championship payout', amount: bonus }); report.total += bonus; income += bonus; }
    e.paid.push(`${year}:season`);
  }
  const cut = repay(e, income);
  if (cut) { note(save, 'Loan repayment', -cut, 'loan'); report.lines.push({ label: 'Loan repayment', amount: -cut }); report.total -= cut; if (!e.loan) report.notes.push('The loan is paid off.'); }
  syncMoney(save); return report;
}
export const reportLine = (r: Report) => `Earned ${money(r.total)}: ${r.lines.map((l) => `${l.label} ${money(l.amount)}`).join(', ')}.${r.notes.length ? ` ${r.notes.join(' ')}` : ''}`;

// ---------------------------------------------------------------------------------------------------- bills
/**
 * The quarterly finance tick: every completed term not yet charged bills the car's running costs (emitter and TEU replacements spread over their life, engine servicing kits,
 * less whatever sponsors cover), for every round in the term, at the car's current spec. Idempotent: each term is charged once. A forfeited round still costs.
 * A bill the team cannot pay brings an emergency loan, and once the lender has had enough, the team folds. Returns the number of terms charged.
 */
export function settleTerms(save: SaveGame): number {
  const w = save.world; if (!w) return 0;
  const a = ensureAssets(save), e = ensureEcon(save), per = running(save);
  let n = 0;
  for (const s of w.seasons) {
    const c = configOf(w, s);
    for (const t of c.terms) {
      const key = `${s.year}:${t.id}`;
      if (a.charged.includes(key) || !t.rounds.every((r) => s.results[r])) continue;
      a.charged.push(key); n++;
      note(save, `Season ${s.year} ${t.name}: running costs (${t.rounds.length} races)`, -per * t.rounds.length, 'running');
      // damage repairs are one line per race (not per stop), billed with the same quarterly tick
      for (const r of t.rounds) { const rep = a.repairs?.[`${s.year}:${r}`] ?? 0; if (rep > 0) note(save, `Season ${s.year} ${c.calendar.find((x) => x.id === r)?.name ?? r}: repairs`, -rep, 'repair'); }
    }
  }
  if (n && a.cash < 0) {
    const lent = emergencyLoan(e, a.cash, per * 3);
    if (lent) { note(save, 'Emergency loan', lent, 'loan'); syncMoney(save); }
  }
  return n;
}

/** the next quarterly bill: the first term not yet charged, how many of its rounds are done, and what it will cost at the car's current spec */
export function nextBill(save: SaveGame): { name: string; done: number; total: number; estimate: number; repairs: number } | null {
  const w = save.world; if (!w) return null; const a = ensureAssets(save), per = running(save);
  for (const s of w.seasons) for (const t of configOf(w, s).terms) { if (a.charged.includes(`${s.year}:${t.id}`)) continue; { const rep = t.rounds.reduce((x, r) => x + (a.repairs?.[`${s.year}:${r}`] ?? 0), 0); return { name: `Season ${s.year} ${t.name}`, done: t.rounds.filter((r) => s.results[r]).length, total: t.rounds.length, estimate: per * t.rounds.length + rep, repairs: rep }; } }
  return null;
}

/** record what a race's repairs cost (pit stops plus the workshop afterwards): sponsors' cover pays first, the rest is kept per race and billed at the quarterly tick */
export function addRepairs(save: SaveGame, year: number, roundId: string, cost: number): { billed: number; covered: number } {
  const a = ensureAssets(save), key = `${year}:${roundId}`, covered = coverDamage(ensureEcon(save), key, Math.round(cost), levelOf(save)), billed = Math.round(cost) - covered;
  a.repairs ??= {}; a.repairs[key] = (a.repairs[key] ?? 0) + billed; return { billed, covered };
}
/** how much of the season's racing terms are still to run, the current one included */
export function seasonLeft(save: SaveGame): number { const w = save.world; if (!w) return 1; const n = configOf(w).terms.length; return Math.max(1, n - termNow(save)) / n; }

// ---------------------------------------------------------------------------------------------------- what the player should know
/** the season's last term: deals that are not extended end soon */
export function finalTerm(save: SaveGame): boolean { const w = save.world; return !!w && termNow(save) >= configOf(w).terms.length - 1; }
/** deals that will end with this season, and the parts that would go with them */
export function endingDeals(save: SaveGame): { names: string[]; parts: string[] } {
  const ids = ensureEcon(save).contracts.filter((c) => !c.extended).map((c) => c.company);
  return { names: ids.map((id) => COMPANIES[id].name), parts: ids.length ? partsAtRisk(save, ids) : [] };
}
/** money trouble worth saying out loud before a race */
export function moneyWarnings(save: SaveGame): string[] {
  const e = ensureEcon(save), b = carOf(save), out: string[] = [];
  if (!e.contracts.length) out.push('No sponsors signed: prize money alone will not cover the running costs.');
  for (const c of e.contracts) if (c.supply && !carries(b, c.supply.part, c.supply.qty)) out.push(`${COMPANIES[c.company].name} will not pay: their ${CATALOGUE[c.supply.part].name} is not on the car.`);
  if (e.loan && e.contracts.some((c) => c.style !== 'safe')) out.push('You are in debt on deals that pay mostly for results. The Sponsors window lets you swap to safer ones.');
  else if (e.contracts.length) { const sure = e.contracts.reduce((x, c) => x + feeOf(e, c), 0) + prizeFor(20, levelOf(save)); if (sure < running(save)) out.push(`Your sure income (${money(sure)} a race) does not cover running costs (${money(running(save))}): you are counting on results.`); }
  if (finalTerm(save) && e.contracts.length) { const x = endingDeals(save); if (x.names.length) out.push(`Deals ending after this season: ${x.names.join(', ')}.${x.parts.length ? ` You would lose: ${x.parts.join(', ')}.` : ''}`); }
  return out;
}
