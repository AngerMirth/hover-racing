import type { CarBuild } from '../core/types.ts';
import { carStats, type CarStats } from '../core/stats.ts';
import { CATALOGUE, controlPart, emitterPart } from '../core/parts.ts';

/**
 * Race damage. Three kinds of part can be hurt (engines are never broken in a race: they are only serviced):
 *  - emitters, each with a health 0..1: grinding against another car (emitters are what touches) wears them slowly and can never destroy one (it stops at GRIND_FLOOR);
 *    only a hard hit can cripple or kill one. Lost lift and a lopsided set both hurt the car, and a lopsided set pulls it toward the weak side.
 *  - aero pieces, each with a health 0..1: a hit bends and cracks them (their effects fade with the health) and a big enough one, or a second one, snaps them off at 0.
 *  - the control surfaces, which a hard hit can bend (less turning, less stability).
 * Most contact does nothing: only hard hits (a big impact, a wall strike, a bad landing) can break anything, and then only sometimes. Heavier cars are tougher.
 * Damage is repaired in a pit stop (or in the workshop afterwards); the cost of every repair is added up per race and billed at the quarterly tick (see world/finance.ts).
 */
export const AERO_KEYS = ['frontWing', 'canards', 'fenders', 'rearWing', 'winglets', 'diffuser'] as const;
export interface Damage { em: number[]; aero: Record<string, number>; ctl: number }
/** which side an emitter is on (-1 / +1 matching track `lat`; 0 = the middle one of an odd set) and which pair along the car (0 = the front pair) */
export const emitterSide = (i: number, n: number) => (n % 2 && i === n - 1 ? 0 : i % 2 ? 1 : -1);
export const emitterPair = (i: number) => i >> 1;

export const GRIND_RATE = 0.01;   // emitter health lost per second of grinding (1% a second)
export const GRIND_FLOOR = 0.55;  // grinding can weaken an emitter but never destroy it
/** hits below `t` never damage; the chance then rises to certain at t + w (before the toughness factor) */
/** Car-to-car damage is scaled by how hard the hit was: nothing below `t` (rubbing is grinding only), certain at t + w, and the harder past `t` the more parts go and the deeper the harm. */
export const HARD = { car: { t: 18, w: 18 }, wall: { t: 18, w: 22 }, land: { t: 8, w: 10 } } as const;
export const PULL = 0.3;          // yaw rate (rad/s) a car with all of one side's emitters gone is pulled toward that side

export const newDamage = (b: CarBuild): Damage => ({ em: Array(b.emitters).fill(1), aero: Object.fromEntries(Object.entries(b.aero).filter(([, on]) => on).map(([k]) => [k, 1])), ctl: 1 });

/** the car's stats with its damage applied, and the pull toward its weak side */
export function damagedStats(b: CarBuild, d: Damage): { stats: CarStats; pull: number; lift: number } {
  const aero = { ...b.aero } as Record<string, boolean>; for (const k of AERO_KEYS) if (aero[k] && (d.aero[k] ?? 1) <= 0) aero[k] = false;
  const s = carStats({ ...b, aero: aero as unknown as CarBuild['aero'] }), n = d.em.length;
  // a hurt (not yet lost) piece gives part of what it would give if it were gone: the stats slide toward the 'without it' car in step with its damage
  for (const k of AERO_KEYS) {
    const h = d.aero[k] ?? 1; if (!aero[k] || h >= 1) continue;
    const w = carStats({ ...b, aero: { ...aero, [k]: false } as unknown as CarBuild['aero'] });
    for (const f of Object.keys(s) as (keyof CarStats)[]) if (typeof s[f] === 'number' && typeof w[f] === 'number') (s as unknown as Record<string, number>)[f] += ((w[f] as number) - (s[f] as number)) * (1 - h);
  }
  let miss = 0, mL = 0, mR = 0; d.em.forEach((h, i) => { const m = 1 - h, side = emitterSide(i, n); miss += m; if (side < 0) mL += m; else if (side > 0) mR += m; });
  const lf = Math.max(0.4, 1 - miss / n), imb = (mR - mL) / Math.max(1, n / 2);
  s.lift *= lf; s.topSpeed *= 0.85 + 0.15 * lf; s.grip *= 0.8 + 0.2 * lf;
  s.stability *= (1 - 0.5 * Math.abs(imb)) * (0.7 + 0.3 * d.ctl); s.turn *= 0.6 + 0.4 * d.ctl;
  return { stats: s, pull: imb * PULL, lift: lf };
}

