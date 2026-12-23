/**
 * The money side of a season: series prize money, sponsor offers and contracts, partnership standing, extensions, exit fees and the emergency loan.
 * Pure rules over a plain `Econ` record; world/finance.ts joins them to the save and the parts. All figures are first-pass numbers to be tuned by play.
 */
import { MAKERS, type MakerId } from '../core/models.ts';
import { rng } from './rng.ts';

export type BrandId = 'ferro' | 'skyline' | 'prism' | 'nightingale' | 'riot' | 'bramble' | 'zenko' | 'lumen' | 'harbour' | 'copperpot';
export type CompanyId = MakerId | BrandId;
export type Role = 'major' | 'minor';
/** safe = a big fee and little on top; results = little fee, big win money */
export type Style = 'safe' | 'mixed' | 'results';
export type TargetKind = 'finish' | 'top10' | 'top5' | 'quali8' | 'climb' | 'clean' | 'fight' | 'fastest';
export type Perk = 'servicing' | 'cooling' | 'emitters' | 'repairs' | 'pit' | 'parts' | 'fee';

export const TARGETS: Record<TargetKind, string> = {
  finish: 'Finish the race', top10: 'Finish in the top 10', top5: 'Finish in the top 5', quali8: 'Qualify in the top 8', climb: 'Finish 3 or more places ahead of where you started',
  clean: 'A clean race: finish with 2 contacts at most and no penalty', fight: 'Put on a show: 4 or more contacts', fastest: 'Set the fastest lap',
};
export const PERKS: Record<Perk, string> = {
  servicing: 'Half price engine servicing', cooling: 'Cooling units supplied free', emitters: 'Half price emitter replacements', repairs: '40% off repairs',
  pit: 'Their crew makes your pit stops 25% quicker', parts: '15% off their parts', fee: '',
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
  nightingale: { name: 'Nightingale Mutual', about: 'An insurer. Hates crashes.', target: 'clean', styles: ['safe'], perk: 'repairs' },
  riot: { name: 'Riot Soda', about: 'A fizzy drink that loves a fight.', target: 'fight', styles: ['results', 'mixed'], perk: 'pit' },
  bramble: { name: 'Bramble Bank', about: 'A cautious high-street bank.', target: 'finish', styles: ['safe'], perk: 'servicing' },
  zenko: { name: 'Zenko Noodles', about: 'Happy to back a team that turns up.', target: 'finish', styles: ['safe', 'mixed'], perk: 'servicing' },
  lumen: { name: 'Lumen Telecom', about: 'Wants to be on screen on Saturday.', target: 'quali8', styles: ['mixed'], perk: 'emitters' },
  harbour: { name: 'Harbourline Freight', about: 'Pays for reliability.', target: 'finish', styles: ['safe'], perk: 'emitters' },
  copperpot: { name: 'Copperpot Coffee', about: 'A family brand. Keep it civil.', target: 'clean', styles: ['safe', 'mixed'], perk: 'repairs' },
};
export const isMaker = (id: CompanyId): id is MakerId => id in MAKERS;
/** companies that will not share a car */
export const RIVALRIES: [CompanyId, CompanyId][] = [['aurelle', 'halberd'], ['voltaic', 'okabe'], ['strake', 'vesper'], ['ferrow', 'brannoch'], ['riot', 'copperpot'], ['riot', 'nightingale'], ['skyline', 'harbour'], ['ferro', 'lumen']];
export const rivalOf = (a: CompanyId, b: CompanyId) => RIVALRIES.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

