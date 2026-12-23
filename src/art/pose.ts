import * as THREE from 'three';
type V = THREE.Vector3;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/**
 * The standing pose, set from anatomy rather than by eye. Seen from the side, a relaxed upright person is hung on a vertical "plumb line" (Kendall; the ACSM static posture
 * assessment): the line passes through the ear canal, the middle of the shoulder joint, the middle of the trunk, level with (or just behind) the hip joint, a little in front of the
 * middle of the knee, and just in front of the ankle bone, so it lands about 40% of the way along the foot from the heel. The knee is straight or barely bent (0 to 5 degrees).
 * Everything here is in the figure's own frame: +z is forward, y is up from the floor, and the line is z = 0 (the middle of the torso and head).
 * This file is pure geometry so a test can check the alignment (test/pose.test.ts) and the figure (figure.ts) is built from the same numbers.
 */
export const LEG = { thigh: 0.44, shin: 0.43 };
export const ANKLE_Y = 0.04;
/** the hip joint sits a hair in front of the line, the ankle a little behind it */
export const HIP_Z = 0.01, ANKLE_Z = -0.04;
/** how far the knee bulges forward of the straight hip-to-ankle line when standing: under 5 degrees of bend */
export const KNEE_BULGE = 0.012;

/** Two-bone IK: from `root` to `target` with bone lengths a and b, the middle joint bending toward `pole`. */
export function ik(root: V, target: V, a: number, b: number, pole: V) {
  const d = target.clone().sub(root), len = Math.max(0.02, d.length()), dist = Math.min(len, a + b - 0.0005), dir = d.divideScalar(len);
  const end = root.clone().addScaledVector(dir, dist), along = (a * a - b * b + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, a * a - along * along));
  const p = pole.clone().addScaledVector(dir, -pole.dot(dir)); if (p.lengthSq() < 1e-6) p.set(0, -1, 0); p.normalize();
  return { mid: root.clone().addScaledVector(dir, along).addScaledVector(p, h), end };
}

/** the hip-to-ankle distance at which the knee bulges forward by `KNEE_BULGE` (solved once) */
const standDist = (() => {
  const a = LEG.thigh, b = LEG.shin; let lo = 0.5, hi = a + b;
  for (let i = 0; i < 60; i++) { const d = (lo + hi) / 2, x = (d * d + a * a - b * b) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x)); if (h > KNEE_BULGE) lo = d; else hi = d; }
  return (lo + hi) / 2;
})();
/** the hip height that gives that distance */
export const STAND_HIP = ANKLE_Y + Math.sqrt(standDist * standDist - (HIP_Z - ANKLE_Z) ** 2);
/** the torso's origin is 0.02 above the hip joints; the neck is 0.55 above the torso origin; the shoulder joints 0.44 */
export const TORSO_LIFT = 0.02, SHOULDER_UP = 0.44, NECK_UP = 0.55;
/** the head scale (the female head is a little smaller), and the ear and crown positions in the head's own frame */
export const EAR_LOCAL = v3(0.149, 0.168, -0.004), CROWN_LOCAL = v3(0, 0.34, 0);
export const FOOT = { len: 0.25, ahead: 0.06 };

export interface Skeleton { ear: V; shoulder: V; hip: V; knee: V; ankle: V; heel: V; toe: V; crown: V; kneeAngle: number }
/** the joints of a standing figure in its own frame (one side; the line is the same either side) */
export function standingSkeleton(headScale = 1.2): Skeleton {
  const hip = v3(0.095, STAND_HIP, HIP_Z), ankle = v3(0.105, ANKLE_Y, ANKLE_Z), r = ik(hip, ankle, LEG.thigh, LEG.shin, v3(0, 0.2, 1));
  const neck = STAND_HIP + TORSO_LIFT + NECK_UP, a = r.mid.clone().sub(hip).normalize(), b = r.end.clone().sub(r.mid).normalize();
  return {
    ear: v3(0.149 * headScale, neck + EAR_LOCAL.y * headScale, EAR_LOCAL.z * headScale), shoulder: v3(0.2, STAND_HIP + TORSO_LIFT + SHOULDER_UP, 0), hip, knee: r.mid, ankle: r.end,
    heel: v3(ankle.x, 0, ankle.z + FOOT.ahead - FOOT.len / 2), toe: v3(ankle.x, 0, ankle.z + FOOT.ahead + FOOT.len / 2), crown: v3(0, neck + CROWN_LOCAL.y * headScale, 0),
    kneeAngle: Math.acos(Math.min(1, a.dot(b))) * 180 / Math.PI,
  };
}
