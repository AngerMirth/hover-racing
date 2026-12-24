import type { Aero, CarBuild } from './types.ts';
import {
  AERO_STYLES, ASSIST_MODELS, CHASSIS_MODELS, CONTROL_MODELS, EMITTER_MODELS, ENGINE_MODELS, FRAME_MODELS,
  type AeroStyle, type MakerId,
} from './models.ts';

/**
 * The parts shop. A "model" (models.ts) is what the part is and how it is drawn; a "grade" is a purchasable quality of a chassis, engine, control pair or the
 * standard emitter, with its own price and small stat changes. Aero pieces come in styles, and construction and driver-assist kits are optional extras.
 *
 * Wear is deliberately faked: a consumable "lasts N races" and its replacement cost is simply billed at the quarterly finance ticks (see world/finance.ts); nothing is tracked per part.
 */
export type Grade = 'club' | 'std' | 'pro';
export type EmitterGrade = 'club' | 'std' | 'stiff' | 'endure';
export type Slot = 'chassis' | 'frame' | 'engine' | 'control' | 'emitter' | 'aero' | 'assist';
export interface Grades { chassis?: Grade; e0?: Grade; e1?: Grade; control?: Grade; emitter?: EmitterGrade }

/** What a grade changes. All optional; 1 / 0 means no change. */
export interface Mods { massMul?: number; massAdd?: number; drag?: number; stab?: number; thrust?: number; top?: number; turn?: number; lift?: number; spring?: number; travel?: number; hold?: number; risk?: number }
export interface Part {
  id: string; slot: Slot; model: string; grade: string; name: string; note: string; maker: MakerId;
  /** dollars to buy one */
  price: number;
  /** the league that opens it (0 Feeder .. 4 League 1) */
  lvl: number;
  /** only sold to a team its maker sponsors */
  sponsor: boolean;
  /** only sold to a team that has reached Partner with its maker */
  partner?: boolean;
  /** consumables: replaced every `life` races (billed per race at the quarterly tick) */
  life?: number;
  /** a per-race servicing kit (engines): the engine itself is a major asset and is not replaced */
  service?: number;
  mods: Mods;
}

const K = 1_000;
const GRADE_NAMES: Record<Grade, string> = { club: 'Club', std: 'Standard', pro: 'Works' };
export const GRADES: Grade[] = ['club', 'std', 'pro'];
export const EMITTER_GRADE_LIST: EmitterGrade[] = ['club', 'std', 'stiff', 'endure'];

