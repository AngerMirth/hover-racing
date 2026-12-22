import { ANKLE_Y, HIP_Z, STAND_HIP } from './pose.ts';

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
/** piecewise smooth interpolation through [u, value] keys */
const key = (k: [number, number][], u: number) => { if (u <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (u <= k[i][0]) return lerp(k[i - 1][1], k[i][1], ss((u - k[i - 1][0]) / (k[i][0] - k[i - 1][0]))); return k[k.length - 1][1]; };

export const LEG_REACH = 0.87, STANCE = 0.62, WALK_TOP = 1.4;
export interface Foot { x: number; y: number; z: number; /** toe-up positive, radians */ pitch: number; /** toe-out positive, radians */ yaw: number }
export interface ArmSwing { flex: number; elbow: number }
export interface Pelvis { x: number; y: number; yaw: number; roll: number }
export interface WalkPose { feet: [Foot, Foot]; pelvis: Pelvis; spineYaw: number; spineRoll: number; head: { yaw: number; roll: number; pitch: number }; arms: [ArmSwing, ArmSwing]; lean: number; step: number }

// stance: where along the sole the body weight is (zc, from the ankle) and the foot's pitch, by fraction of the cycle since the heel landed
const PHI: [number, number][] = [[0, 12 * D], [0.08, 0], [0.4, 0], [0.5, -26 * D], [STANCE, -56 * D]];
const ZC: [number, number][] = [[0, -0.065], [0.08, -0.02], [0.4, 0], [0.5, 0.1], [STANCE, 0.17]];
/** the body-frame ankle of one foot, `u` = fraction of the cycle since its heel landed, `l` = step length */
export function ankle(u: number, l: number): { z: number; y: number; pitch: number } {
  u = ((u % 1) + 1) % 1; const S = 2 * l, c0 = -0.03, xc0 = 0.25 * S + c0, h = ANKLE_Y;
  const at = (uu: number) => { const phi = key(PHI, uu), zc = key(ZC, uu), xc = xc0 - S * uu; return { z: xc - (zc * Math.cos(phi) + h * Math.sin(phi)), y: h * Math.cos(phi) - zc * Math.sin(phi), pitch: phi }; };
  if (u <= STANCE) return at(u);
  const a = at(STANCE), b = at(0), w = (u - STANCE) / (1 - STANCE);
  return { z: lerp(a.z, b.z, ss(w)), y: lerp(a.y, b.y, ss(w)) + 0.075 * Math.pow(Math.sin(Math.PI * w), 0.85), pitch: lerp(a.pitch, 12 * D, ss(Math.pow(w, 0.6))) };
}
/** the point of the sole on the ground in the body frame while the foot is planted (constant in the world = it moves back at S per cycle) */
export function contactZ(u: number, l: number): number { const a = ankle(u, l), phi = key(PHI, u), zc = key(ZC, u); return a.z + (zc * Math.cos(phi) + ANKLE_Y * Math.sin(phi)); }

// ---- the pelvis
/** how big the walking motion is: 0 standing, 1 a normal walk */
export const amp = (v: number) => clamp(v / 1.2, 0, 1);
/** how much of the walk replaces the standing pose (so starting and stopping blend, with no snap) */
export const blend = (v: number) => ss((v - 0.04) / 0.3);
export const hipHeight = (u: number, v: number) => { const k = amp(v); return STAND_HIP - 0.025 * k - 0.045 * k * (0.5 + 0.5 * Math.cos(2 * TAU * u)); };
/** the pelvis at cycle fraction u: it rises and falls twice per cycle, sways over the standing leg, turns with the forward leg and drops on the swinging side */
export function pelvisAt(u: number, v: number): Pelvis { const k = amp(v), ph = TAU * u; return { x: 0.022 * k * Math.sin(ph), y: hipHeight(u, v), yaw: -0.075 * k * Math.cos(ph), roll: 0.06 * k * Math.sin(ph) }; }
/** the hip joint of one side (s = +1 left, -1 right) given the pelvis, in the body frame */
export function hipJoint(p: Pelvis, s: number, half: number): { x: number; y: number; z: number } {
  const x = s * half, cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), cr = Math.cos(p.roll), sr = Math.sin(p.roll);
  const x1 = x * cr, y1 = x * sr; // roll about z
  return { x: p.x + x1 * cy + HIP_Z * sy, y: p.y + y1, z: -x1 * sy + HIP_Z * cy };
}
const feetWidth = (k: number) => 0.105 - 0.03 * k;
const limit = new Map<number, number>();
/** the step length (m) for a walking speed: grows with speed, then shrunk until every foot position is within the leg's reach (with the pelvis turn and tilt counted) */
export function stepLength(v: number): number {
  const kq = Math.round(v * 40) / 40; const hit = limit.get(kq); if (hit !== undefined) return hit;
  let l = clamp(0.12 + 0.34 * kq, 0.08, 0.7);
  const ok = (l: number) => { for (let i = 0; i < 80; i++) { const u = i / 80, p = pelvisAt(u, kq); for (const [uu, s] of [[u, 1], [u + 0.5, -1]]) { const a = ankle(uu, l), h = hipJoint(p, s, 0.095); if (Math.hypot(h.x - s * feetWidth(amp(kq)), h.y - a.y, h.z - (a.z + HIP_Z)) > LEG_REACH - 0.006) return false; } } return true; };
  while (l > 0.08 && !ok(l)) l *= 0.985;
  limit.set(kq, l); return l;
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
  const arm = (uu: number): ArmSwing => { const f = -0.34 * k * Math.cos(TAU * uu); return { flex: f, elbow: k * (0.2 + 0.4 * Math.max(0, f / 0.34)) }; };
  void seed; void W;
  return {
    feet: [foot(right, -1), foot(left, 1)], pelvis, spineYaw, spineRoll,
    head: { yaw: -spineYaw * 0.8, roll: -(roll + spineRoll) * 0.7, pitch: 0.018 * k * Math.cos(2 * ph + 0.7) }, arms: [arm(u + 0.5), arm(u)], lean: 0.05 * k, step: l,
  };
}
/** standing: the weight drifts slowly from foot to foot, the hips rock a little */
export function idlePose(t: number, seed = 0): { pelvis: Pelvis; spineRoll: number; spineYaw: number } {
  const a = Math.sin(t * 0.42 + seed), b = Math.sin(t * 0.27 + seed * 2.1);
  return { pelvis: { x: 0.007 * a, y: STAND_HIP - 0.003 * (1 - Math.abs(a)), yaw: 0.012 * b, roll: 0.014 * a }, spineRoll: -0.009 * a, spineYaw: -0.01 * b };
}
