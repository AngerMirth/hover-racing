/**
 * Geometry for the skinned body (pure maths, no scene or canvas, so it can be tested).
 *
 * The body is lofted: a stack of rings (superellipses) along the torso, each arm and each leg, with cross-sections read from hand-tuned tables (chest, waist, hips, calf...). Every vertex
 * carries up to four bone weights, so a knee, an elbow or the waist bends smoothly instead of two rigid tubes meeting. The picture rows follow the same rule as the old tubes
 * (wardrobe.ts: torso y up, limb distance down, azimuth 0 = front / outward), so every painted garment still lands where it was designed to.
 *
 * The same ring builder makes the outer layer: a jacket, sleeves, skirt or coat tail is a shell of the same rings pushed outward, with the same bone weights.
 */
export const BONE = { hips: 0, spine: 1, chest: 2, neck: 3, upL: 4, foL: 5, haL: 6, upR: 7, foR: 8, haR: 9, thL: 10, shL: 11, thR: 12, shR: 13 } as const;
export const NBONES = 14;
export interface Frame3 { size: number; shoulders: number; hips: number; waist: number; sex: 'm' | 'f' }
export interface Geo { pos: number[]; nrm: number[]; uv: number[]; idx: number[]; si: number[]; sw: number[] }
export const emptyGeo = (): Geo => ({ pos: [], nrm: [], uv: [], idx: [], si: [], sw: [] });

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** cubic Hermite through table rows [t, c1, c2, ...] (tangents from the neighbours), so profiles are smooth without kinks */
export function profile(tab: number[][], t: number): number[] {
  const n = tab.length; if (t <= tab[0][0]) return tab[0].slice(1); if (t >= tab[n - 1][0]) return tab[n - 1].slice(1);
  let i = 0; while (t > tab[i + 1][0]) i++;
  const a = tab[i], b = tab[i + 1], p = tab[Math.max(0, i - 1)], q = tab[Math.min(n - 1, i + 2)], h = b[0] - a[0], u = (t - a[0]) / h, u2 = u * u, u3 = u2 * u;
  const out: number[] = [];
  for (let c = 1; c < a.length; c++) {
    const m0 = (b[c] - p[c]) / ((b[0] - p[0]) || 1) * h, m1 = (q[c] - a[c]) / ((q[0] - a[0]) || 1) * h;
    out.push((2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[c] + (u3 - u2) * m1);
  }
  return out;
}

// ---- cross-section tables: [t, half-width (x), half-depth (z), centre z]
/** torso, t = y up from the torso origin (crotch -0.14, waist 0.075, shoulders 0.44, neck 0.5..0.585) */
export const TORSO: number[][] = [
  [-0.165, 0.004, 0.004, 0], [-0.155, 0.07, 0.06, 0], [-0.14, 0.118, 0.094, -0.006], [-0.10, 0.158, 0.118, -0.012], [-0.05, 0.17, 0.127, -0.014], [0.0, 0.162, 0.12, -0.008], [0.075, 0.15, 0.108, -0.002],
  [0.18, 0.154, 0.108, 0.004], [0.30, 0.17, 0.118, 0.010], [0.38, 0.178, 0.112, 0.002], [0.44, 0.172, 0.095, -0.006], [0.475, 0.125, 0.075, -0.008], [0.50, 0.066, 0.058, -0.004], [0.52, 0.054, 0.052, 0.002], [0.585, 0.05, 0.05, 0.004], [0.60, 0.004, 0.004, 0.004],
];
/** arm, t = distance down from the shoulder joint; ends in a mitten hand centred on the wrist target (0.575) */
export const ARM: number[][] = [
  [-0.05, 0.004, 0.004, 0], [-0.035, 0.04, 0.04, 0], [-0.015, 0.058, 0.058, 0], [0.01, 0.064, 0.062, 0], [0.07, 0.058, 0.058, 0.002], [0.16, 0.05, 0.053, 0.004], [0.25, 0.043, 0.045, 0.002], [0.29, 0.04, 0.042, 0],
  [0.36, 0.046, 0.046, 0.002], [0.44, 0.041, 0.041, 0.002], [0.50, 0.032, 0.032, 0], [0.525, 0.029, 0.029, 0], [0.54, 0.027, 0.038, 0.003], [0.575, 0.026, 0.044, 0.006], [0.61, 0.022, 0.04, 0.01], [0.635, 0.014, 0.026, 0.012], [0.645, 0.004, 0.004, 0.012],
];
/** leg, t = distance down from the hip joint (knee 0.44, ankle 0.87) */
export const LEG: number[][] = [
  [0.0, 0.08, 0.085, 0], [0.10, 0.083, 0.088, 0.002], [0.22, 0.076, 0.08, 0.004], [0.34, 0.063, 0.066, 0.003], [0.42, 0.055, 0.059, 0.003], [0.44, 0.054, 0.059, 0.004], [0.50, 0.06, 0.064, -0.004],
  [0.58, 0.06, 0.066, -0.01], [0.68, 0.05, 0.054, -0.006], [0.78, 0.04, 0.042, -0.002], [0.85, 0.034, 0.036, 0], [0.875, 0.034, 0.036, 0], [0.885, 0.004, 0.004, 0],
];
export const SPEC_Y = { torso: [-0.165, 0.6] as [number, number], arm: [0, 0.645] as [number, number], leg: [0, 0.885] as [number, number] };

// ---- bone weights
type W = [number, number][];
/** hips / spine / chest / neck blend up the torso: the waist bends between the hips and the spine */
export function torsoW(y: number): W {
  const h = 1 - ss(-0.03, 0.1, y), r = 1 - h, c = ss(0.14, 0.3, y), n = ss(0.44, 0.54, y);
  return [[BONE.hips, h], [BONE.spine, r * (1 - c)], [BONE.chest, r * c * (1 - n)], [BONE.neck, r * c * n]];
}
export function armW(d: number, left: boolean): W {
  const [up, fo, ha] = left ? [BONE.upL, BONE.foL, BONE.haL] : [BONE.upR, BONE.foR, BONE.haR];
  const top = 0.4 * (1 - ss(0, 0.07, d)), b1 = ss(0.24, 0.34, d), b2 = ss(0.5, 0.6, d), k = 1 - top;
  return [[BONE.chest, top], [up, k * (1 - b1)], [fo, k * b1 * (1 - b2)], [ha, k * b2]];
}
export function legW(d: number, left: boolean): W {
  const [th, sh] = left ? [BONE.thL, BONE.shL] : [BONE.thR, BONE.shR];
  const h = 0.6 * (1 - ss(0, 0.08, d)), b = ss(0.39, 0.49, d), k = 1 - h;
  return [[BONE.hips, h], [th, k * (1 - b)], [sh, k * b]];
}
/** a skirt or coat tail: follows the hips and spine at the waist, and the thighs (then shins, for a long one) more and more the further down it hangs, the side of each leg most */
export function skirtW(y: number, x: number): W {
  const dd = -0.02 - y, wT = 0.9 * ss(0.02, 0.3, dd), kS = ss(0.44, 0.56, dd), kL = ss(-0.1, 0.1, x), base = torsoW(y).filter(([b]) => b === BONE.hips || b === BONE.spine);
  return [...base.map(([b, w]) => [b, w * (1 - wT)] as [number, number]), [BONE.thL, wT * kL * (1 - kS)], [BONE.thR, wT * (1 - kL) * (1 - kS)], [BONE.shL, wT * kL * kS], [BONE.shR, wT * (1 - kL) * kS]];
}
/** keep the four heaviest influences and make them sum to 1 */
function pack(w: W): [number[], number[]] {
  const s = w.filter(([, v]) => v > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4); const tot = s.reduce((a, [, v]) => a + v, 0) || 1;
  while (s.length < 4) s.push([0, 0]);
  return [s.map(([b]) => b), s.map(([, v]) => v / tot)];
}

// ---- the loft
export interface Ring { t: number; rx: number; rz: number; cx: number; cz: number; y: number }
export interface LoftSpec {
  rings: Ring[]; seg: number; /** 'torso': azimuth 0 = front, +90 = left. 'limb': 0 = outward (away from the body), +90 = forward */ mode: 'torso' | 'limb'; side: number;
  /** superellipse exponent (2 = ellipse) */ n?: number;
  weights: (t: number, x: number, y: number) => W; uv: (u: number, t: number) => [number, number]; post?: (p: [number, number, number], t: number, az: number) => void;
}
const sp = (v: number, n: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n);
/** build one loft into `g` (appending); returns the index range */
export function loft(g: Geo, s: LoftSpec): [number, number] {
  const R = s.rings.length, C = s.seg + 1, base = g.pos.length / 3, first = g.idx.length, n = s.n ?? 2, local: number[][] = [];
  for (let i = 0; i < R; i++) {
    const r = s.rings[i];
    for (let j = 0; j < C; j++) {
      const az = -180 + (360 * j) / s.seg, a = (az * Math.PI) / 180, sn = Math.sin(a), cs = Math.cos(a);
      const p: [number, number, number] = s.mode === 'torso' ? [r.cx + r.rx * sp(sn, n), r.y, r.cz + r.rz * sp(cs, n)] : [r.cx + s.side * r.rx * sp(cs, n), r.y, r.cz + r.rz * sp(sn, n)];
      if (s.post) s.post(p, r.t, az);
      const [si, sw] = pack(s.weights(r.t, p[0], p[1])), [u, v] = s.uv(j / s.seg, r.t);
      g.pos.push(p[0], p[1], p[2]); g.nrm.push(0, 0, 0); g.uv.push(u, v); g.si.push(...si); g.sw.push(...sw); local.push(p);
    }
  }
  const tri: number[] = [];
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < s.seg; j++) { const a = base + i * C + j, b = a + 1, c = a + C, d = c + 1; tri.push(a, b, c, b, d, c); }
  // outward winding: test one ring in the middle, flip if the face normal points inward
  { const mi = Math.floor(R / 2), j = Math.floor(s.seg / 4), a = base + mi * C + j, b = a + 1, c = a + C, P = (k: number) => [g.pos[k * 3], g.pos[k * 3 + 1], g.pos[k * 3 + 2]], pa = P(a), pb = P(b), pc = P(c);
    const e1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], e2 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]], nx = e1[1] * e2[2] - e1[2] * e2[1], nz = e1[0] * e2[1] - e1[1] * e2[0], ny = e1[2] * e2[0] - e1[0] * e2[2], r = s.rings[mi];
    const out = (pa[0] - r.cx) * nx + (pa[2] - r.cz) * nz + 0 * ny; if (out < 0) for (let k = 0; k < tri.length; k += 3) { const t = tri[k + 1]; tri[k + 1] = tri[k + 2]; tri[k + 2] = t; } }
  for (const t of tri) g.idx.push(t);
  // smooth normals from the faces, with the seam column (back) averaged
  const nrm = new Array(R * C * 3).fill(0);
  for (let k = 0; k < tri.length; k += 3) {
    const a = tri[k] - base, b = tri[k + 1] - base, c = tri[k + 2] - base, pa = local[a], pb = local[b], pc = local[c];
    const e1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], e2 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]], x = e1[1] * e2[2] - e1[2] * e2[1], y = e1[2] * e2[0] - e1[0] * e2[2], z = e1[0] * e2[1] - e1[1] * e2[0];
    for (const q of [a, b, c]) { nrm[q * 3] += x; nrm[q * 3 + 1] += y; nrm[q * 3 + 2] += z; }
  }
  for (let i = 0; i < R; i++) { const a = i * C, b = i * C + C - 1; for (let k = 0; k < 3; k++) { const v = nrm[a * 3 + k] + nrm[b * 3 + k]; nrm[a * 3 + k] = nrm[b * 3 + k] = v; } }
  for (let q = 0; q < R * C; q++) { const l = Math.hypot(nrm[q * 3], nrm[q * 3 + 1], nrm[q * 3 + 2]) || 1; for (let k = 0; k < 3; k++) g.nrm[(base + q) * 3 + k] = nrm[q * 3 + k] / l; }
  return [first, g.idx.length - first];
}

