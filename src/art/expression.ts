/** The faces a person can pull on a call. Each is a set of small moves of the same brows, lids, mouth and head, so that one can blend into another. */
export interface FaceParams {
  /** brows: + = drawn down in the middle (anger), - = raised in the middle (hurt); lift: both up or down; asym: one raised */
  brow: number; lift: number; asym: number;
  /** eyelids: 1 = as usual, smaller = narrowed, larger = wide */
  lid: number;
  /** mouth: -1 frown to +1 smile; smirk tilts it; open parts the lips */
  curve: number; smirk: number; open: number;
  /** lips gathered into a circle (oh, oo) and drawn out wide (ee): only faces that can shape their lips use these */
  round?: number; wide?: number;
  /** teeth bared (the lips draw off clenched teeth), and extra jaw drop beyond `open`: these faces only */
  bare?: number; gape?: number;
  /** head: pitch + = chin down; yaw = turned aside; roll = tilted. gaze: where the eyes go */
  pitch: number; yaw: number; roll: number; gazeX: number; gazeY: number;
}
export type Emotion = 'neutral' | 'furious' | 'angry' | 'cold' | 'skeptical' | 'smug' | 'hurt' | 'surprised' | 'grudging' | 'softening' | 'warm' | 'amused';
const f = (p: Partial<FaceParams>): FaceParams => ({ brow: 0, lift: 0, asym: 0, lid: 1, curve: 0, smirk: 0, open: 0, round: 0, wide: 0, bare: 0, gape: 0, pitch: 0, yaw: 0, roll: 0, gazeX: 0, gazeY: 0, ...p });
export const FACES: Record<Emotion, FaceParams> = {
  neutral: f({ brow: 0.06, curve: -0.08, lid: 0.95 }),
  furious: f({ brow: 0.55, lift: -0.014, lid: 0.66, curve: -0.95, open: 0.22, bare: 1, pitch: 0.17 }),
  angry: f({ brow: 0.36, lift: -0.006, lid: 0.8, curve: -0.6, pitch: 0.09 }),
  cold: f({ brow: 0.14, lift: -0.004, lid: 0.55, curve: -0.22, yaw: 0.26, pitch: -0.05, gazeX: -0.9 }),
  skeptical: f({ brow: 0.1, asym: 0.022, lid: 0.76, curve: -0.2, smirk: 0.2, roll: 0.11, pitch: 0.03 }),
  smug: f({ brow: 0.08, asym: 0.018, lift: 0.004, lid: 0.66, curve: 0.45, smirk: -0.24, pitch: -0.14, roll: -0.06 }),
  hurt: f({ brow: -0.4, lift: 0.008, lid: 0.72, curve: -0.62, pitch: 0.2, yaw: -0.14, gazeY: -0.9, gazeX: 0.4 }),
  surprised: f({ brow: -0.08, lift: 0.028, lid: 1.32, curve: -0.05, open: 0.8, round: 0.8, pitch: -0.07 }),
  grudging: f({ brow: 0.12, asym: 0.008, lid: 0.82, curve: 0.08, pitch: 0.07, yaw: 0.12, gazeX: -0.45 }),
  softening: f({ brow: -0.16, lift: 0.008, lid: 0.92, curve: 0.28, roll: 0.07 }),
  warm: f({ brow: -0.1, lift: 0.01, lid: 0.8, curve: 0.85, roll: 0.08 }),
  amused: f({ brow: -0.04, lift: 0.018, lid: 0.55, curve: 1, open: 0.45, gape: 0.55, wide: 0.45, pitch: -0.1, roll: -0.08 }),
};
export const blend = (from: FaceParams, to: FaceParams, k: number): FaceParams => Object.fromEntries((Object.keys(from) as (keyof FaceParams)[]).map((key) => [key, (from[key] ?? 0) + ((to[key] ?? 0) - (from[key] ?? 0)) * k])) as unknown as FaceParams;

/** mouth shapes of speech */
export const SHAPES = {
  ah: { open: 0.95, round: 0.1, wide: 0.1 }, ee: { open: 0.32, round: 0, wide: 1 }, oh: { open: 0.85, round: 0.85, wide: 0 },
  oo: { open: 0.42, round: 1, wide: 0 }, mm: { open: 0, round: 0, wide: 0 }, ss: { open: 0.18, round: 0, wide: 0.5 },
} as const;
const SPEECH: (keyof typeof SHAPES)[] = ['mm', 'ah', 'ss', 'oh', 'ee', 'mm', 'ah', 'ee', 'oo', 'ss', 'ah', 'mm', 'oh', 'ss', 'ee', 'ah', 'oo'];
/** the face while talking at time t: the expression, with the lips moving from shape to shape */
export function speak(t: number, face: FaceParams): FaceParams {
  const at = t / 0.14, i = Math.floor(at), u = at - i, k = u * u * (3 - 2 * u), a = SHAPES[SPEECH[i % SPEECH.length]], b = SHAPES[SPEECH[(i + 1) % SPEECH.length]];
  const mix = (x: number, y: number) => x + (y - x) * k;
  return { ...face, gape: 0, bare: (face.bare ?? 0) * 0.5, open: Math.min(1, face.open * 0.25 + mix(a.open, b.open)), round: mix(a.round, b.round), wide: mix(a.wide, b.wide) };
}
