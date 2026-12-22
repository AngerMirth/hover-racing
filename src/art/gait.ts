import { ANKLE_Y, ANKLE_Z, HIP_Z, STAND_HIP } from './pose.ts';

/**
 * The walk cycle, as pure functions (tested in test/gait.test.ts).
 *
 * Reference points (clinical gait analysis and the animator's four-pose walk: contact, down, passing, up):
 *  - a cycle is two steps; each foot is on the ground ~60% of it and swings ~40% (so both feet are down ~10% twice per cycle);
 *  - the foot lands heel first (toes up), rolls flat, then the heel lifts and the toes push off (a heel-to-toe roll, not a flat slide);
 *  - the pelvis rises and falls twice per cycle (~5 cm), lowest when both feet are down, highest at mid-stance; it also sways ~2 cm toward the standing leg once per cycle;
 *  - the pelvis turns ~4 degrees (the hip of the leading leg forward) and the shoulders turn the other way, so each arm swings with the opposite leg;
 *  - the hip on the swinging side drops a few degrees; the head stays level (it counter-rotates) while the body moves under it;
 *  - the arm swings ~15-20 degrees and the elbow bends more as the hand goes forward; the knee bends a little at landing and a lot (~60) in the swing.
 * The stance foot is planted in the world: in the body's frame it slides back at exactly the walking speed, so feet never skate. The step length follows the speed, and is
 * limited to what the leg can reach (the pelvis dips as the stride grows, as a real walker's does).
 */
export const TAU = Math.PI * 2; const D = Math.PI / 180, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const ss = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** a cubic Hermite from (0,p0) to (1,p1) with slopes m0, m1 (per unit t) */
const herm = (p0: number, p1: number, m0: number, m1: number, t: number) => { const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * p1 + (t3 - t2) * m1; };
/** smooth interpolation through [u, value] keys (Catmull-Rom): the speed never drops to zero at a key, so the foot flows instead of stepping */
const key = (k: [number, number][], u: number) => {
  if (u <= k[0][0]) return k[0][1]; if (u >= k[k.length - 1][0]) return k[k.length - 1][1];
  let i = 1; while (u > k[i][0]) i++;
  const [u0, v0] = k[i - 1], [u1, v1] = k[i], h = u1 - u0, slope = (j: number) => (j <= 0 ? (k[1][1] - k[0][1]) / (k[1][0] - k[0][0]) : j >= k.length - 1 ? (k[j][1] - k[j - 1][1]) / (k[j][0] - k[j - 1][0]) : (k[j + 1][1] - k[j - 1][1]) / (k[j + 1][0] - k[j - 1][0]));
  return herm(v0, v1, slope(i - 1) * h, slope(i) * h, (u - u0) / h);
};

export const LEG_REACH = 0.87, STANCE = 0.6, STEP_MAX = 0.53;
export interface Foot { x: number; y: number; z: number; /** toe-up positive, radians */ pitch: number; /** toe-out positive, radians */ yaw: number }
export interface ArmSwing { flex: number; elbow: number }
export interface Pelvis { x: number; y: number; yaw: number; roll: number }
export interface WalkPose { feet: [Foot, Foot]; pelvis: Pelvis; spineYaw: number; spineRoll: number; head: { yaw: number; roll: number; pitch: number }; arms: [ArmSwing, ArmSwing]; lean: number; step: number }

// stance: where along the sole the body weight is (zc, from the ankle) and the foot's pitch, by fraction of the cycle since the heel landed
const PHI: [number, number][] = [[0, 12 * D], [0.08, 0], [0.4, 0], [0.5, -20 * D], [STANCE, -40 * D]];
const ZC: [number, number][] = [[0, -0.065], [0.08, -0.02], [0.4, 0], [0.5, 0.09], [STANCE, 0.15]];
/** the body-frame ankle of one foot, `u` = fraction of the cycle since its heel landed, `l` = step length */
export function ankle(u: number, l: number): { z: number; y: number; pitch: number } {
  u = ((u % 1) + 1) % 1; const S = 2 * l, c0 = -0.03, xc0 = 0.25 * S + c0, h = ANKLE_Y;
  const at = (uu: number) => { const phi = key(PHI, uu), zc = key(ZC, uu), xc = xc0 - S * uu; return { z: xc - (zc * Math.cos(phi) + h * Math.sin(phi)), y: h * Math.cos(phi) - zc * Math.sin(phi), pitch: phi }; };
  if (u <= STANCE) return at(u);
  const a = at(STANCE), b = at(0), w = (u - STANCE) / (1 - STANCE), sw = 1 - STANCE, e = 0.002;
  type Q = { z: number; y: number; pitch: number };
  const d0 = (f: (x: Q) => number) => ((f(at(STANCE)) - f(at(STANCE - e))) / e) * sw, d1 = (f: (x: Q) => number) => ((f(at(e)) - f(at(0))) / e) * sw; // the stance curve's slopes at both ends of the swing, so the foot never changes speed or direction abruptly
  const z0 = d0((q) => q.z), z1 = d1((q) => q.z), y0 = d0((q) => q.y), y1 = d1((q) => q.y), p0 = d0((q) => q.pitch), p1 = d1((q) => q.pitch);
  return { z: herm(a.z, b.z, z0, z1, w), y: herm(a.y, b.y, y0, y1, w) + 0.015 * Math.pow(Math.sin(Math.PI * w), 1.5), pitch: herm(a.pitch, b.pitch, p0, p1, w) };
}
/** the point of the sole on the ground in the body frame while the foot is planted (constant in the world = it moves back at S per cycle) */
export function contactZ(u: number, l: number): number { const a = ankle(u, l), phi = key(PHI, u), zc = key(ZC, u); return a.z + (zc * Math.cos(phi) + ANKLE_Y * Math.sin(phi)); }

