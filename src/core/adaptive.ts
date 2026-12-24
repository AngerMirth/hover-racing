/**
 * Adaptive difficulty (invisible; user design 2026-12-05, re-ranged 2026-12-24). The field gets sharper as the human gets faster but always
 * stays slightly behind them, so the challenge never exceeds the player's current ability, and it never drops below the league's baseline.
 *
 *  - The human's pace index is how much faster their best CLEAN lap (no assist, no malus, human-driven) is than a reference driver's
 *    ("par") lap in the same car on the same circuit: it measures the driver, not the car, so upgrades stay worth buying.
 *  - The index is a ratchet: it rises quickly when the player improves and falls only slowly, so slow practice can't weaken the field.
 *  - Every rival gets a target pace as a share of par in their own car: the league's best sits a small margin behind the player, the rest
 *    are spread behind the best by their own skill. That changes how well they drive, never who they are (style, persona, approach).
 */
export const ADAPT = {
  /** how far behind the player's best pace the league's best rival sits (share of a lap): tighter the higher the league */
  margin: { feeder: 0.015, league4: 0.012, league3: 0.009, league2: 0.006, league1: 0.003 } as Record<string, number>,
  /** the league's best rival before the player has shown anything, as a share of the reference lap */
  base: { feeder: 1.0, league4: 0.975, league3: 0.95, league2: 0.925, league1: 0.9 } as Record<string, number>,
  /** how far the weakest driver on a grid is behind the best one */
  spread: 0.065,
  rise: 0.6, fall: 0.15, cap: 0.26,
};
/** Fraction by which a clean lap beats the par lap (positive = faster than par). */
export const paceIndex = (par: number, clean: number) => (Number.isFinite(clean) && clean > 0 ? par / clean - 1 : null);
/** The ratchet. `measured` is null when the race produced no clean human lap; the index is never below 0 (baseline). */
export function updateIndex(prev: number, measured: number | null) {
  if (measured === null) return prev;
  const m = Math.min(ADAPT.cap, measured), next = prev + (m - prev) * (m > prev ? ADAPT.rise : ADAPT.fall);
  return Math.max(0, next);
}
/**
 * The lap a rival aims to drive, as a share of par (smaller = faster), for a player at `index`. `skill` is where this driver stands among
 * their league (0..1, 1 = best). `close` shrinks the margin for a driver who is out to beat the player in particular.
 */
export function rivalPace(index: number, league: string, skill: number, close = 1) {
  const margin = (ADAPT.margin[league] ?? ADAPT.margin.feeder) * close, base = ADAPT.base[league] ?? ADAPT.base.feeder;
  return Math.min(base, (1 + margin) / (1 + Math.max(0, index))) * (1 + ADAPT.spread * (1 - Math.max(0, Math.min(1, skill))));
}
