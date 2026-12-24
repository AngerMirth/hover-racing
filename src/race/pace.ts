// How a driver's skill level (0..1) turns into the way they drive. 0 is a nervous beginner, 1 the quickest the car can legally be driven.
/**
 * The level of the reference driver every pace index is measured against (par.ts). Chosen so the reference lap stays where it has always been
 * (63.4 s on Kestrel, 37.1 s on the Proving Loop) and saved careers keep their meaning. Also the level of anyone whose level is not set.
 */
export const PAR_LEVEL = 0.39;
export function paceAt(level: number) {
  const v = Math.max(0, Math.min(1, level));
  return { line: v ** 0.6, corner: 0.34 + 0.66 * v, brake: 0.45 + 0.55 * v, power: 0.64 + 0.36 * v };
}
