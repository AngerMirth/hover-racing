import { test } from 'node:test';
import assert from 'node:assert/strict';
import { standingSkeleton, STAND_HIP, ANKLE_Y, LEG, FOOT } from '../src/art/pose.ts';

// The plumb line (Kendall / ACSM static posture): ear canal, mid-shoulder, hip, a little in front of the knee centre and just in front of the ankle bone, all on one vertical.
// Units are the figure's own (a leg is 0.87 long, a person about 1.7 tall), so 0.01 is about 1 cm of a real person.
for (const [label, scale] of [['male head', 1.23], ['female head', 1.15]] as const) {
  test(`standing pose follows the anatomical plumb line (${label})`, () => {
    const s = standingSkeleton(scale), line = s.shoulder.z;
    assert.ok(Math.abs(s.ear.z - line) <= 0.012, `ear ${s.ear.z.toFixed(3)} is over the shoulder`);
    assert.ok(Math.abs(s.crown.z - line) <= 0.012, 'the top of the head is on the line');
    assert.ok(s.hip.z - line >= 0 && s.hip.z - line <= 0.02, `the line passes level with or just behind the hip joint (${(s.hip.z - line).toFixed(3)})`);
    assert.ok(s.knee.z - line >= -0.02 && s.knee.z - line <= 0.015, `the line passes close in front of the middle of the knee (${(s.knee.z - line).toFixed(3)})`);
    assert.ok(line - s.ankle.z >= 0.02 && line - s.ankle.z <= 0.06, `the line passes just in front of the ankle (${(line - s.ankle.z).toFixed(3)})`);
    const along = (line - s.heel.z) / (s.toe.z - s.heel.z); assert.ok(along > 0.3 && along < 0.5, `the line lands ${(along * 100).toFixed(0)}% along the foot from the heel`);
    assert.ok(s.kneeAngle >= 0 && s.kneeAngle <= 5, `knees are straight or barely bent (${s.kneeAngle.toFixed(1)} degrees)`);
    assert.ok(s.knee.z > Math.min(s.hip.z, s.ankle.z), 'the knee bends forward, never backward');
  });
}
test('the standing height uses nearly the whole leg and the feet stand on the floor', () => {
  const s = standingSkeleton(), drop = s.hip.y - ANKLE_Y;
  assert.ok(drop / (LEG.thigh + LEG.shin) > 0.985 && drop <= LEG.thigh + LEG.shin, `hip is ${(drop / (LEG.thigh + LEG.shin) * 100).toFixed(1)}% of the leg length above the ankle`);
  assert.ok(STAND_HIP > 0.89 && STAND_HIP < 0.92);
  assert.equal(s.heel.y, 0); assert.ok(FOOT.len > 0.2);
});
