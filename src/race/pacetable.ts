// Generated: how long a lap takes at each skill level (0, 0.1 .. 1) as a share of the reference lap (par.ts), per circuit and ride height, starter car alone.
import type { RideHeight } from '../core/types.ts';
const TABLE: Record<string, Record<RideHeight, number[]>> = {
  kestrel: {
    low: [1.3080, 1.1849, 1.1146, 1.0616, 1.0241, 0.9974, 0.9801, 0.9667, 0.9592, 0.9537, 0.9495],
    medium: [1.2984, 1.1730, 1.0957, 1.0364, 0.9983, 0.9663, 0.9388, 0.9217, 0.9186, 0.9096, 0.9036],
    high: [1.3574, 1.2054, 1.1099, 1.0343, 0.9837, 0.9438, 0.9192, 0.8883, 0.8786, 0.8559, 0.8405],
  },
  proving: {
    low: [1.3402, 1.2156, 1.1343, 1.0719, 1.0255, 0.9930, 0.9714, 0.9570, 0.9349, 0.9220, 0.9142],
    medium: [1.3157, 1.1769, 1.1032, 1.0439, 0.9971, 0.9626, 0.9383, 0.9146, 0.8934, 0.8810, 0.8689],
    high: [1.3756, 1.2391, 1.1480, 1.0784, 1.0268, 0.9754, 0.9371, 0.9180, 0.8912, 0.8569, 0.8364],
  },
};
const table = (trackId: string) => TABLE[trackId] ?? TABLE.kestrel; // a circuit nobody has measured drives like Kestrel
/** The skill level that laps at `pace` (share of par) here. */
export function levelFor(trackId: string, ride: RideHeight, pace: number) {
  const t = table(trackId)[ride];
  if (pace >= t[0]) return 0;
  for (let i = 1; i < t.length; i++) if (pace >= t[i]) return (i - 1 + (t[i - 1] - pace) / (t[i - 1] - t[i])) / (t.length - 1);
  return 1;
}
/** Teams commit to a ride height that can deliver what their driver is capable of: the one they fancy, unless it is simply too slow here. */
export function rideFor(trackId: string, fancy: RideHeight, pace: number): RideHeight {
  const t = table(trackId), can = (h: RideHeight) => t[h][t[h].length - 1];
  if (can(fancy) <= pace) return fancy;
  return (['medium', 'high'] as RideHeight[]).filter((h) => h !== fancy).find((h) => can(h) <= pace) ?? (['low', 'medium', 'high'] as RideHeight[]).sort((a, b) => can(a) - can(b))[0];
}