// ---- body parts as ring stacks
export interface Fit { chest: number; arm: number; leg: number; hips: number }
const steps = (a: number, b: number, k: number) => { const r: number[] = []; const n = Math.max(2, Math.round((b - a) / k)); for (let i = 0; i <= n; i++) r.push(a + ((b - a) * i) / n); return r; };
/** the width and depth multipliers the frame asks for at torso height y: shoulders above the chest, hips below the waist, the waist in between */
export function torsoScale(b: Frame3, fit: Fit, y: number): [number, number] {
  const up = ss(0.1, 0.36, y), lo = 1 - ss(-0.02, 0.14, y), wa = Math.exp(-(((y - 0.075) / 0.07) ** 2)), loose = (f: number) => 1 + (f - 1) * 0.5;
  const nk = 1 + (b.sex === 'f' ? -0.16 : 0.16) * ss(0.45, 0.52, y); // a thick masculine neck and a slender feminine one
  const kx = nk * (1 + (b.shoulders - 1) * up) * (1 + (b.hips - 1) * lo) * (1 + (b.waist - 1) * wa) * (1 + (loose(fit.chest) - 1) * ss(0.0, 0.12, y)) * (1 + (loose(fit.hips) - 1) * lo * 0.6);
  const kz = nk * (1 + (b.hips - 1) * 0.5 * lo) * (1 + (b.waist - 1) * 0.6 * wa) * (1 + (loose(fit.chest) - 1) * ss(0.0, 0.12, y));
  return [kx, kz];
}
export const torsoAt = (b: Frame3, fit: Fit, y: number) => { const [rx, rz, cz] = profile(TORSO, y), [kx, kz] = torsoScale(b, fit, y); return { rx: rx * kx, rz: rz * kz, cz }; };
const BUST = { x: 0.075, y: 0.305, r: 0.072, out: 0.05 };
/** the torso loft, from the crotch to the top of the neck, with a bust on a female frame. `y0..y1` clips it (shells use a part); `off` pushes it outward (a shell) */
export function torsoRings(b: Frame3, fit: Fit, rowStep: number, ty: number, y0 = TORSO[0][0], y1 = TORSO[TORSO.length - 1][0], off = 0): Ring[] {
  return steps(y0, y1, rowStep).map((y) => { const a = torsoAt(b, fit, y); return { t: y, y: ty + y, cx: 0, rx: a.rx + off, rz: a.rz + off, cz: a.cz }; });
}
export function bustPost(female: boolean, ty: number, off = 0) { return (p: [number, number, number], _t: number, _az: number) => { if (!female || p[2] <= 0) return; for (const s of [-1, 1]) { const d = Math.hypot((p[0] - s * BUST.x) / BUST.r, (p[1] - ty - BUST.y) / BUST.r); if (d < 1) { const k = Math.cos((d * Math.PI) / 2); p[2] += (BUST.out + off * 0.5) * k * k; } } }; }
/** an arm from the shoulder joint down; `s` +1 left (x > 0). `d0..d1` clips it; `off` pushes it outward */
export function armRings(b: Frame3, fit: Fit, s: number, rowStep: number, ty: number, d0 = ARM[0][0], d1 = ARM[ARM.length - 1][0], off = 0): Ring[] {
  const k = 1 + (fit.arm - 1) * 0.5, sx = s * 0.2 * b.shoulders;
  return steps(d0, d1, rowStep).map((d) => { const [rx, rz, cz] = profile(ARM, d); return { t: d, y: ty - d, cx: sx, rx: rx * k + off, rz: rz * k + off, cz }; });
}
export function legRings(b: Frame3, fit: Fit, s: number, rowStep: number, hy: number, d0 = 0, d1 = LEG[LEG.length - 1][0]): Ring[] {
  const k = fit.leg, sx = s * 0.095 * b.hips;
  return steps(d0, d1, rowStep).map((d) => { const [rx, rz, cz] = profile(LEG, d); return { t: d, y: hy - d, cx: sx, rx: rx * k, rz: rz * k, cz: cz + 0.01 }; });
}