const CHASSIS_GRADES: Record<Grade, { tag: string; price: number; mods: Mods; note: string }> = {
  club: { tag: 'Club', price: 0.55, mods: { massMul: 1.05, drag: 1.01 }, note: 'Club build: cheaper and a little heavy.' },
  std: { tag: '', price: 1, mods: {}, note: '' },
  pro: { tag: 'Carbon', price: 1.9, mods: { massMul: 0.94, drag: 0.99 }, note: 'Carbon build: lighter and quicker, much dearer.' },
};
const ENGINE_GRADES: Record<Grade, { tag: string; price: number; service: number; mods: Mods; note: string }> = {
  club: { tag: 'Club', price: 0.6, service: 1.6, mods: { thrust: 0.96, top: 0.98, massAdd: 0.004, risk: 1.25 }, note: 'Club spec: weaker, heavier, dearer to service.' },
  std: { tag: '', price: 1, service: 1, mods: {}, note: '' },
  pro: { tag: 'Works', price: 1.68, service: 0.75, mods: { thrust: 1.04, top: 1.02, massAdd: -0.004, risk: 0.8 }, note: 'Works spec: stronger, lighter, cheaper to service.' },
};
const CONTROL_GRADES: Record<Grade, { tag: string; price: number; mods: Mods; note: string }> = {
  club: { tag: 'Club', price: 0.45, mods: { turn: 0.97, stab: -0.1, drag: 1.01 }, note: 'Club pair: cheap, a little twitchy.' },
  std: { tag: '', price: 1, mods: {}, note: '' },
  pro: { tag: 'Works', price: 2.2, mods: { turn: 1.03, stab: 0.12, drag: 0.99 }, note: 'Works pair: sharper and steadier, and costly.' },
};
const EMITTER_GRADES: Record<EmitterGrade, { name: string; price: number; life: number; mods: Mods; note: string }> = {
  club: { name: 'Club emitter', price: 55 * K, life: 2, mods: { lift: 0.97 }, note: 'Cheap each, a little less lift, replaced every 2 races.' },
  std: { name: 'Standard emitter', price: 95 * K, life: 3, mods: {}, note: 'The standard unit, replaced every 3 races.' },
  stiff: { name: 'Race emitter (stiff)', price: 120 * K, life: 2, mods: { lift: 1.05, spring: 1.2, travel: -0.04, hold: 1.1 }, note: 'More lift and a firmer platform, less travel, burns out every 2 races.' },
  endure: { name: 'Endurance emitter', price: 150 * K, life: 6, mods: { lift: 0.98 }, note: 'Costs more up front, lasts 6 races.' },
};
export const AERO_PARTS: Record<keyof Aero, [string, number]> = {
  frontWing: ['Front wing', 340 * K], canards: ['Canards', 120 * K], fenders: ['Fenders', 140 * K], rearWing: ['Rear wing', 380 * K], winglets: ['Winglets', 110 * K], diffuser: ['Diffuser', 450 * K],
};
/** Thermal Exchanger Units: bought as a consumable at the quarterly ticks, never held as stock. */
export const TEU = { price: 22 * K, life: 2 };

export const CATALOGUE: Record<string, Part> = {};
const add = (p: Part) => { CATALOGUE[p.id] = p; };
/** works grades arrive two leagues after the model itself */
const gradeLvl = (lvl: number, g: Grade) => (g === 'pro' ? Math.min(4, lvl + 2) : lvl);
const join = (...s: string[]) => s.filter(Boolean).join(' ');
for (const [model, m] of Object.entries(CHASSIS_MODELS)) for (const g of GRADES) { const G = CHASSIS_GRADES[g]; add({ id: `chassis:${model}:${g}`, slot: 'chassis', model, grade: g, maker: m.maker, name: join(m.name, G.tag), note: join(m.note, G.note), price: Math.round(m.price * G.price), lvl: gradeLvl(m.lvl, g), sponsor: !!m.sponsor, mods: G.mods }); }
for (const [model, m] of Object.entries(ENGINE_MODELS)) for (const g of GRADES) { const G = ENGINE_GRADES[g]; add({ id: `engine:${model}:${g}`, slot: 'engine', model, grade: g, maker: m.maker, name: join(m.name, G.tag), note: join(m.note, G.note), price: Math.round(m.price * G.price), lvl: gradeLvl(m.lvl, g), sponsor: !!m.sponsor, service: Math.round(m.service * G.service), mods: G.mods }); }
for (const [model, m] of Object.entries(CONTROL_MODELS)) for (const g of GRADES) { const G = CONTROL_GRADES[g]; add({ id: `control:${model}:${g}`, slot: 'control', model, grade: g, maker: m.maker, name: join(m.name, G.tag), note: join(m.note, G.note), price: Math.round(m.price * G.price), lvl: gradeLvl(m.lvl, g), sponsor: !!m.sponsor, mods: G.mods }); }
for (const g of EMITTER_GRADE_LIST) { const G = EMITTER_GRADES[g]; add({ id: `emitter:emitter:${g}`, slot: 'emitter', model: 'emitter', grade: g, maker: 'okabe', name: G.name, note: G.note, price: G.price, lvl: g === 'club' || g === 'std' ? 0 : 1, sponsor: false, life: G.life, mods: G.mods }); }
for (const [model, m] of Object.entries(EMITTER_MODELS)) if (model !== 'emitter') add({ id: `emitter:${model}:std`, slot: 'emitter', model, grade: 'std', maker: m.maker, name: m.name, note: m.note, price: m.price, lvl: m.lvl, sponsor: !!m.sponsor, life: m.life, mods: {} });
for (const [k, [name, price]] of Object.entries(AERO_PARTS)) for (const [style, s] of Object.entries(AERO_STYLES)) {
  if (s.only && s.only !== k) continue;
  add({ id: `aero:${k}:${style}`, slot: 'aero', model: k, grade: style, maker: s.maker, name: s.name ? `${s.name} ${name.toLowerCase()}` : name, note: s.note, price: Math.round(price * s.price), lvl: s.lvl, sponsor: !!s.sponsor, partner: s.partner, mods: {} });
}
for (const [model, m] of Object.entries(FRAME_MODELS)) add({ id: `frame:${model}:std`, slot: 'frame', model, grade: 'std', maker: m.maker, name: m.name, note: m.note, price: m.price, lvl: m.lvl, sponsor: false, mods: {} });
for (const [model, m] of Object.entries(ASSIST_MODELS)) add({ id: `assist:${model}:std`, slot: 'assist', model, grade: 'std', maker: m.maker, name: m.name, note: m.note, price: m.price, lvl: m.lvl, sponsor: !!m.sponsor, mods: {} });

