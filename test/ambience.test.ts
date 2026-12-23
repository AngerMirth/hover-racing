import { test } from 'node:test';
import assert from 'node:assert/strict';
import { standsNear } from '../src/app/ambience.ts';

test('the stands are loud beside you, faint far off, and come from their own side', () => {
  const spots = [{ x: 30, z: 0 }, { x: 30, z: 25 }, { x: 30, z: -25 }];
  const by = standsNear(spots, 0, 0, 1, 0), away = standsNear(spots, -400, 0, 1, 0);
  assert.ok(by.crowd > 0.7 && by.side > 0.6);
  assert.ok(away.crowd < 0.02);
  assert.ok(standsNear(spots, 0, 0, -1, 0).side < -0.6);
  assert.deepEqual(standsNear([], 0, 0, 1, 0), { crowd: 0, side: 0 });
});
