import type { CarBuild } from './types.ts';

/**
 * The parts catalogue. A "model" (Needle, Cyclone, Blade...) is the shape the car is drawn with; a "grade" is a purchasable variant of it with its own price, running cost and small
 * stat changes. No grade is strictly better: the cheap ones are heavier or weaker and cost more to run, the premium ones are lighter and sharper but cost a great deal up front.
 * Every number is a working placeholder (prices are in dollars, roughly F1-scale, a little above). Stock ('std') grades change nothing, so existing builds drive exactly as before.
 *
 * Wear is deliberately faked: a consumable "lasts N races" and its replacement cost is simply billed at the quarterly finance ticks (see world/finance.ts); nothing is tracked per part.
 */
export type Grade = 'club' | 'std' | 'pro';
export type EmitterGrade = 'club' | 'std' | 'stiff' | 'endure';
export type Slot = 'chassis' | 'engine' | 'control' | 'emitter' | 'aero';
export interface Grades { chassis?: Grade; e0?: Grade; e1?: Grade; control?: Grade; emitter?: EmitterGrade }

/** What a part changes. All optional; 1 / 0 means no change. */
export interface Mods { massMul?: number; massAdd?: number; drag?: number; stab?: number; thrust?: number; top?: number; turn?: number; lift?: number }
export interface Part {
  id: string; slot: Slot; model: string; grade: string; name: string; note: string;
  /** dollars to buy one */
  price: number;
  /** consumables: replaced every `life` races (billed per race at the quarterly tick) */
  life?: number;
  /** a per-race servicing kit (engines): the engine itself is a major asset and is not replaced */
  service?: number;
  mods: Mods;
}

const M = 1_000_000, K = 1_000;
const GRADE_NAMES: Record<Grade, string> = { club: 'Club', std: 'Standard', pro: 'Pro' };

const CHASSIS_BASE: Record<string, [string, number]> = { needle: ['Needle', 1.4 * M], maul: ['Maul', 1.2 * M], warden: ['Warden', 1.3 * M] };
const CHASSIS_GRADES: Record<Grade, { tag: string; price: number; mods: Mods; note: string }> = {
  club: { tag: 'Club', price: 0.55, mods: { massMul: 1.05, drag: 1.01 }, note: 'Cheap and a little heavy.' },
  std: { tag: '', price: 1, mods: {}, note: 'The standard tub.' },
  pro: { tag: 'Carbon', price: 1.9, mods: { massMul: 0.94, drag: 0.99 }, note: 'Lighter and quicker, and much dearer.' },
};
const ENGINE_BASE: Record<string, { names: Record<Grade, string>; price: Record<Grade, number> }> = {
  cyclone: { names: { club: 'Cyclone CX-1', std: 'Cyclone CX-4', pro: 'Cyclone CX-7 Works' }, price: { club: 3.2 * M, std: 5.4 * M, pro: 9.0 * M } },
  lance: { names: { club: 'Lance L-1', std: 'Lance L-3', pro: 'Lance L-6 Works' }, price: { club: 2.6 * M, std: 4.6 * M, pro: 7.8 * M } },
};
const ENGINE_GRADES: Record<Grade, { mods: Mods; service: number; note: string }> = {
  club: { mods: { thrust: 0.96, top: 0.98, massAdd: 0.004 }, service: 90 * K, note: 'Cheaper to buy, weaker and heavier, dearer to service.' },
  std: { mods: {}, service: 55 * K, note: 'The standard unit.' },
  pro: { mods: { thrust: 1.04, top: 1.02, massAdd: -0.004 }, service: 40 * K, note: 'Stronger and lighter, cheap to service, very expensive.' },
};
const CONTROL_BASE: Record<string, [string, number]> = { blade: ['Blade fins', 0.55 * M], delta: ['Delta vanes', 0.6 * M], plank: ['Plank and strut', 0.5 * M] };
const CONTROL_GRADES: Record<Grade, { tag: string; price: number; mods: Mods; note: string }> = {
  club: { tag: 'Club', price: 0.45, mods: { turn: 0.97, stab: -0.1, drag: 1.01 }, note: 'Cheap, a little twitchy.' },
  std: { tag: '', price: 1, mods: {}, note: 'The standard pair.' },
  pro: { tag: 'Pro', price: 2.2, mods: { turn: 1.03, stab: 0.12, drag: 0.99 }, note: 'Sharper and steadier, and costly.' },
};
const EMITTER_GRADES: Record<EmitterGrade, { name: string; price: number; life: number; mods: Mods; note: string }> = {
  club: { name: 'Club emitter', price: 55 * K, life: 2, mods: { lift: 0.97 }, note: 'Cheap each, a little less lift, replaced every 2 races.' },
  std: { name: 'Standard emitter', price: 95 * K, life: 3, mods: {}, note: 'The standard unit, replaced every 3 races.' },
  stiff: { name: 'Race emitter (stiff)', price: 120 * K, life: 2, mods: { lift: 1.05 }, note: 'More lift, burns out every 2 races: dear to run.' },
  endure: { name: 'Endurance emitter', price: 150 * K, life: 6, mods: { lift: 0.98 }, note: 'Costs more up front, lasts 6 races.' },
};
export const AERO_PARTS: Record<string, [string, number]> = {
  frontWing: ['Front wing', 340 * K], canards: ['Canards', 120 * K], fenders: ['Fenders', 140 * K], rearWing: ['Rear wing', 380 * K], winglets: ['Winglets', 110 * K], diffuser: ['Diffuser', 450 * K],
};
/** Thermal Exchanger Units: bought as a consumable at the quarterly ticks, never held as stock. */
export const TEU = { price: 22 * K, life: 2 };

