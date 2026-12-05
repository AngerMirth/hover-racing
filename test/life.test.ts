import test from 'node:test';
import assert from 'node:assert/strict';
import { blink, flyby, glance, headRoll, lampSway, motes, sun } from '../src/art/life.ts';

test('the scene animation timelines stay in range, repeat deterministically and actually move', () => {
  let blinks = 0, was = 0, minSun = 9, maxSun = 0, left = 0, right = 0, still = 0;
  for (let t = 0; t < 120; t += 0.02) {
    const b = blink(t), g = glance(t), s = sun(t);
    assert.ok(b >= 0 && b <= 1 && g >= -1 && g <= 1 && s > 0.6 && s < 1.05 && Math.abs(headRoll(t)) < 8 && Math.abs(lampSway(t, 1)) < 2.5);
    if (b > 0.5 && was <= 0.5) blinks++; was = b; minSun = Math.min(minSun, s); maxSun = Math.max(maxSun, s);
    if (g < -0.5) left++; else if (g > 0.5) right++; else still++;
    assert.equal(blink(t), blink(t)); // a pure function of the clock
  }
  assert.ok(blinks >= 30 && blinks <= 60, `about one blink every 2-4 s (${blinks} in 120 s)`);
  assert.ok(maxSun - minSun > 0.15, 'a cloud dims the sun now and then'); assert.ok(left > right && still > 0, 'looks at the car more than away, and spends time looking ahead');
  const f = Array.from({ length: 300 }, (_, i) => flyby(i * 0.1)).filter((x) => x >= 0); assert.ok(f.length > 60 && Math.max(...f) < 1);
  for (const m of motes(10, 30, 700, 300)) assert.ok(m.y >= 0 && m.y <= 300 && m.a >= 0 && m.a <= 1);
});