/** how many parts are lost or badly hurt (what makes a rival come in) */
export const lostParts = (d: Damage) => d.em.filter((h) => h < 0.5).length + Object.values(d.aero).filter((h) => h < 0.5).length + (d.ctl <= 0.75 ? 1 : 0);

export interface Hit { kind: 'car' | 'wall' | 'land'; power: number; /** contact direction in the car's frame: + forward, and + toward the +lat side */ fwd: number; lat: number; /** where along the car, m, + forward */ lever: number }
const pick = <T,>(a: T[], u: number) => a[Math.min(a.length - 1, Math.floor(u * a.length))];

function emitterAt(d: Damage, side: number, lever: number): number {
  const n = d.em.length, pairs = Math.max(1, Math.ceil(n / 2)), want = Math.round(((1.55 - Math.max(-1.55, Math.min(1.55, lever))) / 3.1) * (pairs - 1));
  let best = -1, bd = 99; d.em.forEach((_, i) => { const s = emitterSide(i, n); if (side !== 0 && s !== side && s !== 0) return; const dd = Math.abs(emitterPair(i) - want) + (s === side ? 0 : 0.5); if (dd < bd) { bd = dd; best = i; } });
  return best < 0 ? 0 : best;
}
/** wear from grinding: only the emitter on the side in contact, never below the floor */
export function grind(d: Damage, lat: number, lever: number, dt: number) {
  const i = emitterAt(d, lat >= 0 ? 1 : -1, lever); d.em[i] = Math.max(Math.min(d.em[i], GRIND_FLOOR), d.em[i] - GRIND_RATE * dt);
}

/** roll for damage from a hard hit. `u` are fresh random numbers 0..1. Returns what broke (empty most of the time). Mutates `d`. */
export function rollHit(d: Damage, h: Hit, mass: number, u: () => number): string[] {
  const H = HARD[h.kind], tough = 1 / Math.pow(Math.max(0.6, mass), 1.5), car = h.kind === 'car', s = Math.max(0, Math.min(1.3, (h.power - H.t) / H.w));
  const chance = Math.pow(Math.min(1, s), car ? 2 : 1.3) * tough;
  if (u() >= chance) return [];
  // a car hit hurts more the harder it is: a kamikaze (s near 1 and beyond) takes several parts at once
  const out: string[] = [], count = car ? 1 + (s > 0.5 && u() < s ? 1 : 0) + (s > 0.85 && u() < s - 0.4 ? 1 : 0) : h.power > H.t + H.w * 0.85 && u() < 0.5 ? 2 : 1, deep = car ? 0.7 + 0.8 * s * s : 1, snap = H.t + H.w * 0.85;
  for (let n = 0; n < count; n++) {
    const present = (ks: string[]) => ks.filter((k) => (d.aero[k] ?? 0) > 0);
    const opts: string[] = [];
    if (h.kind === 'land') { opts.push(...present(['diffuser']), 'emitter', 'emitter'); }
    else if (h.fwd > 0.55) opts.push(...present(['frontWing', 'canards']), 'emitter');
    else if (h.fwd < -0.55) opts.push(...present(['rearWing', 'winglets', 'diffuser']), 'emitter');
    else opts.push(...present(['fenders']), 'control', 'emitter', 'emitter');
    const what = pick(opts, u());
    if (what === 'emitter') {
      const i = h.kind === 'land' ? Math.floor(u() * d.em.length) : emitterAt(d, h.lat >= 0 ? 1 : -1, h.lever); if (d.em[i] <= 0) continue;
      const left = d.em[i] - (0.3 + 0.5 * u()) * deep; d.em[i] = left < 0.15 ? 0 : left; out.push(d.em[i] === 0 ? `emitter ${i + 1} lost` : `emitter ${i + 1} damaged`);
    } else if (what === 'control') { if (d.ctl > 0.4) { d.ctl = Math.max(0.4, d.ctl - 0.25); out.push('control surface bent'); } }
    else {
      const left = (d.aero[what] ?? 1) - (0.3 + 0.5 * u()) * deep; d.aero[what] = left < 0.15 || h.power > snap ? 0 : left;
      out.push(d.aero[what] === 0 ? `${what} lost` : `${what} damaged`);
    }
  }
  return out;
}

