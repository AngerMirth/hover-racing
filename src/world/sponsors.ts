/**
 * The money side of a season: series prize money, sponsor offers and contracts, partnership standing, extensions, exit fees and the emergency loan.
 * Pure rules over a plain `Econ` record; world/finance.ts joins them to the save and the parts. The figures were set against simulated seasons (Dec 2026): in the
 * Feeder League a season's spare money is roughly $0.5M for a back-marker, $1.3M in midfield, $2.3M for a contender and $4M for a winner. Play will tune them further.
 */
import { MAKERS, type MakerId } from '../core/models.ts';
import { rng } from './rng.ts';
import { REPS } from './reps.ts';

export type BrandId = 'ferro' | 'skyline' | 'prism' | 'nightingale' | 'riot' | 'bramble' | 'zenko' | 'lumen' | 'harbour' | 'copperpot';
export type CompanyId = MakerId | BrandId;
export type Role = 'major' | 'minor';
/** safe = a big fee and little on top; results = little fee, big win money */
export type Style = 'safe' | 'mixed' | 'results';
export type TargetKind = 'finish' | 'top10' | 'top5' | 'quali8' | 'climb' | 'clean' | 'fight' | 'fastest';
export type Perk = 'servicing' | 'cooling' | 'emitters' | 'cover' | 'pool' | 'pit' | 'parts' | 'fee';

export const TARGETS: Record<TargetKind, string> = {
  finish: 'Finish the race', top10: 'Finish in the top 10', top5: 'Finish in the top 5', quali8: 'Qualify in the top 8', climb: 'Finish 3 or more places ahead of where you started',
  clean: 'A clean race: no more than 1 hard hit of your own making, and no penalty', fight: 'Put on a show: be in 4 or more hard hits', fastest: 'Set the fastest lap',
};
export const PERKS: Record<Perk, string> = {
  servicing: 'Half price engine servicing', cooling: 'Cooling units supplied free', emitters: 'Half price emitter replacements', cover: 'Damage cover', pool: 'Damage cover (season pool)',
  pit: 'Their crew makes your pit stops 25% quicker', parts: '15% off their parts', fee: '',
};
/** the same perks at Partner level */
export const PARTNER_PERKS: Record<Perk, string> = {
  servicing: 'Engine servicing free', cooling: 'Cooling units free and half price emitters', emitters: 'Emitter replacements free', cover: 'Higher damage cover', pool: 'A bigger damage pool',
  pit: 'Their crew makes your pit stops 35% quicker', parts: 'A further 15% off their parts', fee: '15% more on their race fee',
};

