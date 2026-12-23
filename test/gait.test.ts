import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ankle, contactZ, walkPose, stepLength, stride, hipJoint, pelvisAt, LEG_REACH, STANCE, advancePhase } from '../src/art/gait.ts';
import { HIP_Z, STAND_HIP } from '../src/art/pose.ts';

// Reference values: clinical gait analysis (centre of mass bobs ~5 cm twice per cycle and sways ~4 cm once; stance 60% / swing 40%; pelvis +-4-5 degrees; arms swing opposite the legs).
const speeds = [0.3, 0.7, 1.0, 1.3, 1.7];
test('a planted foot never slides: in the body frame it moves back at exactly the walking speed', () => {
  for (const v of speeds) {
    const l = stepLength(v), S = 2 * l;
    for (let u = 0.03; u < STANCE - 0.03; u += 0.02) { const d = (contactZ(u + 0.001, l) - contactZ(u - 0.001, l)) / 0.002; assert.ok(Math.abs(d + S) < 1e-3, `v ${v} u ${u.toFixed(2)}: ${d.toFixed(3)} vs ${-S.toFixed(3)}`); }
  }
});
test('the foot always lands heel first, rolls and leaves toe last; it clears the ground in the swing', () => {
  const l = stepLength(1.3);
  assert.ok(ankle(0, l).pitch > 0.1, 'toe up at heel strike'); assert.ok(ankle(0.58, l).pitch < -0.4, 'heel up before toe-off');
  let peak = 0; for (let u = STANCE; u < 1; u += 0.01) peak = Math.max(peak, ankle(u, l).y); assert.ok(peak > 0.1 && peak < 0.25, `swing height ${peak.toFixed(3)}`);
  for (let u = 0; u < 1; u += 0.01) { const a = ankle(u, l); assert.ok(a.y > 0.03, 'never below the floor'); }
});
test('every pose is within the leg reach (no stretched knee, no floating foot)', () => {
  for (const v of speeds) for (let u = 0; u < 1; u += 0.025) {
    const w = walkPose(u, v);
    [1, -1].forEach((s, j) => { const h = hipJoint(w.pelvis, s, 0.095), f = w.feet[s > 0 ? 1 : 0]; assert.ok(Math.hypot(h.x - f.x, h.y - f.y, h.z - f.z) <= LEG_REACH + 0.001, `v ${v} u ${u} side ${j}`); });
  }
});
test('the pelvis bobs twice per cycle (about 3-6 cm), sways once, and the stride grows with speed', () => {
  const ys = [], xs = []; for (let u = 0; u < 1; u += 0.01) { const p = pelvisAt(u, 1.3); ys.push(p.y); xs.push(p.x); }
  const range = (a: number[]) => Math.max(...a) - Math.min(...a);
  assert.ok(range(ys) > 0.03 && range(ys) < 0.06, `bob ${range(ys).toFixed(3)}`); assert.ok(range(xs) > 0.02 && range(xs) < 0.06, `sway ${range(xs).toFixed(3)}`);
  assert.ok(Math.abs(pelvisAt(0.1, 1.3).y - pelvisAt(0.6, 1.3).y) < 1e-9, 'bob repeats every half cycle');
  assert.ok(pelvisAt(0, 1.3).y < pelvisAt(0.25, 1.3).y, 'lowest with both feet down, highest at mid-stance');
  assert.ok(stride(0.5) < stride(1) && stride(1) < stride(1.6)); assert.ok(stride(1.3) > 0.9 && stride(1.3) < 1.7, `stride ${stride(1.3).toFixed(2)}`);
  assert.ok(Math.abs(advancePhase(0, stride(1.3), 1.3) - Math.PI * 2) < 1e-9);
});
test('arms swing against the legs, the shoulders turn against the hips, and the head stays level', () => {
  const w = walkPose(0, 1.3);
  assert.ok(w.feet[1].z > w.feet[0].z, 'left foot forward at its heel strike'); assert.ok(w.arms[1].flex < 0 && w.arms[0].flex > 0, 'left arm back, right arm forward');
  assert.ok(w.pelvis.yaw * w.spineYaw < 0, 'chest turns opposite the pelvis'); assert.ok(Math.abs(w.pelvis.yaw) > 0.04 && Math.abs(w.pelvis.yaw) < 0.1);
  const q = walkPose(0.3, 1.3); assert.ok(q.pelvis.x > 0 && q.pelvis.roll > 0, 'over the left foot at its mid-stance, right hip drops');
  assert.ok(Math.abs(w.arms[0].flex) > 0.22 && Math.abs(w.arms[0].flex) < 0.45);
  for (let u = 0; u < 1; u += 0.05) { const h = walkPose(u, 1.3).head; assert.ok(Math.abs(h.yaw) < 0.1 && Math.abs(h.roll) < 0.1); }
});
test('standing still is the plumb-line pose', () => { const w = walkPose(0.2, 0); assert.ok(Math.abs(w.pelvis.y - STAND_HIP) < 1e-9); assert.equal(w.arms[0].flex, 0); void HIP_Z; });
test('the foot path has no hitch: its speed and direction change smoothly through toe-off, the swing and heel strike (also across the cycle wrap)', () => {
  const N = 2000;
  for (const v of speeds) {
    const l = stepLength(v); let worst = 0;
    for (let i = 0; i < N; i++) { const u = i / N, a0 = ankle(u - 1 / N, l), a1 = ankle(u, l), a2 = ankle(u + 1 / N, l); worst = Math.max(worst, Math.abs(a2.z - 2 * a1.z + a0.z) * N * N, Math.abs(a2.y - 2 * a1.y + a0.y) * N * N); }
    assert.ok(worst < 150, `v ${v}: foot acceleration peaks at ${worst.toFixed(0)}`);
  }
});
test('the step length changes continuously with speed (no pops while accelerating)', () => {
  for (let v = 0.2; v < 2; v += 0.013) assert.ok(Math.abs(stepLength(v + 0.002) - stepLength(v)) < 0.0015, `jump near ${v.toFixed(3)}`);
});
test('a brisk walk (about 2 m/s) has a longer step, a bigger arm swing and more lean, and is still within reach and hitch-free', () => {
  assert.ok(stepLength(2.0) > stepLength(1.5) + 0.08, `${stepLength(2.0)} vs ${stepLength(1.5)}`);
  const easy = walkPose(0, 1.5), fast = walkPose(0, 2.0);
  assert.ok(Math.abs(fast.arms[0].flex) > Math.abs(easy.arms[0].flex) * 1.2 && fast.lean > easy.lean);
  for (let u = 0; u < 1; u += 0.025) { const w = walkPose(u, 2.0); [1, -1].forEach((s) => { const h = hipJoint(w.pelvis, s, 0.095), f = w.feet[s > 0 ? 1 : 0]; assert.ok(Math.hypot(h.x - f.x, h.y - f.y, h.z - f.z) <= LEG_REACH + 0.001); }); }
  const l = stepLength(2.0), N = 2000; let worst = 0; for (let i = 0; i < N; i++) { const u = i / N, a0 = ankle(u - 1 / N, l), a1 = ankle(u, l), a2 = ankle(u + 1 / N, l); worst = Math.max(worst, Math.abs(a2.z - 2 * a1.z + a0.z) * N * N, Math.abs(a2.y - 2 * a1.y + a0.y) * N * N); }
  assert.ok(worst < 150, `accel ${worst}`);
});