export const CATALOGUE: Record<string, Part> = {};
const add = (p: Part) => { CATALOGUE[p.id] = p; };
for (const [model, [name, base]] of Object.entries(CHASSIS_BASE)) for (const g of Object.keys(CHASSIS_GRADES) as Grade[]) { const G = CHASSIS_GRADES[g]; add({ id: `chassis:${model}:${g}`, slot: 'chassis', model, grade: g, name: `${name}${G.tag ? ' ' + G.tag : ''}`, note: G.note, price: Math.round(base * G.price), mods: G.mods }); }
for (const [model, E] of Object.entries(ENGINE_BASE)) for (const g of Object.keys(ENGINE_GRADES) as Grade[]) { const G = ENGINE_GRADES[g]; add({ id: `engine:${model}:${g}`, slot: 'engine', model, grade: g, name: E.names[g], note: G.note, price: E.price[g], service: G.service, mods: G.mods }); }
for (const [model, [name, base]] of Object.entries(CONTROL_BASE)) for (const g of Object.keys(CONTROL_GRADES) as Grade[]) { const G = CONTROL_GRADES[g]; add({ id: `control:${model}:${g}`, slot: 'control', model, grade: g, name: `${name}${G.tag ? ' ' + G.tag : ''}`, note: G.note, price: Math.round(base * G.price), mods: G.mods }); }
for (const g of Object.keys(EMITTER_GRADES) as EmitterGrade[]) { const G = EMITTER_GRADES[g]; add({ id: `emitter:emitter:${g}`, slot: 'emitter', model: 'emitter', grade: g, name: G.name, note: G.note, price: G.price, life: G.life, mods: G.mods }); }
for (const [k, [name, price]] of Object.entries(AERO_PARTS)) add({ id: `aero:${k}:std`, slot: 'aero', model: k, grade: 'std', name, note: 'Aero piece.', price, mods: {} });

export const gradeName = (g: string) => GRADE_NAMES[g as Grade] ?? g;
export const GRADES: Grade[] = ['club', 'std', 'pro'];
export const EMITTER_GRADE_LIST: EmitterGrade[] = ['club', 'std', 'stiff', 'endure'];
/** the grade options of a slot */
export const gradesOf = (slot: Slot): string[] => (slot === 'emitter' ? EMITTER_GRADE_LIST : GRADES);

export const chassisPart = (b: CarBuild) => CATALOGUE[`chassis:${b.chassis}:${b.grades?.chassis ?? 'std'}`];
export const enginePart = (b: CarBuild, i: 0 | 1) => CATALOGUE[`engine:${b.engines[i]}:${(i ? b.grades?.e1 : b.grades?.e0) ?? 'std'}`];
export const controlPart = (b: CarBuild) => CATALOGUE[`control:${b.control}:${b.grades?.control ?? 'std'}`];
export const emitterPart = (b: CarBuild) => CATALOGUE[`emitter:emitter:${b.grades?.emitter ?? 'std'}`];

/** the parts a build is made of, as id -> how many units */
export function required(b: CarBuild): Record<string, number> {
  const out: Record<string, number> = {}, inc = (id: string, n = 1) => { out[id] = (out[id] ?? 0) + n; };
  inc(chassisPart(b).id); inc(enginePart(b, 0).id); inc(enginePart(b, 1).id); inc(controlPart(b).id); inc(emitterPart(b).id, b.emitters);
  for (const [k, on] of Object.entries(b.aero)) if (on) inc(`aero:${k}:std`);
  return out;
}