export interface Company { name: string; about: string; target: TargetKind; styles: Style[]; perk: Perk; /** a parts maker's technical deal as major: the part it supplies and insists on, and how many */ supply?: { part: string; qty: number; lvl: number } }
const maker = (id: MakerId, about: string, target: TargetKind, styles: Style[], supply: Company['supply']): Company => ({ name: MAKERS[id].name, about, target, styles, perk: 'parts', supply });
export const COMPANIES: Record<CompanyId, Company> = {
  okabe: maker('okabe', 'Wants steady, tidy finishes.', 'finish', ['safe', 'mixed'], { part: 'control:delta:std', qty: 1, lvl: 0 }),
  brannoch: maker('brannoch', 'Likes a scrapper who gets noticed.', 'climb', ['safe', 'mixed'], { part: 'engine:salvage:std', qty: 2, lvl: 0 }),
  halberd: maker('halberd', 'Built to be hit, and expects you to use it.', 'fight', ['safe', 'mixed'], { part: 'chassis:maul:std', qty: 1, lvl: 0 }),
  vesper: maker('vesper', 'Cares about outright speed.', 'fastest', ['mixed', 'results'], { part: 'engine:lance:std', qty: 2, lvl: 0 }),
  ferrow: maker('ferrow', 'Wants a driver who attacks.', 'climb', ['mixed', 'results'], { part: 'control:fork:std', qty: 1, lvl: 1 }),
  voltaic: maker('voltaic', 'Loves a headline lap.', 'quali8', ['results', 'mixed'], { part: 'chassis:ampere:std', qty: 1, lvl: 1 }),
  strake: maker('strake', 'Measures everything by finishing position.', 'top10', ['mixed', 'safe'], { part: 'emitter:skate:std', qty: 8, lvl: 1 }),
  aurelle: maker('aurelle', 'Will not have its name on a wreck.', 'clean', ['safe', 'mixed'], { part: 'frame:light:std', qty: 1, lvl: 1 }),
  ferro: { name: 'Ferro Grid', about: 'A power utility. Solid and unexciting.', target: 'top10', styles: ['mixed'], perk: 'cooling' },
  skyline: { name: 'Skyline Air', about: 'An airline that only wants to be seen at the front.', target: 'top5', styles: ['results'], perk: 'fee' },
  prism: { name: 'Prism Media', about: 'A broadcaster. Overtakes sell.', target: 'climb', styles: ['mixed', 'results'], perk: 'fee' },
  nightingale: { name: 'Nightingale Mutual', about: 'An insurer. Hates crashes.', target: 'clean', styles: ['safe'], perk: 'cover' },
  riot: { name: 'Riot Soda', about: 'A fizzy drink that loves a fight.', target: 'fight', styles: ['results', 'mixed'], perk: 'pit' },
  bramble: { name: 'Bramble Bank', about: 'A cautious high-street bank.', target: 'finish', styles: ['safe'], perk: 'servicing' },
  zenko: { name: 'Zenko Noodles', about: 'Happy to back a team that turns up.', target: 'finish', styles: ['safe', 'mixed'], perk: 'servicing' },
  lumen: { name: 'Lumen Telecom', about: 'Wants to be on screen on Saturday.', target: 'quali8', styles: ['mixed'], perk: 'emitters' },
  harbour: { name: 'Harbourline Freight', about: 'Pays for reliability.', target: 'finish', styles: ['safe'], perk: 'emitters' },
  copperpot: { name: 'Copperpot Coffee', about: 'A family brand. Keep it civil.', target: 'clean', styles: ['safe', 'mixed'], perk: 'cover' },
};
export const isMaker = (id: CompanyId): id is MakerId => id in MAKERS;
/** companies that will not share a car */
export const RIVALRIES: [CompanyId, CompanyId][] = [['aurelle', 'halberd'], ['voltaic', 'okabe'], ['strake', 'vesper'], ['ferrow', 'brannoch'], ['riot', 'copperpot'], ['riot', 'nightingale'], ['skyline', 'harbour'], ['ferro', 'lumen']];
export const rivalOf = (a: CompanyId, b: CompanyId) => RIVALRIES.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

export interface Offer { company: CompanyId; role: Role; style: Style; /** per race */ fee: number; win: number; podium: number; target: TargetKind; bonus: number; perk?: Perk; supply?: { part: string; qty: number }; /** how much a counter-offer raised the damage cover */ coverUp?: number; /** how a counter-offer on this went */ talk?: Outcome }
/** what can be asked for in a counter-offer: a bigger race fee, bigger result money, or an easier target */
export type Ask = 'fee' | 'results' | 'target' | 'cover';
export type Outcome = 'yes' | 'half' | 'held' | 'walk';
export interface Contract extends Offer { exitFee: number; /** races run under this deal, and how many met the target */ run: number; met: number; /** season pool cover: what was granted at signing (the full amount if unset) and what has been used */ pool?: number; spent?: number; /** per-race cover used in the current round */ used?: { key: string; amount: number }; /** an extension on offer for next season, and whether it was taken */ extend?: Offer; extended?: boolean }
export interface Loan { owed: number; /** emergency loans taken since the team was last debt free */ taken: number }
export interface Line { label: string; amount: number }
export interface Report { key: string; place: number | null; lines: Line[]; total: number; notes: string[] }
export interface Econ {
  contracts: Contract[];
  /** how attractive the team is to sponsors, 0..100 */
  appeal: number;
  /** what you are known for behind the wheel: -1 rough .. 1 clean */
  image?: number;
  /** counter-offers made this season, by offer */
  talks?: Record<string, { ask: Ask; outcome: Outcome }>;
  /** the paint to go back to when a Partner's colours have to come off */
  paint?: string;
  /** partnership standing with each company, 0..100 */
  bond: Partial<Record<CompanyId, number>>;
  /** companies walked out on this season: they will not offer again until the next */
  gone: CompanyId[];
  loan?: Loan;
  /** servicing was forced down by the loan and goes back up when it is paid */
  restore?: boolean;
  folded?: boolean;
  /** the season the contracts belong to */
  season: number;
  /** races and season payouts already paid, so nothing is paid twice */
  paid: string[];
  last?: Report;
}
export const newEcon = (season = 1): Econ => ({ contracts: [], appeal: 30, bond: {}, gone: [], season, paid: [] });