export const gradeName = (g: string) => GRADE_NAMES[g as Grade] ?? g;

export const chassisPart = (b: CarBuild) => CATALOGUE[`chassis:${b.chassis}:${b.grades?.chassis ?? 'std'}`];
export const enginePart = (b: CarBuild, i: 0 | 1) => CATALOGUE[`engine:${b.engines[i]}:${(i ? b.grades?.e1 : b.grades?.e0) ?? 'std'}`];
export const controlPart = (b: CarBuild) => CATALOGUE[`control:${b.control}:${b.grades?.control ?? 'std'}`];
export const emitterPart = (b: CarBuild) => CATALOGUE[b.emitterModel && b.emitterModel !== 'emitter' ? `emitter:${b.emitterModel}:std` : `emitter:emitter:${b.grades?.emitter ?? 'std'}`];
export const aeroStyle = (b: CarBuild, k: keyof Aero): AeroStyle => { const s = b.aeroStyles?.[k] ?? 'std'; return CATALOGUE[`aero:${k}:${s}`] ? s : 'std'; };
export const aeroPart = (b: CarBuild, k: keyof Aero) => CATALOGUE[`aero:${k}:${aeroStyle(b, k)}`];

/**
 * Why this team cannot buy a part, or null when it can. A part it already owns is never locked by league, but a sponsor-only part can only be run while that maker sponsors the team.
 */
export interface Access {
  /** the team's league level, 0 Feeder .. 4 League 1 */ lvl: number; sponsors: MakerId[]; /** testing only */ all?: boolean;
  /** makers whose partnership is strong enough to open their special parts a league early */ early?: MakerId[];
  /** makers the team is a Partner of */ partners?: MakerId[];
  /** companies whose paint the team may wear (it is their Partner) */ colours?: string[];
  /** parts a supplier has lent the team, id -> units */ supplied?: Record<string, number>;
  /** share knocked off each maker's prices */ off?: Partial<Record<MakerId, number>>;
  /** running cost discounts from sponsors: the share still paid */ cuts?: Cuts;
}
export interface Cuts { servicing?: number; cooling?: number; emitters?: number }
export const priceOf = (p: Part, a?: Access) => Math.round(p.price * (1 - (a?.off?.[p.maker] ?? 0)));
/** what the team can fit without buying: its own stock plus anything lent to it */
export function stockOf(owned: Record<string, number>, a?: Access): Record<string, number> {
  if (!a?.supplied) return owned;
  const out = { ...owned }; for (const [id, n] of Object.entries(a.supplied)) out[id] = (out[id] ?? 0) + n; return out;
}
export const LEAGUE_NAMES = ['the Feeder League', 'League 4', 'League 3', 'League 2', 'League 1'];
export function lockReason(p: Part, a: Access): 'league' | 'sponsor' | 'partner' | null {
  if (a.all || a.supplied?.[p.id]) return null;
  if (p.lvl - (p.sponsor && a.early?.includes(p.maker) ? 1 : 0) > a.lvl) return 'league';
  if (p.partner && !a.partners?.includes(p.maker)) return 'partner';
  return p.sponsor && !a.sponsors.includes(p.maker) ? 'sponsor' : null;
}

