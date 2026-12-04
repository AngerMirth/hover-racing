import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../src/core/build.ts';
import type { RideHeight } from '../src/core/types.ts';
import { createTrack, PROVING } from '../src/race/track.ts';
import { STEP, createRace, step, setRide } from '../src/race/sim.ts';
import { createAi } from '../src/race/ai.ts';
import { FAST, TECH } from './circuits.ts';

/**
 * Ride-height philosophy (user, 2026-12-04): Mid is the best all-round fixed height; Low is the sprinter that wins technical circuits and
 * gives up top speed; High is the muscle car that wins long straights and loses time elsewhere; switching is a modest ceiling, not a free win.
 * Times below are 2-lap bests of the AI driving the example car; `npm run balance` (test/balance.ts) prints the wider spread.
 */
const driver = { id: 'player', name: 'P', pace: 0.7, consistency: 0.7, racecraft: 0.7, persona: { aggression: 0.5, discipline: 0.5 } };
function lap(track: ReturnType<typeof createTrack>, mode: RideHeight | 'switch') {
  const r = createRace({ format: { kind: 'sprint', laps: 2, trackId: track.id }, cars: [{ teamId: 't', driverId: 'player', build: PRESETS[0].build, adjustableRide: true }], drivers: [driver], seed: 1 }, track);
  const c = r.cars[0], ai = createAi(driver); let switches = 0, last = c.pending, top = 0;
  if (mode !== 'switch') setRide(c, mode);
  while (!c.finished && r.time < 300) {
    const cmd = ai(r, c, 'balanced', STEP); step(r, [mode === 'switch' ? cmd : { ...cmd, ride: mode }]);
    if (cmd.ride !== last) { switches++; last = cmd.ride; } top = Math.max(top, Math.hypot(c.vx, c.vz));
  }
  assert.ok(c.finished, `${track.id} ${mode} did not finish`);
  return { best: Math.min(...c.lapTimes), switches: switches / 2, top, walls: r.events.filter((e) => e.kind === 'wall').length };
}
test('ride heights have situational strengths: each is best somewhere, none everywhere, switching is a modest ceiling', { timeout: 600000 }, () => {
  const out: Record<string, Record<string, ReturnType<typeof lap>>> = {};
  for (const [id, layout] of Object.entries({ fast: FAST, mixed: PROVING, tech: TECH })) {
    const track = createTrack(layout); out[id] = {};
    for (const m of ['low', 'medium', 'high', 'switch'] as const) out[id][m] = lap(track, m);
    const o = out[id], d = (m: string) => (o[m].best - o.medium.best).toFixed(2);
    console.log('balance', id, `mid ${o.medium.best.toFixed(1)}s  low ${d('low')}  high ${d('high')}  switching ${d('switch')} (${o.switch.switches.toFixed(1)} changes a lap)`);
  }
  const t = (c: string, m: string) => out[c][m].best, fixedBest = (c: string) => Math.min(t(c, 'low'), t(c, 'medium'), t(c, 'high'));
  // each fixed height has a circuit where it is the right choice
  assert.ok(t('fast', 'high') < t('fast', 'medium') - 0.5, 'high is the choice on the fast circuit');
  assert.ok(t('tech', 'low') < t('tech', 'medium') - 0.5, 'low is the choice on the technical circuit');
  assert.ok(t('mixed', 'medium') <= fixedBest('mixed') + 0.15, 'mid is the best all-round height on the mixed circuit');
  // ...and a circuit where it is the wrong one
  assert.ok(t('fast', 'low') > t('fast', 'medium') && t('tech', 'high') > t('tech', 'medium') + 1.5 && t('mixed', 'high') > t('mixed', 'medium'), 'low loses on straights, high loses in the tight stuff and on the mixed lap');
  // mid stays competitive everywhere without any switching (within 5% of whatever fixed height is best, even on a circuit that is nothing but straights or nothing but corners)
  for (const c of ['fast', 'mixed', 'tech']) assert.ok(t(c, 'medium') < fixedBest(c) * 1.05, `${c}: mid is within 5% of the best fixed height`);
  // high carries the genuine top speed advantage; low gives top speed away
  assert.ok(out.fast.high.top > out.fast.medium.top + 4 && out.fast.low.top < out.fast.medium.top, 'top speed order high > mid > low');
  // switching: beats mid everywhere, beats every fixed height on the mixed circuit, never wins by a lot, and does not flick
  for (const c of ['fast', 'mixed', 'tech']) {
    assert.ok(t(c, 'switch') < t(c, 'medium') - 0.2, `${c}: switching beats mid`);
    assert.ok(t(c, 'switch') > fixedBest(c) * 0.97, `${c}: switching is a modest edge, not a blanket win`);
    assert.ok(t(c, 'switch') < fixedBest(c) + 0.8, `${c}: a sensible driver is never much worse than the best fixed height`);
    assert.ok(out[c].switch.switches <= 6, `${c}: ${out[c].switch.switches} changes a lap is too many`);
  }
  assert.ok(t('mixed', 'switch') < fixedBest('mixed') - 0.1, 'switching is the fastest way round the mixed circuit');
});