/** how much bigger the money is at each league level (0 Feeder .. 4 League 1) */
export const SCALE = [1,1.3,1.7,2.3,2.8];
const PRIZE = [220, 185, 150, 120, 105, 95, 85, 75, 68, 60, 54, 48, 43, 38, 34, 30, 27, 24, 22, 20];
const SEASON_PRIZE = [1500, 1200, 1000, 850, 750, 650, 580, 520, 470, 420, 380, 340, 300, 270, 240, 210, 180, 150, 120, 100];
const k = (v: number, lvl: number) => Math.round((v * 1000 * SCALE[lvl]) / 5000) * 5000;
/** series prize money for a finishing place (1 = the win); nothing for not finishing */
export const prizeFor = (place: number | null, lvl: number) => (place === null ? 0 : k(PRIZE[Math.min(PRIZE.length, place) - 1], lvl));
export const seasonPrize = (place: number, lvl: number) => k(SEASON_PRIZE[Math.min(SEASON_PRIZE.length, place) - 1], lvl);

export const minorSlots = (lvl: number) => Math.min(4, 2 + lvl);
/** partnership level 1..3; level 2 opens a maker's special part one league early */
export const bondLevel = (bond: number) => (bond >= 65 ? 3 : bond >= 30 ? 2 : 1);
export const BOND_NAMES = ['New', 'Trusted', 'Partner'];
/** companies you are signed with and have reached Partner with */
export const partnersOf = (e: Econ): CompanyId[] => e.contracts.filter((c) => bondLevel(e.bond[c.company] ?? 0) === 3).map((c) => c.company);

/** what a deal pays per race: a company whose perk is money pays its Partner more */
export const feeOf = (e: Econ, c: Offer) => (COMPANIES[c.company].perk === 'fee' && bondLevel(e.bond[c.company] ?? 0) === 3 ? Math.round((c.fee * 1.15) / 5000) * 5000 : c.fee);
/** the perks in force: a minor deal's from the start, and the company's own (stronger) from any deal once you are its Partner */
export function perksOf(e: Econ): { perk: Perk; strong: boolean }[] {
  return e.contracts.flatMap((c) => { const strong = bondLevel(e.bond[c.company] ?? 0) === 3, perk = c.perk ?? (strong ? COMPANIES[c.company].perk : undefined); return perk ? [{ perk, strong }] : []; });
}

// ---------------------------------------------------------------- what you are known for
/** tidy firms want a clean driver, showy ones a fighter; the rest do not mind */
export const TASTES: Partial<Record<CompanyId, 'tidy' | 'showy'>> = { nightingale: 'tidy', copperpot: 'tidy', aurelle: 'tidy', bramble: 'tidy', harbour: 'tidy', okabe: 'tidy', riot: 'showy', prism: 'showy', halberd: 'showy', brannoch: 'showy', ferrow: 'showy' };
export type Image = 'clean' | 'rough' | 'open';
export const imageOf = (e: Econ): Image => ((e.image ?? 0) > 0.35 ? 'clean' : (e.image ?? 0) < -0.35 ? 'rough' : 'open');
/** 1 = they like how you drive, -1 = they are wary of it, 0 = neither */
export function fitOf(e: Econ, id: CompanyId): number {
  const t = TASTES[id], i = imageOf(e); if (!t || i === 'open') return 0;
  return (t === 'tidy') === (i === 'clean') ? 1 : -1;
}
/** so far the wrong way that they will not put their name to you */
export const refuses = (e: Econ, id: CompanyId) => fitOf(e, id) < 0 && Math.abs(e.image ?? 0) > 0.65;

