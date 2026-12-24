import { test } from 'node:test';
import assert from 'node:assert/strict';
import { looped, standsNear } from '../src/app/ambience.ts';

test('the stands are loud beside you, faint far off, and come from their own side', () => {
  const spots = [{ x: 30, z: 0 }, { x: 30, z: 25 }, { x: 30, z: -25 }];
  const by = standsNear(spots, 0, 0, 1, 0), away = standsNear(spots, -400, 0, 1, 0);
  assert.ok(by.crowd > 0.7 && by.side > 0.6);
  assert.ok(away.crowd < 0.02);
  assert.ok(standsNear(spots, 0, 0, -1, 0).side < -0.6);
  assert.deepEqual(standsNear([], 0, 0, 1, 0), { crowd: 0, side: 0 });
});

test('a stretch of the crowd recording goes round with no seam, and differs between the ears', () => {
  const sr = 1000, src = Float32Array.from({ length: 8000 }, (_, i) => Math.sin(i * 0.037) * Math.sin(i * 0.0011 + 1));
  const [one, other] = looped(src, sr, 1, 6);
  assert.equal(one.length, 4000);
  const step = (d: Float32Array, i: number) => Math.abs(d[(i + 1) % d.length] - d[i]);
  for (const d of [one, other]) for (let i = 0; i < d.length; i++) assert.ok(step(d, i) < 0.08, `jump at ${i}`);
  assert.ok(one.some((v, i) => Math.abs(v - other[i]) > 0.3));
});
