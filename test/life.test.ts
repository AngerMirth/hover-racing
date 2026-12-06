import test from 'node:test';
import assert from 'node:assert/strict';
import { activity, blink, flyby, glance, headRoll, lampSway, motes, sun } from '../src/art/life.ts';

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

import { twoBone } from '../src/art/mechanic.ts';
import { hash } from '../src/art/life.ts';
import { EVENTS, eventAccum, eventProgress, makeVisit } from '../src/art/director.ts';
import { evt, evtAccum, flicker, gesturePose, GESTURES, idleGesture, pass } from '../src/art/life.ts';

test('scheduled events run once per slot, deterministically, and the spotlight starts early', () => {
  for (const [kind, E] of Object.entries(EVENTS)) {
    let runs = 0, was = -1;
    for (let u = 0; u < E.period * 12; u += 0.05) { const p = evt(u, E.period, E.dur, E.key); assert.ok(p === -1 || (p >= 0 && p < 1), kind); if (p >= 0 && was < 0) runs++; was = p; }
    assert.ok(runs >= 11 && runs <= 12, `${kind} runs about once per slot (${runs})`);
  }
  assert.equal(evt(-1, 20, 5, 1), -1); assert.ok(evt(2.5, 20, 5, 1, 2) > 0.09 && evt(2.5, 20, 5, 1, 2) < 0.11, 'the first run starts when asked');
  assert.ok(evtAccum(100, 20, 5, 1) >= 4.9 && evtAccum(100, 20, 5, 1) <= 6.1);
  for (let p = 0; p <= 1; p += 0.01) { const f = flicker(p); assert.ok(f >= 0.1 && f <= 1); } assert.equal(flicker(-1), 1);
  const ps = Array.from({ length: 400 }, (_, i) => pass(i * 0.1, 12, 4.5).p).filter((x) => x >= 0); assert.ok(ps.length > 100 && Math.max(...ps) < 1);
});

test('every visit is a valid, different arrangement with its own set of minor events', () => {
  const doors = new Set<number>(), spots = new Set<string>(), sets = new Set<string>(); let cats = 0, notes = 0;
  for (let s = 1; s <= 300; s++) {
    const v = makeVisit(s); assert.deepEqual(v, makeVisit(s));
    assert.ok(v.door >= -10 && v.door <= 70 && v.active.length >= 3 && v.active.length <= 4 && v.active.includes(v.spotlight) && v.first >= 1.2 && v.first <= 4);
    assert.ok(v.clouds.length >= 2 && v.emitters >= 1 && v.emitters <= 3 && v.flyEvery >= 9 && v.flyEvery <= 18 && v.teus.length === 5);
    doors.add(v.door); spots.add(v.spotlight); sets.add(v.active.slice().sort().join()); if (v.cat) cats++; if (v.note) notes++;
  }
  assert.ok(doors.size > 40 && spots.size === 7 && sets.size > 15, 'plenty of variety'); assert.ok(cats > 90 && cats < 210 && notes > 120);
});

test('gestures are bounded and the idle schedule uses them all', () => {
  const used = new Set<string>();
  for (let u = 0; u < 400; u += 0.05) { const g = idleGesture(u); if (g) { used.add(g.name); assert.ok(g.p >= 0 && g.p <= 1); const o = gesturePose(g.name, g.p); assert.ok(Math.abs(o.dx) <= 17 && Math.abs(o.dy) <= 11 && Math.abs(o.head) <= 6 && Math.abs(o.headDy) <= 9 && Math.abs(o.lookY) <= 7); } }
  assert.equal(used.size, GESTURES.length);
});

test('per-actor seeds: characters do not blink, glance or fidget in step, and seed 0 keeps the original pattern', () => {
  let same = 0, n = 0; const acts = new Set<string>();
  for (let t = 0; t < 200; t += 0.05) {
    n++; if (Math.abs(blink(t, 1) - blink(t, 2)) < 1e-9 && Math.abs(glance(t, 1) - glance(t, 2)) < 1e-9) same++;
    assert.equal(blink(t, 0), blink(t)); assert.equal(glance(t, 0), glance(t));
    assert.ok(blink(t, 5) >= 0 && blink(t, 5) <= 1 && Math.abs(glance(t, 5)) <= 1);
    acts.add(activity(t, 3).name);
  }
  assert.ok(same / n < 0.9, 'two actors are not identical');
  assert.deepEqual([...acts].sort(), ['crossed', 'hips', 'tablet', 'tool']);
  for (let t = 0; t < 3.9; t += 0.1) assert.equal(activity(t, 4).name, 'crossed'); // starts in the default stance
  for (let t = 0; t < 400; t += 0.1) { const a = activity(t, 2); assert.ok(a.p >= 0 && a.p <= 1); }
});

test('the director never runs more events at once than the visit cap, always shows the spotlight first, and skipped runs are whole', () => {
  let skipped = 0, ran = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const v = makeVisit(seed); assert.ok(v.cap === 1 || v.cap === 2);
    const sp = eventProgress(v, v.spotlight, v.first + 0.05); assert.ok(sp >= 0, 'the spotlight event is never skipped');
    let prev = new Map<string, number>();
    for (let u = 0; u < 400; u += 0.1) {
      const live = v.active.filter((k) => eventProgress(v, k, u) >= 0); assert.ok(live.length <= v.cap, `seed ${seed} u ${u.toFixed(1)}`);
      for (const k of v.active) { const p = eventProgress(v, k, u); const was = prev.get(k) ?? -1; if (was >= 0 && p >= 0) assert.ok(p >= was, 'progress only increases within a run'); if (was < 0 && p >= 0) ran++; prev.set(k, p); }
    }
    for (const k of v.active) if (v.active.indexOf(k) > 0) skipped += eventAccum(v, k, 400) < 400 / EVENTS[k].period - 1 ? 1 : 0;
  }
  assert.ok(ran > 1000 && skipped > 0, 'events do happen, and a calm visit really does skip some');
  const v = makeVisit(7); let last = 0; for (let u = 0; u < 300; u += 0.2) { const a = eventAccum(v, 'gust', u); assert.ok(a >= last - 1e-9); last = a; }
});

test('arm rig: the two-bone arm keeps its bone lengths, never leaves its shoulder, and pulls in an out-of-reach hand', () => {
  const s: [number, number] = [100, 348], A = 108, B = 106;
  for (let i = 0; i < 400; i++) {
    const h: [number, number] = [-50 + hash(i) * 500, 250 + hash(i + 900) * 400], hint: [number, number] = [hash(i + 5) - 0.5, hash(i + 6) - 0.5];
    const r = twoBone(s, h, A, B, hint), up = Math.hypot(r.e[0] - s[0], r.e[1] - s[1]), fore = Math.hypot(r.h[0] - r.e[0], r.h[1] - r.e[1]);
    assert.ok(Math.abs(up - A) < 0.01 && Math.abs(fore - B) < 0.01, 'bone lengths hold');
    if (Math.hypot(h[0] - s[0], h[1] - s[1]) < A + B - 1 && Math.hypot(h[0] - s[0], h[1] - s[1]) > 3) assert.ok(Math.hypot(r.h[0] - h[0], r.h[1] - h[1]) < 3, 'reachable hand is hit');
  }
  // the elbow goes the way the hint points
  const out = twoBone(s, [124, 502], A, B, [-1, 0]); assert.ok(out.e[0] < s[0]); const inn = twoBone(s, [124, 502], A, B, [1, 0]); assert.ok(inn.e[0] > s[0]);
});