const BASE = {
  major: { safe: { fee: 190, win: 30, podium: 10, bonus: 25 }, mixed: { fee: 140, win: 80, podium: 35, bonus: 50 }, results: { fee: 110, win: 220, podium: 140, bonus: 30 } },
  minor: { safe: { fee: 49, win: 10, podium: 0, bonus: 5 }, mixed: { fee: 34, win: 25, podium: 10, bonus: 15 }, results: { fee: 24, win: 70, podium: 40, bonus: 10 } },
};
function makeOffer(id: CompanyId, role: Role, lvl: number, appeal: number, r: () => number, style?: Style, fit = 0): Offer {
  const c = COMPANIES[id], st = style ?? c.styles[Math.floor(r() * c.styles.length)], b = BASE[role][st];
  // a safe deal is the safety net: it pays the same whatever your standing, and dislike of your driving never cuts it. The others follow your results.
  const u = r(), worth = st === 'safe' ? (1 + 0.08 * u) * (fit > 0 ? 1.1 : 1) : (0.75 + appeal * 0.006) * (0.93 + 0.14 * u) * (fit > 0 ? 1.1 : fit < 0 ? 0.85 : 1);
  // a brand pays more cash than a maker, whose deal is partly in kind; a minor's cost perk comes out of its fee
  // an insurer's cover is paid for out of the fee, as major or minor
  const fee = worth * (role === 'major' ? (isMaker(id) ? 0.75 : c.perk === 'cover' ? 0.95 : 1.15) : c.perk === 'fee' ? 1.3 : c.perk === 'parts' ? 0.85 : 0.7);
  return { company: id, role, style: st, fee: k(b.fee * fee, lvl), win: k(b.win * worth, lvl), podium: k(b.podium * worth, lvl), target: c.target, bonus: k(b.bonus * worth, lvl),
    ...((role === 'minor' && c.perk !== 'fee') || c.perk === 'cover' ? { perk: c.perk } : {}), ...(role === 'major' && c.supply ? { supply: { part: c.supply.part, qty: c.supply.qty } } : {}) };
}

/**
 * The offers on the table. They depend only on the world, the season and the term (so reloading cannot reroll them), and always include a safe major and safe minors,
 * so a struggling team can stay afloat. A company that is signed or has been walked out on is left out.
 */
export function offersFor(e: Econ, seed: number, year: number, term: number, lvl: number): Offer[] {
  const r = rng(seed, 'offers', year, term), free = (id: CompanyId) => !e.gone.includes(id) && !e.contracts.some((c) => c.company === id);
  const order = (Object.keys(COMPANIES) as CompanyId[]).map((id) => ({ id, u: r() })).sort((a, b) => a.u - b.u).map((x) => x.id);
  const makers = order.filter((id) => isMaker(id) && COMPANIES[id].supply!.lvl <= lvl), brands = order.filter((id) => !isMaker(id));
  // a safe deal is always to be had, however you drive: the others may keep their distance
  const safe = brands.find((id) => COMPANIES[id].styles.includes('safe') && !refuses(e, id)) ?? brands.find((id) => COMPANIES[id].styles.includes('safe'))!;
  const lively = brands.find((id) => id !== safe && !refuses(e, id) && COMPANIES[id].styles.some((s) => s !== 'safe'))!;
  const tech = makers.filter((id) => !refuses(e, id)).slice(0, 2), majors: [CompanyId, Style | undefined][] = [[safe, 'safe'], [lively, COMPANIES[lively].styles.find((s) => s !== 'safe')], ...tech.map((id): [CompanyId, undefined] => [id, undefined])];
  const taken = new Set(majors.map((m) => m[0])), rest = order.filter((id) => !taken.has(id));
  const safeAll = rest.filter((id) => COMPANIES[id].styles.includes('safe')), willing = [...safeAll.filter((id) => !refuses(e, id)), ...safeAll.filter((id) => refuses(e, id))];
  // one of them always halves engine servicing: with that and safe deals, a team that finishes last still covers its bills
  const keeper = willing.find((id) => COMPANIES[id].perk === 'servicing')!, insurer = willing.find((id) => COMPANIES[id].perk === 'cover' && !refuses(e, id)), safeMinors = [...new Set([keeper, ...(insurer ? [insurer] : []), ...willing])].filter(Boolean).slice(0, 3), others = rest.filter((id) => !safeMinors.includes(id) && !refuses(e, id)).slice(0, 5);
  const jit = (id: CompanyId) => rng(seed, 'offer', year, term, id);
  return [
    ...majors.filter(([id]) => free(id)).map(([id, s]) => makeOffer(id, 'major', lvl, e.appeal, jit(id), s, fitOf(e, id))),
    ...[...safeMinors, ...others].filter(free).map((id) => makeOffer(id, 'minor', lvl, e.appeal, jit(id), safeMinors.includes(id) ? 'safe' : undefined, fitOf(e, id))),
  ].flatMap((o) => {
    const t = e.talks?.[talkKey(o, year, term)]; if (!t) return [o];
    return t.outcome === 'walk' ? [] : [{ ...asked(o, t.ask, t.outcome), talk: t.outcome }];
  });
}