/** the parts a build is made of, as id -> how many units */
export function required(b: CarBuild): Record<string, number> {
  const out: Record<string, number> = {}, inc = (id: string, n = 1) => { out[id] = (out[id] ?? 0) + n; };
  inc(chassisPart(b).id); inc(enginePart(b, 0).id); inc(enginePart(b, 1).id); inc(controlPart(b).id); inc(emitterPart(b).id, b.emitters);
  for (const [k, on] of Object.entries(b.aero)) if (on) inc(aeroPart(b, k as keyof Aero).id);
  if (b.frame) inc(`frame:${b.frame}:std`);
  if (b.assist) inc(`assist:${b.assist}:std`);
  return out;
}

/** parts the build needs that are not owned yet (spares count), with what they cost */
export function shortfall(b: CarBuild, owned: Record<string, number>): { part: Part; qty: number }[] {
  return Object.entries(required(b)).map(([id, n]) => ({ part: CATALOGUE[id], qty: n - (owned[id] ?? 0) })).filter((x) => x.qty > 0);
}
export const costOf = (list: { part: Part; qty: number }[], a?: Access) => list.reduce((s, x) => s + priceOf(x.part, a) * x.qty, 0);
/** sponsor-only parts on the car that the team has no right to run */
export const unrunnable = (b: CarBuild, a: Access): Part[] => (a.all ? [] : Object.keys(required(b)).map((id) => CATALOGUE[id]).filter((p) => p.sponsor && (!a.sponsors.includes(p.maker) || (p.partner && !a.partners?.includes(p.maker)))));

/** Thermal Exchanger Units on the car (set by the engines) */
export const teuUnits = (b: CarBuild) => ENGINE_MODELS[b.engines[0]].teu + ENGINE_MODELS[b.engines[1]].teu;

/** How much is spent looking after the engines. Only skimping carries a risk. `fade` / `fail` are per engine, per race, before the engine's own temperament. */
export type Upkeep = 'full' | 'minimum' | 'none';
export const UPKEEP: Record<Upkeep, { name: string; cost: number; fade: number; fail: number; note: string }> = {
  full: { name: 'Full service', cost: 1, fade: 0, fail: 0, note: 'Gaskets, seals and filters done properly. No risk of engine trouble.' },
  minimum: { name: 'Bare minimum', cost: 0.4, fade: 0.14, fail: 0.025, note: 'Saves 60% of engine servicing. An engine may lose power mid-race, and now and then one gives out.' },
  none: { name: 'No servicing', cost: 0, fade: 0.3, fail: 0.1, note: 'Spends nothing. Expect trouble: faded engines are common and failures are a real possibility.' },
};
/** the chance per race that each engine fades, or fails outright, at the car's current upkeep */
export function engineRisk(b: CarBuild, i: 0 | 1): { fade: number; fail: number } {
  const u = UPKEEP[b.upkeep ?? 'full'], k = ENGINE_MODELS[b.engines[i]].risk * (enginePart(b, i).mods.risk ?? 1);
  return { fade: Math.min(0.85, u.fade * k), fail: Math.min(0.5, u.fail * k) };
}

