/** Small deterministic helpers for the world: the same seed and keys always give the same numbers. */
export function hash(...parts: (string | number)[]): number {
  let h = 2166136261 >>> 0;
  for (const p of parts) { const s = `${p}|`; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } }
  return h >>> 0;
}
export function rng(...parts: (string | number)[]): () => number {
  let a = hash(...parts) || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle<T>(items: readonly T[], r: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