// ---------------------------------------------------------------- one counter-offer
const talkKey = (o: Offer, year: number, term: number) => `${year}:${term}:${o.company}:${o.role}`;
const round5 = (v: number) => Math.round(v / 5000) * 5000;
const EASIER: Partial<Record<TargetKind, TargetKind>> = { top5: 'top10', top10: 'finish', quali8: 'finish', climb: 'finish', clean: 'finish', fight: 'finish', fastest: 'top10' };
export const easier = (t: TargetKind): TargetKind | null => EASIER[t] ?? null;
export const asksFor = (o: Offer): Ask[] => ['fee', 'results', ...(easier(o.target) ? ['target' as const] : []), ...(o.perk === 'cover' || o.perk === 'pool' ? ['cover' as const] : [])];
/** the offer as it stands once a counter-offer has been answered */
export function asked(o: Offer, ask: Ask, outcome: Outcome): Offer {
  if (outcome !== 'yes' && outcome !== 'half') return o;
  const by = outcome === 'yes' ? 1 : 0.5;
  // whatever is agreed shows: even a small fee moves by at least one step
  const up = (v: number, share: number) => (v ? Math.max(v + 5000, round5(v * (1 + share * by))) : 0);
  if (ask === 'cover') return { ...o, coverUp: 1 + 0.3 * by };
  if (ask === 'fee') return { ...o, fee: up(o.fee, 0.16) };
  if (ask === 'results') return { ...o, win: up(o.win, 0.5), podium: up(o.podium, 0.5) };
  return { ...o, target: easier(o.target) ?? o.target, bonus: outcome === 'yes' ? o.bonus : round5(o.bonus * 0.5) };
}
/** the chance of a straight yes: a team in demand, a good history and a rep who likes how you drive all help */
export function yesChance(e: Econ, o: Offer, ask: Ask): number {
  const temper = { easy: 0.15, firm: 0, hard: -0.15 }[REPS[o.company].temper];
  return Math.max(0.1, Math.min(0.85, 0.42 + (e.appeal - 30) * 0.006 + (e.bond[o.company] ?? 0) * 0.002 + fitOf(e, o.company) * 0.15 + temper - (ask === 'target' ? 0.05 : 0)));
}
/**
 * Puts one counter-offer to them. The answer is fixed by the save, so reloading does not try again. An easy-going rep, or anyone making a safe
 * offer, holds firm where others would walk away: a struggling team can never talk itself out of its safety net.
 */
export function counter(e: Econ, o: Offer, ask: Ask, seed: number, year: number, term: number): Outcome | null {
  const key = talkKey(o, year, term); if (e.talks?.[key] || !asksFor(o).includes(ask)) return null;
  const roll = rng(seed, 'talk', year, term, o.company, o.role)(), yes = yesChance(e, o, ask);
  const outcome: Outcome = roll < yes ? 'yes' : roll < yes + 0.22 ? 'half' : o.style === 'safe' || REPS[o.company].temper === 'easy' ? 'held' : 'walk';
  (e.talks ??= {})[key] = { ask, outcome }; return outcome;
}

