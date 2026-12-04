import { test } from 'node:test';
import { PRESETS } from '../src/core/build.ts';
import { HANDLING } from '../src/core/stats.ts';
import { createTrack, PROVING } from '../src/race/track.ts';
import { STEP, createRace, step, setRide } from '../src/race/sim.ts';
import { createAi } from '../src/race/ai.ts';
import { FAST, TECH } from './circuits.ts';
import { KESTREL } from '../src/race/kestrel.ts';
const driver = { id: 'player', name: 'P', pace: 0.7, consistency: 0.7, racecraft: 0.7, persona: { aggression: 0.5, discipline: 0.5 } };
const tracks = { fast: createTrack(FAST), mixed: createTrack(PROVING), tech: createTrack(TECH), kestrel: createTrack(KESTREL) };
export function lap(tk: keyof typeof tracks, pi: number, mode: string) {
  const track = tracks[tk];
  const r = createRace({ format: { kind: 'sprint', laps: 2, trackId: track.id }, cars: [{ teamId: 't', driverId: 'player', build: PRESETS[pi].build, adjustableRide: true }], drivers: [driver], seed: 1 }, track);
  const c = r.cars[0], ai = createAi(driver); let sw = 0, last = c.pending;
  if (mode !== 'switch') setRide(c, mode as any);
  while (!c.finished && r.time < 300) { const cmd = ai(r, c, 'balanced', STEP); step(r, [mode === 'switch' ? cmd : { ...cmd, ride: mode as any }]); if (cmd.ride !== last) { sw++; last = cmd.ride; } }
  return { best: Math.min(...c.lapTimes), walls: r.events.filter((e) => e.kind === 'wall').length, sw: sw / 3 };
}
const sets: Record<string, any> = JSON.parse(process.env.SETS || '{"cur":{}}');
test('balance', () => {
  for (const [name, patch] of Object.entries(sets)) {
    for (const k of ['low', 'medium', 'high'] as const) Object.assign(HANDLING[k], patch[k] ?? {});
    const out: string[] = [];
    for (const tk of ['fast', 'mixed', 'tech', 'kestrel'] as const) {
      const acc = { M: 0, L: 0, H: 0, S: 0, sw: 0, w: 0 };
      for (const pi of [0, 2]) { const L = lap(tk, pi, 'low'), M = lap(tk, pi, 'medium'), H = lap(tk, pi, 'high'), S = lap(tk, pi, 'switch'); acc.M += M.best / 2; acc.L += (L.best - M.best) / 2; acc.H += (H.best - M.best) / 2; acc.S += (S.best - M.best) / 2; acc.sw += S.sw / 2; acc.w += H.walls; }
      out.push(`${tk} M${acc.M.toFixed(1)} L${acc.L.toFixed(2)} H${acc.H.toFixed(2)} S${acc.S.toFixed(2)} sw${acc.sw.toFixed(1)} hw${acc.w}`);
    }
    console.log('BAL', name, out.join(' | '));
  }
});
