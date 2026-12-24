import { sampleAt, type Track } from './track.ts';

/**
 * A racing line: the smoothest path round the circuit that stays within `width` of the centreline (`short` blends toward the shortest one),
 * as sideways offsets and curvature every few metres. `delta` then bends it in places (hand-off data from a lap-time search, lines.ts).
 * Worked out once per circuit and shape, from the geometry alone, so a new circuit gets a line without any tuning.
 */
export interface Line { off(s: number): number; k(s: number): number }
const cache = new WeakMap<Track, WeakMap<number[], Map<string, Line>>>();
const NONE: number[] = [];
/** The smoothed path before `delta`, which is the slow part: kept per circuit and shape. */
const shapes = new WeakMap<Track, Map<string, Float64Array>>();
export function racingLine(t: Track, width: number, short: number, delta: number[] = NONE): Line {
  let by = cache.get(t); if (!by) cache.set(t, (by = new WeakMap()));
  let mine = by.get(delta); if (!mine) by.set(delta, (mine = new Map()));
  const key = `${width}|${short}`, hit = mine.get(key); if (hit) return hit;
  const n = Math.round(t.length / 4), step = t.length / n, off = new Float64Array(n), cx = new Float64Array(n), cz = new Float64Array(n), nx = new Float64Array(n), nz = new Float64Array(n);
  for (let i = 0; i < n; i++) { const c = sampleAt(t, i * step); cx[i] = c.x; cz[i] = c.z; nx[i] = c.tz; nz[i] = -c.tx; }
  const at = (i: number) => ((i % n) + n) % n, px = (i: number) => cx[at(i)] + nx[at(i)] * off[at(i)], pz = (i: number) => cz[at(i)] + nz[at(i)] * off[at(i)];
  let base = shapes.get(t); if (!base) shapes.set(t, (base = new Map()));
  const smooth = base.get(key);
  if (smooth) off.set(smooth);
  else {
    // coarse to fine: each point moves toward the spot its neighbours say would bend the path least
    for (const gap of [16, 8, 4, 2, 1]) for (let it = 0; it < 400; it++) for (let i = it % 2; i < n; i++) {
      const mx = (4 * (px(i - gap) + px(i + gap)) - (px(i - 2 * gap) + px(i + 2 * gap))) / 6, mz = (4 * (pz(i - gap) + pz(i + gap)) - (pz(i - 2 * gap) + pz(i + 2 * gap))) / 6;
      const sx = (px(i - gap) + px(i + gap)) / 2, sz = (pz(i - gap) + pz(i + gap)) / 2;
      off[i] = Math.max(-width, Math.min(width, (mx * (1 - short) + sx * short - cx[i]) * nx[i] + (mz * (1 - short) + sz * short - cz[i]) * nz[i]));
    }
    base.set(key, off.slice());
  }
  if (delta.length) for (let i = 0; i < n; i++) { const u = (i / n) * delta.length, j = Math.floor(u), f = (1 - Math.cos((u - j) * Math.PI)) / 2; off[i] = Math.max(-(t.core - 0.3), Math.min(t.core - 0.3, off[i] + delta[j % delta.length] * (1 - f) + delta[(j + 1) % delta.length] * f)); }
  const k = new Float64Array(n);
  for (let i = 0; i < n; i++) { const h1 = Math.atan2(px(i) - px(i - 3), pz(i) - pz(i - 3)), h2 = Math.atan2(px(i + 3) - px(i), pz(i + 3) - pz(i)); k[i] = Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)) / (3 * step); }
  const get = (a: Float64Array, s: number) => { const u = (((s % t.length) + t.length) % t.length) / step, i = Math.floor(u), f = u - i; return a[at(i)] * (1 - f) + a[at(i + 1)] * f; };
  const line = { off: (s: number) => get(off, s), k: (s: number) => get(k, s) };
  mine.set(key, line); return line;
}