/** why an offer cannot be signed right now, or null if it can */
export function blocker(e: Econ, o: Offer, lvl: number): string | null {
  if (e.contracts.some((c) => c.company === o.company)) return 'Already signed';
  const rival = e.contracts.find((c) => rivalOf(c.company, o.company));
  if (rival) return `Will not share a car with ${COMPANIES[rival.company].name}`;
  if (o.role === 'major' ? e.contracts.some((c) => c.role === 'major') : e.contracts.filter((c) => c.role === 'minor').length >= minorSlots(lvl)) return o.role === 'major' ? 'You already have a major sponsor' : 'No free minor slot';
  return null;
}
export const exitFeeOf = (o: Offer) => o.fee * 3;
/** `left` is how much of the season is still to run: a season pool signed late is that much smaller */
export function sign(e: Econ, o: Offer, lvl: number, left = 1): boolean {
  if (blocker(e, o, lvl)) return false;
  const { talk, ...terms } = o; void talk;
  e.contracts.push({ ...terms, exitFee: exitFeeOf(o), run: 0, met: 0, ...(o.perk === 'pool' ? { pool: coverOf(o, lvl, false, left).pool } : {}) }); e.bond[o.company] ??= 0; return true;
}
// ---------------------------------------------------------------- damage cover
/** what a cover deal is worth: a limit on every race, or one pool for the season (bigger deals from a major, a Partner, or a good counter-offer) */
export function coverOf(o: Offer, lvl: number, partner: boolean, left = 1): { race: number; pool: number } {
  const size = (o.role === 'major' ? 1.5 : 1) * (o.coverUp ?? 1);
  return { race: k((partner ? 400 : 250) * size, lvl), pool: k((partner ? 2000 : 1200) * size * left, lvl) };
}
const isPartner = (e: Econ, c: Offer) => bondLevel(e.bond[c.company] ?? 0) === 3;
/** a signed pool: its size now (it grows if you have since become their Partner) and what is left of it */
export function poolOf(e: Econ, c: Contract, lvl: number): { size: number; left: number } {
  const base = c.pool ?? coverOf(c, lvl, false).pool, size = isPartner(e, c) ? Math.round((base * 5) / 3 / 5000) * 5000 : base;
  return { size, left: Math.max(0, size - (c.spent ?? 0)) };
}
/**
 * Puts a repair bill past the cover in force and returns what the sponsors pay. Per-race limits go first (they are lost if not used), then the season pools.
 * `round` names the race weekend, so qualifying damage and race damage share one limit.
 */
export function coverDamage(e: Econ, round: string, cost: number, lvl: number): number {
  const form = (c: Contract) => c.perk ?? (isPartner(e, c) ? COMPANIES[c.company].perk : undefined);
  let owed = cost;
  for (const c of e.contracts) {
    if (form(c) !== 'cover' || owed <= 0) continue;
    const before = c.used?.key === round ? c.used.amount : 0, pay = Math.min(owed, Math.max(0, coverOf(c, lvl, isPartner(e, c)).race - before));
    c.used = { key: round, amount: before + pay }; owed -= pay;
  }
  for (const c of e.contracts) {
    if (form(c) !== 'pool' || owed <= 0) continue;
    const pay = Math.min(owed, poolOf(e, c, lvl).left); c.spent = (c.spent ?? 0) + pay; owed -= pay;
  }
  return cost - owed;
}
/** walk out of a deal (the caller takes the exit fee and settles the parts) */
export function quit(e: Econ, id: CompanyId): Contract | null {
  const i = e.contracts.findIndex((c) => c.company === id); if (i < 0) return null;
  const [c] = e.contracts.splice(i, 1); e.gone.push(id); e.bond[id] = 0; return c;
}

/** how hard a contact has to be to count against anyone: brushes and nudges are part of racing in a pack */
export const HARD = 12;
export interface RaceFacts {
  /** finishing place, 1 = the win; null = did not finish */ place: number | null;
  /** grid position */ start: number;
  /** hard hits this driver drove into someone with */ contacts: number;
  /** hard hits this driver was in at all, whoever started them */ scraps: number;
  penalty: boolean; fastest: boolean;
}
export function targetMet(t: TargetKind, f: RaceFacts): boolean {
  if (t === 'fight') return f.scraps >= 4;
  if (t === 'fastest') return f.fastest;
  if (t === 'quali8') return f.start <= 8;
  if (f.place === null) return false;
  if (t === 'finish') return true;
  if (t === 'top10') return f.place <= 10;
  if (t === 'top5') return f.place <= 5;
  if (t === 'climb') return f.start - f.place >= 3;
  return f.contacts <= 1 && !f.penalty;
}