// ---- the pelvis
/** how big the walking motion is: 0 standing, 1 a normal walk */
export const amp = (v: number) => clamp(v / 1.2, 0, 1);
/** how much of the walk replaces the standing pose (so starting and stopping blend, with no snap) */
export const blend = (v: number) => ss((v - 0.04) / 0.3);
export const hipHeight = (u: number, v: number) => { const k = amp(v); return STAND_HIP - 0.008 * k - 0.032 * k * (0.5 + 0.5 * Math.cos(2 * TAU * u)); };
/** the pelvis at cycle fraction u: it rises and falls twice per cycle, sways over the standing leg, turns with the forward leg and drops on the swinging side */
export function pelvisAt(u: number, v: number): Pelvis { const k = amp(v), ph = TAU * u; return { x: 0.018 * k * Math.sin(ph), y: hipHeight(u, v), yaw: -0.06 * k * Math.cos(ph), roll: 0.05 * k * Math.sin(ph) }; }
/** the hip joint of one side (s = +1 left, -1 right) given the pelvis, in the body frame */
export function hipJoint(p: Pelvis, s: number, half: number): { x: number; y: number; z: number } {
  const x = s * half, cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), cr = Math.cos(p.roll), sr = Math.sin(p.roll);
  const x1 = x * cr, y1 = x * sr; // roll about z
  return { x: p.x + x1 * cy + HIP_Z * sy, y: p.y + y1, z: -x1 * sy + HIP_Z * cy };
}
const feetWidth = (k: number) => 0.105 - 0.03 * k;
/** the leg may be a hair longer than standing (which is itself almost straight) but never past its reach */
const REACH_OK = Math.max(LEG_REACH - 0.0012, Math.hypot(HIP_Z - ANKLE_Z, STAND_HIP - ANKLE_Y) + 0.0004);
const limit = new Map<number, number>();
const stepAt = (kq: number): number => {
  const hit = limit.get(kq); if (hit !== undefined) return hit;
  let l = clamp(0.12 + 0.34 * kq, 0.08, STEP_MAX);
  const ok = (l: number) => { for (let i = 0; i < 80; i++) { const u = i / 80, p = pelvisAt(u, kq); for (const [uu, s] of [[u, 1], [u + 0.5, -1]]) { const a = ankle(uu, l), h = hipJoint(p, s, 0.095); if (Math.hypot(h.x - s * feetWidth(amp(kq)), h.y - a.y, h.z - (a.z + HIP_Z)) > REACH_OK) return false; } } return true; };
  if (!ok(l)) { let lo = 0.08, hi = l; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } l = lo; }
  limit.set(kq, l); return l;
};
/** the step length (m) for a walking speed: grows with speed, then shrunk until every foot position is within the leg's reach (with the pelvis turn and tilt counted); blended between solved speeds so it never jumps */
export function stepLength(v: number): number {
  const x = clamp(v, 0, 3) * 40, i = Math.floor(x), f = x - i; return lerp(stepAt(i / 40), stepAt((i + 1) / 40), f);
}
/** the full stride (two steps) in metres: what the room advances the phase by */
export const stride = (v: number) => 2 * stepLength(Math.max(v, 0.2));
/** advance the stride phase (radians) by `dist` metres walked at speed `v`: the feet then plant exactly where the ground is */
export const advancePhase = (phase: number, dist: number, v: number) => phase + TAU * dist / stride(v);

/** the pose of the whole walk at cycle fraction `u` (0 = left heel lands), speed `v` m/s */
export function walkPose(u: number, v: number, seed = 0): WalkPose {
  u = ((u % 1) + 1) % 1; const k = amp(v), l = stepLength(Math.max(v, 0.2)), ph = TAU * u, W = 1 - 0.3 * k;
  const left = ankle(u, l), right = ankle(u + 0.5, l);
  const toeOut = 0.1 * (1 - 0.5 * k), width = feetWidth(k);
  const foot = (a: { z: number; y: number; pitch: number }, s: number): Foot => ({ x: s * width, y: a.y, z: a.z + HIP_Z, pitch: a.pitch, yaw: s * toeOut });
  const pelvis = pelvisAt(u, v), roll = pelvis.roll;
  const spineYaw = 0.06 * k * Math.cos(ph), spineRoll = -0.5 * roll;
  const arm = (uu: number): ArmSwing => { const f = -0.28 * k * Math.cos(TAU * uu); return { flex: f, elbow: k * (0.2 + 0.35 * Math.max(0, f / 0.28)) }; };
  void seed; void W;
  return {
    feet: [foot(right, -1), foot(left, 1)], pelvis, spineYaw, spineRoll,
    head: { yaw: -spineYaw * 0.8, roll: -(roll + spineRoll) * 0.7, pitch: 0.018 * k * Math.cos(2 * ph + 0.7) }, arms: [arm(u + 0.5), arm(u)], lean: 0.035 * k, step: l,
  };
}
/** standing: the weight drifts slowly from foot to foot, the hips rock a little */
export function idlePose(t: number, seed = 0): { pelvis: Pelvis; spineRoll: number; spineYaw: number } {
  const a = Math.sin(t * 0.42 + seed), b = Math.sin(t * 0.27 + seed * 2.1);
  return { pelvis: { x: 0.007 * a, y: STAND_HIP - 0.003 * (1 - Math.abs(a)), yaw: 0.012 * b, roll: 0.014 * a }, spineRoll: -0.009 * a, spineYaw: -0.01 * b };
}