export interface RepairItem { name: string; cost: number }
const AERO_NAME: Record<string, string> = { frontWing: 'Front wing', canards: 'Canards', fenders: 'Fenders', rearWing: 'Rear wing', winglets: 'Winglets', diffuser: 'Diffuser' };
/** what a repair would replace and what it costs: emitters and aero pieces below 85%, bent control surfaces (a share of a pair). Everything else is just serviced for nothing. */
export function repairPlan(b: CarBuild, d: Damage): { items: RepairItem[]; cost: number } {
  const items: RepairItem[] = [], em = emitterPart(b), ctl = controlPart(b);
  const nEm = d.em.filter((h) => h < 0.85).length; if (nEm) items.push({ name: `${nEm} x ${em.name}`, cost: nEm * em.price });
  for (const k of AERO_KEYS) if ((d.aero[k] ?? 1) < 0.85) items.push({ name: AERO_NAME[k], cost: CATALOGUE[`aero:${k}:std`].price });
  if (d.ctl < 0.95) items.push({ name: `${ctl.name} repair`, cost: Math.round(ctl.price * 0.4) });
  return { items, cost: items.reduce((s, x) => s + x.cost, 0) };
}
/** what the garage has to put right after a session (same thresholds as `repairPlan`), for the mechanic to talk about */
export interface Broken { emitters: number; lost: string[]; hurt: string[]; control: boolean }
export function brokenParts(d: Damage): Broken {
  const name = (k: string) => AERO_NAME[k].toLowerCase();
  return { emitters: d.em.filter((h) => h < 0.85).length, lost: AERO_KEYS.filter((k) => (d.aero[k] ?? 1) <= 0).map(name), hurt: AERO_KEYS.filter((k) => { const h = d.aero[k] ?? 1; return h > 0 && h < 0.85; }).map(name), control: d.ctl < 0.95 };
}
/** two sessions' repairs told as one (a simulated weekend) */
export const mergeBroken = (a: Broken | null, b: Broken): Broken => (a ? { emitters: a.emitters + b.emitters, lost: [...new Set([...a.lost, ...b.lost])], hurt: [...new Set([...a.hurt, ...b.hurt])], control: a.control || b.control } : b);
export function repairAll(b: CarBuild, d: Damage) { const n = newDamage(b); d.em = n.em; d.aero = n.aero; d.ctl = 1; }
/** a short readout of the damage for the HUD */
export function describe(d: Damage): string[] {
  const out: string[] = []; const lost = d.em.filter((h) => h <= 0).length, weak = d.em.filter((h) => h > 0 && h < 0.85).length;
  if (lost) out.push(`${lost} emitter${lost > 1 ? 's' : ''} lost`); if (weak) out.push(`${weak} emitter${weak > 1 ? 's' : ''} weak`);
  for (const k of AERO_KEYS) { const h = d.aero[k] ?? 1; if (h <= 0) out.push(`${AERO_NAME[k]} lost`); else if (h < 0.85) out.push(`${AERO_NAME[k]} damaged`); }
  if (d.ctl < 0.95) out.push('control surface bent'); return out;
}