/** Pays one race. `runs(part, qty)` says whether the car carried a supplier's part. `racesLeft` (after this one) drives extension offers. Returns what came in. */
export function payRace(e: Econ, key: string, f: RaceFacts, lvl: number, runs: (part: string, qty: number) => boolean, racesLeft: number): Report | null {
  if (e.paid.includes(key)) return null;
  const lines: Line[] = [], notes: string[] = [], prize = prizeFor(f.place, lvl);
  if (prize) lines.push({ label: 'Series prize money', amount: prize });
  for (const c of e.contracts) {
    const co = COMPANIES[c.company], met = targetMet(c.target, f);
    c.run++; if (met) c.met++;
    const gain = (c.role === 'major' ? 6 : 3) + (met ? (c.role === 'major' ? 4 : 2) : 0) - (f.place === null ? 3 : 0);
    e.bond[c.company] = Math.max(0, Math.min(100, (e.bond[c.company] ?? 0) + gain));
    if (c.supply && !runs(c.supply.part, c.supply.qty)) { notes.push(`${co.name} held back their money: their part was not on the car.`); continue; }
    lines.push({ label: `${co.name}: race fee`, amount: feeOf(e, c) });
    const result = f.place === 1 ? c.win : f.place !== null && f.place <= 3 ? c.podium : 0;
    if (result) lines.push({ label: `${co.name}: ${f.place === 1 ? 'win' : 'podium'} bonus`, amount: result });
    if (met && c.bonus) lines.push({ label: `${co.name}: target met`, amount: c.bonus });
  }
  e.appeal = Math.max(0, Math.min(100, e.appeal + (f.place === null ? -2 : f.place === 1 ? 4 : f.place <= 3 ? 3 : f.place <= 8 ? 1.5 : f.place <= 14 ? 0.5 : -0.5) + (f.place !== null && f.contacts <= 1 && !f.penalty ? 0.5 : 0)));
  const manner = f.penalty || f.contacts >= 3 ? -1 : f.contacts <= 1 ? 1 : 0;
  e.image = (e.image ?? 0) * 0.75 + manner * 0.25;
  if (racesLeft > 0 && racesLeft <= 3) for (const c of e.contracts) {
    // a sponsor that likes what it has seen offers to carry on, a little richer, without going back to the market
    if (c.extend || c.run < 2 || c.met / c.run < 0.5 || (e.bond[c.company] ?? 0) < 30 || refuses(e, c.company)) continue;
    c.extend = extensionOf(c);
    notes.push(`${nameOf(c.company)} would like to extend your deal for next season.`);
  }
  const total = lines.reduce((s, l) => s + l.amount, 0);
  e.paid.push(key); if (e.paid.length > 60) e.paid.splice(0, e.paid.length - 60);
  e.last = { key, place: f.place, lines, total, notes };
  return e.last;
}
const nameOf = (id: CompanyId) => COMPANIES[id].name;
/** the terms a sponsor offers to carry on with: the same deal, a little richer */
export function extensionOf(c: Contract): Offer {
  const up = (v: number) => Math.round((v * 1.12) / 5000) * 5000;
  return { company: c.company, role: c.role, style: c.style, fee: up(c.fee), win: up(c.win), podium: up(c.podium), target: c.target, bonus: up(c.bonus), ...(c.perk ? { perk: c.perk } : {}), ...(c.coverUp ? { coverUp: c.coverUp } : {}), ...(c.supply ? { supply: c.supply } : {}) };
}

/** a new season: deals end unless their extension was taken. Returns the deals that ended. */
export function rollSeason(e: Econ, year: number): Contract[] {
  if (e.season === year) return [];
  const ended = e.contracts.filter((c) => !c.extended || !c.extend);
  e.contracts = e.contracts.filter((c) => c.extended && c.extend).map((c) => ({ ...c.extend!, exitFee: exitFeeOf(c.extend!), run: 0, met: 0 }));
  e.gone = []; delete e.talks; e.season = year; return ended;
}

/** the lender bails the team out this many times without being repaid; the next shortfall folds the team */
export const LOAN_LIMIT = 3, LOAN_INTEREST = 0.1, LOAN_SHARE = 0.2;
/** Cash has gone below zero: cover it (plus `cushion`, so the team can keep going) with an emergency loan, or fold. Returns the cash lent. */
export function emergencyLoan(e: Econ, cash: number, cushion: number): number {
  if (cash >= 0 || e.folded) return 0;
  if ((e.loan?.taken ?? 0) >= LOAN_LIMIT) { e.folded = true; return 0; }
  const lent = Math.ceil((-cash + cushion) / 100_000) * 100_000;
  e.loan = { owed: (e.loan?.owed ?? 0) + Math.round(lent * (1 + LOAN_INTEREST)), taken: (e.loan?.taken ?? 0) + 1 };
  return lent;
}
/** the lender's cut of what has just come in; clears the loan when it is paid off */
export function repay(e: Econ, income: number): number {
  if (!e.loan) return 0;
  const pay = Math.min(e.loan.owed, Math.round(income * LOAN_SHARE));
  e.loan.owed -= pay; if (e.loan.owed <= 0) delete e.loan;
  return pay;
}