/** parts the build needs that are not owned yet (spares count), with what they cost */
export function shortfall(b: CarBuild, owned: Record<string, number>): { part: Part; qty: number }[] {
  return Object.entries(required(b)).map(([id, n]) => ({ part: CATALOGUE[id], qty: n - (owned[id] ?? 0) })).filter((x) => x.qty > 0);
}
export const costOf = (list: { part: Part; qty: number }[]) => list.reduce((s, x) => s + x.part.price * x.qty, 0);

/** Thermal Exchanger Units on the car (set by the engines) */
export const teuUnits = (b: CarBuild, teuPerEngine: (id: string) => number) => teuPerEngine(b.engines[0]) + teuPerEngine(b.engines[1]);

/** what one race costs to run, itemised: emitter and TEU replacements spread over their life, plus the engines' servicing kits */
export function runningBreakdown(b: CarBuild, teuPerEngine: (id: string) => number): { label: string; amount: number; note: string }[] {
  const em = emitterPart(b), e0 = enginePart(b, 0), e1 = enginePart(b, 1), t = teuUnits(b, teuPerEngine);
  return [
    { label: 'Emitters', amount: Math.round((b.emitters * em.price) / (em.life ?? 1)), note: `${b.emitters} x ${em.name}, replaced every ${em.life ?? 1} races` },
    { label: 'Cooling units', amount: Math.round((t * TEU.price) / TEU.life), note: `${t} thermal exchanger units, replaced every ${TEU.life} races` },
    { label: 'Engine servicing', amount: (e0.service ?? 0) + (e1.service ?? 0), note: `${e0.name} and ${e1.name}: gaskets, seals, filters` },
  ];
}
export const runningPerRace = (b: CarBuild, teuPerEngine: (id: string) => number): number => runningBreakdown(b, teuPerEngine).reduce((s, x) => s + x.amount, 0);

/** the combined stat changes of a build's parts */
export function modsOf(b: CarBuild) {
  const c = chassisPart(b).mods, e0 = enginePart(b, 0).mods, e1 = enginePart(b, 1).mods, k = controlPart(b).mods, em = emitterPart(b).mods;
  return {
    massMul: c.massMul ?? 1, engineMass: (e0.massAdd ?? 0) + (e1.massAdd ?? 0), thrust0: e0.thrust ?? 1, thrust1: e1.thrust ?? 1, top0: e0.top ?? 1, top1: e1.top ?? 1,
    drag: (c.drag ?? 1) * (k.drag ?? 1), stab: k.stab ?? 0, turn: k.turn ?? 1, lift: em.lift ?? 1,
  };
}

export function money(n: number): string {
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '')}M`;
  if (a >= 1e3) return `${s}$${Math.round(a / 1e3)}k`;
  return `${s}$${Math.round(a)}`;
}

/** The team's money and stock. Owned counts are by part id; spares are whatever is owned beyond what the car uses. */
export type LedgerKind = 'parts' | 'running' | 'test' | 'repair';
export interface LedgerLine { day: number; text: string; amount: number; kind?: LedgerKind }
export interface Assets { cash: number; owned: Record<string, number>; ledger: LedgerLine[]; charged: string[]; /** repair costs incurred in each race ("year:roundId"), billed as one line per race at the quarterly tick */ repairs?: Record<string, number> }
/** placeholder opening balance: there is no income yet (sponsors and prize money come with the finance system), so money only goes down until then */
export const START_CASH = 2 * M;
export const TEST_CASH = 100 * M;

/** assets for a save that has none: the team owns the parts of its current car */
export const newAssets = (b: CarBuild): Assets => ({ cash: START_CASH, owned: required(b), ledger: [], charged: [] });

/** buy everything the build is missing, if the cash covers it. Returns what it did. */
export function buyMissing(a: Assets, b: CarBuild, day = 0): { ok: boolean; cost: number; short: number; bought: number } {
  const list = shortfall(b, a.owned), cost = costOf(list);
  if (!list.length) return { ok: true, cost: 0, short: 0, bought: 0 };
  if (cost > a.cash) return { ok: false, cost, short: cost - a.cash, bought: 0 };
  for (const { part, qty } of list) a.owned[part.id] = (a.owned[part.id] ?? 0) + qty;
  a.cash -= cost; a.ledger.push({ day, text: `Bought ${list.map((x) => `${x.qty}x ${x.part.name}`).join(', ')}`, amount: -cost, kind: 'parts' });
  return { ok: true, cost, short: 0, bought: list.reduce((s, x) => s + x.qty, 0) };
}
/** buy a single unit of one part (from the parts store) */
export function buyOne(a: Assets, id: string, day = 0): boolean {
  const p = CATALOGUE[id]; if (!p || p.price > a.cash) return false;
  a.owned[id] = (a.owned[id] ?? 0) + 1; a.cash -= p.price; a.ledger.push({ day, text: `Bought ${p.name}`, amount: -p.price, kind: 'parts' }); return true;
}
