import type { CareerState } from './types.ts';

/**
 * Adaptive difficulty (invisible; user design 2026-12-05). The field gets sharper as the human gets faster but always stays slightly
 * behind them, so the challenge never exceeds the player's current ability, and it never drops below baseline.
 *
 *  - The human's pace index is how much faster their best CLEAN lap (no assist, no malus, human-driven) is than the AI's baseline
 *    ("par") lap in the same car on the same circuit: it measures the driver, not the car, so upgrades stay worth buying.
 *  - The index is a ratchet: it rises quickly when the player improves and falls only slowly, so slow practice can't weaken the field.
 *  - The field's driver `edge` (0..1, see `driverPlan`) is how much sharper the rivals execute: they chase a share `k` of the player's
 *    margin, a larger share in higher leagues. Edge changes execution and mistakes only, never a rival's personality.
 */
export const ADAPT = {
  /** lap-time gain the AI gets at full edge (measured on Kestrel Ridge: 3.5-4.2%); the gain curve is 1-(1-e)^2 */
  maxGain: 0.038,
  /** share of the player's margin over par that the best rivals will match, by league */
  k: { feeder: 0.5, league3: 0.65, league2: 0.8, league1: 0.9 } as Record<CareerState['league'], number>,
  rise: 0.6, fall: 0.15, cap: 0.15,
};
/** Fraction by which a clean lap beats the par lap (positive = faster than par). */
export const paceIndex = (par: number, clean: number) => (Number.isFinite(clean) && clean > 0 ? par / clean - 1 : null);
/** The ratchet. `measured` is null when the race produced no clean human lap; the index is never below 0 (baseline). */
export function updateIndex(prev: number, measured: number | null) {
  if (measured === null) return prev;
  const m = Math.min(ADAPT.cap, measured), next = prev + (m - prev) * (m > prev ? ADAPT.rise : ADAPT.fall);
  return Math.max(0, next);
}
/** The edge the rivals race with for a player at `index` (0 = baseline field). */
export function fieldEdge(index: number, league: CareerState['league'] = 'feeder') {
  const gain = Math.max(0, index) * ADAPT.k[league];
  return Math.max(0, Math.min(1, 1 - Math.sqrt(Math.max(0, 1 - gain / ADAPT.maxGain))));
}
