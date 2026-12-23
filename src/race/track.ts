export interface Sample { x: number; z: number; tx: number; tz: number; s: number; k: number }
export interface Jump { s: number; length: number; height: number; latMin: number; latMax: number }
/** Broken surface: a run of low humps that works the cushion. lat range gives a choice of line. */
export interface Rough { s: number; length: number; height: number; wavelength: number; latMin: number; latMax: number }
/** `half` is the narrowest half-width (m); the real width varies along the lap, see `halfAt`. */
export interface Track { id: string; name: string; samples: Sample[]; length: number; step: number; half: number; widths: number[]; jumps: Jump[]; rough: Rough[]; /** a road with no pit lane */ noPit?: boolean; /** road height above the flat datum at each sample (m): crests, dips, hills */ elev: number[]; /** half-width of the racing surface proper; the rest out to `halfAt` is runoff */ core: number }
/** Height of the road itself at distance `s` (smooth: crests and dips, not surface features). */
export function elevAt(t: Track, s: number) {
  const n = t.elev.length, f = (((s / t.step) % n) + n) % n, i = Math.floor(f), u = f - i;
  return t.elev[i] * (1 - u) + t.elev[(i + 1) % n] * u;
}
/** Smooth periodic height profile through (distance, height) keys: Hermite segments with finite-difference slopes, so a key between a lower and a higher neighbour is a slope and one above both is a crest. */
function elevationProfile(keys: [number, number][], length: number, count: number, step: number): number[] {
  if (!keys.length) return new Array(count).fill(0);
  const k = keys.map(([s, y]) => [((s % length) + length) % length, y] as [number, number]).sort((a, b) => a[0] - b[0]), m = k.length;
  const at = (i: number): [number, number] => { const w = Math.floor(i / m), q = k[((i % m) + m) % m]; return [q[0] + w * length, q[1]]; };
  const slope = (i: number) => { const a = at(i - 1), b = at(i + 1); return (b[1] - a[1]) / (b[0] - a[0]); };
  const out: number[] = [];
  for (let j = 0; j < count; j++) {
    const s = j * step; let i = 0; while (i < m && k[i][0] <= s) i++; i--; // segment i..i+1 (i may be -1: wraps from the last key)
    const a = at(i), b = at(i + 1), h = b[0] - a[0], u = ((s < a[0] ? s + length : s) - a[0]) / h, u2 = u * u, u3 = u2 * u;
    out.push((2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * slope(i) + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * h * slope(i + 1));
  }
  return out;
}
/** Half-width of the track (m) at distance `s`: straights are very wide for fighting and overtaking, corners open out for overshoot and recovery. */
export function halfAt(t: Track, s: number) {
  const n = t.widths.length, f = (((s / t.step) % n) + n) % n, i = Math.floor(f), u = f - i;
  return t.widths[i] * (1 - u) + t.widths[(i + 1) % n] * u;
}
/** Purpose-built width profile from the line's curvature: wide on straights, opening up into and out of corners, never abrupt. */
function widthProfile(samples: Sample[], step: number, base: number, widen = { straight: 8, tight: 4 }): number[] {
  const n = samples.length, reach = Math.round(70 / step), raw: number[] = [];
  for (let i = 0; i < n; i++) {
    let kk = 0; for (let d = -reach; d <= reach; d++) kk = Math.max(kk, Math.abs(samples[(i + d + n) % n].k));
    const straight = Math.max(0, Math.min(1, 1 - kk / 0.008)), tight = Math.max(0, Math.min(1, kk / 0.02));
    raw.push(base + widen.straight * straight + widen.tight * tight);
  }
  const w = Math.round(45 / step); // smooth over about 90 m so the width eases in and out
  return raw.map((_, i) => { let a = 0; for (let d = -w; d <= w; d++) a += raw[(i + d + n) % n]; return a / (2 * w + 1); });
}

/** A circuit is a closed spline through control points plus its surface features. Everything else (width, barriers, AI lines) derives from it. */
export interface Layout {
  id: string; name: string; points: [number, number][]; scale: number;
  /** distance along the spline (before the start offset) at which the start line sits */
  start: number; baseHalf: number;
  /** extra half-width on straights and in tight corners (m), see `widthProfile`; default 8 and 4 */
  widen?: { straight: number; tight: number };
  /** paved runoff added beyond the racing surface everywhere (m): the width profile then adds more on straights and in tight corners */
  runoff?: number;
  /** suggested sprint length */
  laps?: number;
  /** a road with no pit lane (a country road) */
  noPit?: boolean;
  /** (distance from the first control point, height in metres) keys for crests, dips and hills; features use the same distances */
  elevation?: [number, number][];
  features?: (t: Track, W: (s: number) => number, near: (x: number, z: number) => number) => void;
}
function spline(p: [number, number][], i: number, t: number): [number, number] {
  const n = p.length, q = [-1, 0, 1, 2].map((d) => p[(i + d + n) % n]);
  return [0, 1].map((a) => 0.5 * (2 * q[1][a] + (q[2][a] - q[0][a]) * t + (2 * q[0][a] - 5 * q[1][a] + 4 * q[2][a] - q[3][a]) * t * t + (3 * q[1][a] - q[0][a] - 3 * q[2][a] + q[3][a]) * t * t * t)) as [number, number];
}

export const PROVING: Layout = {
  id: 'proving', name: 'Proving Loop', scale: 1.2, start: 100, baseHalf: 13,
  points: [[0, -40], [0, 90], [0, 220], [35, 290], [130, 330], [250, 305], [300, 230], [255, 150], [265, 65], [340, 25], [420, -40], [405, -150], [320, -210], [190, -215], [75, -218], [15, -150]],
  features(track, W, near) {
    track.jumps = [
      { s: near(0, 105), length: 22, height: 1.6, latMin: -W(near(0, 105)), latMax: W(near(0, 105)) },
      { s: near(262, -212), length: 22, height: 1.5, latMin: -W(near(262, -212)), latMax: 0 }, // half width: a choice of line
    ];
    track.rough = [
      { s: 300, length: 120, height: 0.17, wavelength: 9, latMin: -W(360), latMax: W(360) }, // fast sweeper
      { s: 775, length: 110, height: 0.17, wavelength: 8, latMin: -1, latMax: W(830) }, // left half of the tight section
      { s: 1210, length: 115, height: 0.16, wavelength: 10, latMin: -W(1270), latMax: W(1270) },
      { s: 1790, length: 90, height: 0.15, wavelength: 8, latMin: -W(1835), latMax: W(1835) }, // before the grid (the grid and start line stay on clean surface)
    ];
  },
};

export function createTrack(layout: Layout = PROVING): Track {
  const fine: [number, number][] = [], SCALE = layout.scale;
  const p = layout.points.map(([x, z]) => [x * SCALE, z * SCALE] as [number, number]);
  for (let i = 0; i < p.length; i++) for (let k = 0; k < 80; k++) fine.push(spline(p, i, k / 80));
  const dist = [0];
  for (let i = 1; i <= fine.length; i++) { const a = fine[i - 1], b = fine[i % fine.length]; dist.push(dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const length = dist[fine.length], count = Math.round(length / 2), step = length / count;
  // s = 0 is the start line, 60 m into the main straight
  const offset = layout.start, at = (s: number) => { s = (((s + offset) % length) + length) % length; let lo = 0, hi = fine.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (dist[m] <= s) lo = m; else hi = m; } const t = (s - dist[lo]) / (dist[lo + 1] - dist[lo]), a = fine[lo], b = fine[(lo + 1) % fine.length]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  const samples: Sample[] = [];
  for (let i = 0; i < count; i++) { const s = i * step, a = at(s - 1), b = at(s + 1), c = at(s), len = Math.hypot(b[0] - a[0], b[1] - a[1]); samples.push({ x: c[0], z: c[1], s, tx: (b[0] - a[0]) / len, tz: (b[1] - a[1]) / len, k: 0 }); }
  for (let i = 0; i < count; i++) { const a = samples[(i - 3 + count) % count], b = samples[(i + 3) % count]; samples[i].k = Math.atan2(a.tz * b.tx - a.tx * b.tz, a.tx * b.tx + a.tz * b.tz) / (6 * step); } // + = left
  const widths = widthProfile(samples, step, layout.baseHalf + (layout.runoff ?? 0), layout.widen), track: Track = { id: layout.id, name: layout.name, samples, length, step, half: Math.min(...widths), widths, jumps: [], rough: [], elev: elevationProfile((layout.elevation ?? []).map(([d, y]) => [d - offset, y] as [number, number]), length, count, step), core: layout.baseHalf, noPit: layout.noPit };
  const W = (s: number) => Math.ceil(halfAt(track, s)) + 1; // surface features span the whole width wherever they sit
  const near = (x: number, z: number) => project(track, x * SCALE, z * SCALE).s;
  layout.features?.(track, W, near);
  return track;
}

/** Position relative to the track. Pass the last index as a hint; -1 searches the whole lap. lat + = left. */
export function project(t: Track, x: number, z: number, hint = -1) {
  const n = t.samples.length;
  let best = 0, bd = Infinity;
  const from = hint < 0 ? 0 : hint - 12, to = hint < 0 ? n - 1 : hint + 12;
  for (let j = from; j <= to; j++) { const i = (j + n) % n, p = t.samples[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = i; } }
  const p = t.samples[best], dx = x - p.x, dz = z - p.z;
  const s = p.s + Math.max(-t.step, Math.min(t.step, dx * p.tx + dz * p.tz));
  return { index: best, s: (s + t.length) % t.length, lat: dx * p.tz - dz * p.tx, sample: p };
}

const along = (t: Track, from: number, s: number) => (((s - from) % t.length) + t.length) % t.length;
const sideFade = (z: { latMin: number; latMax: number }, lat: number) => Math.max(0, 1 - Math.max(0, z.latMin - lat, lat - z.latMax) / 1.6);

/** 0 on smooth road, up to 1 in the middle of a broken section. */
export function roughness(t: Track, s: number, lat: number) {
  for (const z of t.rough) {
    const d = along(t, z.s, s);
    if (d <= z.length) return Math.min(1, d / 8, (z.length - d) / 8) * sideFade(z, lat);
  }
  return 0;
}
/** Height of the road plus whatever is on it. */
export function groundHeight(t: Track, s: number, lat: number) { return elevAt(t, s) + surfaceHeight(t, s, lat); }
/** Ramps and broken ground alone, measured from the road. */
export function surfaceHeight(t: Track, s: number, lat: number) {
  for (const j of t.jumps) {
    const u = along(t, j.s, s) / j.length;
    if (u > 1) continue;
    return j.height * u ** 1.5 * sideFade(j, lat);
  }
  for (const z of t.rough) {
    const d = along(t, z.s, s);
    if (d > z.length) continue;
    // uneven humps: a second, longer wave keeps them from feeling like a washboard
    const wave = 0.5 - 0.5 * Math.cos((d / z.wavelength) * Math.PI * 2), vary = 0.72 + 0.28 * Math.sin(d * 0.23 + lat * 0.5);
    return z.height * wave * vary * Math.min(1, d / 8, (z.length - d) / 8) * sideFade(z, lat);
  }
  return 0;
}
export const sampleAt = (t: Track, s: number) => t.samples[((Math.round(s / t.step) % t.samples.length) + t.samples.length) % t.samples.length];