/** what one race costs to run, itemised: emitter and TEU replacements spread over their life, plus the engines' servicing kits */
export function runningBreakdown(b: CarBuild, cuts: Cuts = {}): { label: string; amount: number; note: string }[] {
  const e = emitterPart(b), e0 = enginePart(b, 0), e1 = enginePart(b, 1), t = teuUnits(b), u = UPKEEP[b.upkeep ?? 'full'];
  return [
    { label: 'Emitters', amount: Math.round(((b.emitters * e.price) / (e.life ?? 1)) * (cuts.emitters ?? 1)), note: `${b.emitters} x ${e.name}, replaced every ${e.life ?? 1} races` },
    { label: 'Cooling units', amount: Math.round(((t * TEU.price) / TEU.life) * (cuts.cooling ?? 1)), note: `${t} thermal exchanger units, replaced every ${TEU.life} races` },
    { label: 'Engine servicing', amount: Math.round(((e0.service ?? 0) + (e1.service ?? 0)) * u.cost * (cuts.servicing ?? 1)), note: `${e0.name} and ${e1.name}: ${u.name.toLowerCase()}` },
  ];
}
export const runningPerRace = (b: CarBuild, cuts?: Cuts): number => runningBreakdown(b, cuts).reduce((s, x) => s + x.amount, 0);

export function money(n: number): string {
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '')}M`;
  if (a >= 1e3) return `${s}$${Math.round(a / 1e3)}k`;
  return `${s}$${Math.round(a)}`;
}

/** The team's money and stock. Owned counts are by part id; spares are whatever is owned beyond what the car uses. */
export type LedgerKind = 'parts' | 'running' | 'test' | 'repair' | 'prize' | 'sponsor' | 'loan';
export interface LedgerLine { day: number; text: string; amount: number; kind?: LedgerKind }
export interface Assets { cash: number; owned: Record<string, number>; ledger: LedgerLine[]; charged: string[]; /** repair costs incurred in each race ("year:roundId"), billed as one line per race at the quarterly tick */ repairs?: Record<string, number> }
/** the opening balance: a cushion of about six races' running costs, or a couple of worthwhile upgrades. Income comes from sponsors and prize money (world/sponsors.ts). */
export const START_CASH = 2_000_000;
export const TEST_CASH = 100_000_000;

/** assets for a save that has none: the team owns the parts of its current car */
export const newAssets = (b: CarBuild): Assets => ({ cash: START_CASH, owned: required(b), ledger: [], charged: [] });

/** buy everything the build is missing, if the cash covers it and nothing is locked. Returns what it did. */
export function buyMissing(a: Assets, b: CarBuild, day = 0, access?: Access): { ok: boolean; cost: number; short: number; bought: number; locked?: Part[] } {
  const list = shortfall(b, stockOf(a.owned, access)), cost = costOf(list, access);
  if (!list.length && !(access && unrunnable(b, access).length)) return { ok: true, cost: 0, short: 0, bought: 0 };
  const locked = access ? [...new Set([...unrunnable(b, access), ...list.filter((x) => lockReason(x.part, access)).map((x) => x.part)])] : [];
  if (locked.length) return { ok: false, cost, short: 0, bought: 0, locked };
  if (cost > a.cash) return { ok: false, cost, short: cost - a.cash, bought: 0 };
  for (const { part, qty } of list) a.owned[part.id] = (a.owned[part.id] ?? 0) + qty;
  a.cash -= cost; a.ledger.push({ day, text: `Bought ${list.map((x) => `${x.qty}x ${x.part.name}`).join(', ')}`, amount: -cost, kind: 'parts' });
  return { ok: true, cost, short: 0, bought: list.reduce((s, x) => s + x.qty, 0) };
}
/** buy a single unit of one part (from the parts store) */
export function buyOne(a: Assets, id: string, day = 0, access?: Access): boolean {
  const p = CATALOGUE[id]; if (!p) return false; const price = priceOf(p, access); if (price > a.cash || (access && lockReason(p, access))) return false;
  a.owned[id] = (a.owned[id] ?? 0) + 1; a.cash -= price; a.ledger.push({ day, text: `Bought ${p.name}`, amount: -price, kind: 'parts' }); return true;
}