export interface Offer { company: CompanyId; role: Role; style: Style; /** per race */ fee: number; win: number; podium: number; target: TargetKind; bonus: number; perk?: Perk; supply?: { part: string; qty: number } }
export interface Contract extends Offer { exitFee: number; /** races run under this deal, and how many met the target */ run: number; met: number; /** an extension on offer for next season, and whether it was taken */ extend?: Offer; extended?: boolean }
export interface Loan { owed: number; /** emergency loans taken since the team was last debt free */ taken: number }
export interface Line { label: string; amount: number }
export interface Report { key: string; place: number | null; lines: Line[]; total: number; notes: string[] }
export interface Econ {
  contracts: Contract[];
  /** how attractive the team is to sponsors, 0..100 */
  appeal: number;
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
export const SCALE = [1, 1.7, 2.8, 4.2, 6];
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

const BASE = {
  major: { safe: { fee: 220, win: 30, podium: 10, bonus: 25 }, mixed: { fee: 180, win: 80, podium: 35, bonus: 50 }, results: { fee: 120, win: 220, podium: 140, bonus: 30 } },
  minor: { safe: { fee: 60, win: 10, podium: 0, bonus: 5 }, mixed: { fee: 45, win: 25, podium: 10, bonus: 15 }, results: { fee: 25, win: 70, podium: 40, bonus: 10 } },
};
function makeOffer(id: CompanyId, role: Role, lvl: number, appeal: number, r: () => number, style?: Style): Offer {
  const c = COMPANIES[id], st = style ?? c.styles[Math.floor(r() * c.styles.length)], b = BASE[role][st];
  const worth = (0.85 + appeal * 0.004) * (0.93 + 0.14 * r());
  // a brand pays more cash than a maker, whose deal is partly in kind; a minor's cost perk comes out of its fee
  const fee = worth * (role === 'major' ? (isMaker(id) ? 0.75 : 1.15) : c.perk === 'fee' ? 1.3 : c.perk === 'parts' ? 0.85 : 0.7);
  return { company: id, role, style: st, fee: k(b.fee * fee, lvl), win: k(b.win * worth, lvl), podium: k(b.podium * worth, lvl), target: c.target, bonus: k(b.bonus * worth, lvl),
    ...(role === 'minor' && c.perk !== 'fee' ? { perk: c.perk } : {}), ...(role === 'major' && c.supply ? { supply: { part: c.supply.part, qty: c.supply.qty } } : {}) };
}

/**
 * The offers on the table. They depend only on the world, the season and the term (so reloading cannot reroll them), and always include a safe major and safe minors,
 * so a struggling team can stay afloat. A company that is signed or has been walked out on is left out.
 */
export function offersFor(e: Econ, seed: number, year: number, term: number, lvl: number): Offer[] {
  const r = rng(seed, 'offers', year, term), free = (id: CompanyId) => !e.gone.includes(id) && !e.contracts.some((c) => c.company === id);
  const order = (Object.keys(COMPANIES) as CompanyId[]).map((id) => ({ id, u: r() })).sort((a, b) => a.u - b.u).map((x) => x.id);
  const makers = order.filter((id) => isMaker(id) && COMPANIES[id].supply!.lvl <= lvl), brands = order.filter((id) => !isMaker(id));
  const safe = brands.find((id) => COMPANIES[id].styles.includes('safe'))!, lively = brands.find((id) => id !== safe && COMPANIES[id].styles.some((s) => s !== 'safe'))!;
  const tech = makers.slice(0, 2), majors: [CompanyId, Style | undefined][] = [[safe, 'safe'], [lively, COMPANIES[lively].styles.find((s) => s !== 'safe')], ...tech.map((id): [CompanyId, undefined] => [id, undefined])];
  const taken = new Set(majors.map((m) => m[0])), rest = order.filter((id) => !taken.has(id));
  const safeMinors = rest.filter((id) => COMPANIES[id].styles.includes('safe')).slice(0, 3), others = rest.filter((id) => !safeMinors.includes(id)).slice(0, 5);
  const jit = (id: CompanyId) => rng(seed, 'offer', year, term, id);
  return [
    ...majors.filter(([id]) => free(id)).map(([id, s]) => makeOffer(id, 'major', lvl, e.appeal, jit(id), s)),
    ...[...safeMinors, ...others].filter(free).map((id) => makeOffer(id, 'minor', lvl, e.appeal, jit(id), safeMinors.includes(id) ? 'safe' : undefined)),
  ];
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
export function sign(e: Econ, o: Offer, lvl: number): boolean {
  if (blocker(e, o, lvl)) return false;
  e.contracts.push({ ...o, exitFee: exitFeeOf(o), run: 0, met: 0 }); e.bond[o.company] ??= 0; return true;
}
/** walk out of a deal (the caller takes the exit fee and settles the parts) */
export function quit(e: Econ, id: CompanyId): Contract | null {
  const i = e.contracts.findIndex((c) => c.company === id); if (i < 0) return null;
  const [c] = e.contracts.splice(i, 1); e.gone.push(id); e.bond[id] = 0; return c;
}

export interface RaceFacts {
  /** finishing place, 1 = the win; null = did not finish */ place: number | null;
  /** grid position */ start: number;
  contacts: number; penalty: boolean; fastest: boolean;
}
export function targetMet(t: TargetKind, f: RaceFacts): boolean {
  if (t === 'fight') return f.contacts >= 4;
  if (t === 'fastest') return f.fastest;
  if (t === 'quali8') return f.start <= 8;
  if (f.place === null) return false;
  if (t === 'finish') return true;
  if (t === 'top10') return f.place <= 10;
  if (t === 'top5') return f.place <= 5;
  if (t === 'climb') return f.start - f.place >= 3;
  return f.contacts <= 2 && !f.penalty;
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
    lines.push({ label: `${co.name}: race fee`, amount: c.fee });
    const result = f.place === 1 ? c.win : f.place !== null && f.place <= 3 ? c.podium : 0;
    if (result) lines.push({ label: `${co.name}: ${f.place === 1 ? 'win' : 'podium'} bonus`, amount: result });
    if (met && c.bonus) lines.push({ label: `${co.name}: target met`, amount: c.bonus });
  }
  e.appeal = Math.max(0, Math.min(100, e.appeal + (f.place === null ? -2 : f.place === 1 ? 4 : f.place <= 3 ? 3 : f.place <= 8 ? 1.5 : f.place <= 14 ? 0.5 : -0.5) + (f.place !== null && f.contacts <= 2 && !f.penalty ? 0.5 : 0)));
  if (racesLeft > 0 && racesLeft <= 3) for (const c of e.contracts) {
    // a sponsor that likes what it has seen offers to carry on, a little richer, without going back to the market
    if (c.extend || c.run < 2 || c.met / c.run < 0.5 || (e.bond[c.company] ?? 0) < 30) continue;
    const up = (v: number) => Math.round((v * 1.12) / 5000) * 5000;
    c.extend = { company: c.company, role: c.role, style: c.style, fee: up(c.fee), win: up(c.win), podium: up(c.podium), target: c.target, bonus: up(c.bonus), ...(c.perk ? { perk: c.perk } : {}), ...(c.supply ? { supply: c.supply } : {}) };
    notes.push(`${nameOf(c.company)} would like to extend your deal for next season.`);
  }
  const total = lines.reduce((s, l) => s + l.amount, 0);
  e.paid.push(key); if (e.paid.length > 60) e.paid.splice(0, e.paid.length - 60);
  e.last = { key, place: f.place, lines, total, notes };
  return e.last;
}
const nameOf = (id: CompanyId) => COMPANIES[id].name;

/** a new season: deals end unless their extension was taken. Returns the deals that ended. */
export function rollSeason(e: Econ, year: number): Contract[] {
  if (e.season === year) return [];
  const ended = e.contracts.filter((c) => !c.extended || !c.extend);
  e.contracts = e.contracts.filter((c) => c.extended && c.extend).map((c) => ({ ...c.extend!, exitFee: exitFeeOf(c.extend!), run: 0, met: 0 }));
  e.gone = []; e.season = year; return ended;
}

/** the lender bails the team out this many times without being repaid; the next shortfall folds the team */
export const LOAN_LIMIT = 3, LOAN_INTEREST = 0.1, LOAN_SHARE = 0.35;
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
