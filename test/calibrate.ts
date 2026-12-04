import { test } from 'node:test';
import { PRESETS } from '../src/core/build.ts';
import { createTrack } from '../src/race/track.ts';
import { STEP, createRace, step, setRide } from '../src/race/sim.ts';
import { createAi } from '../src/race/ai.ts';
import { FAST } from './circuits.ts';
const driver = { id: 'player', name: 'P', pace: 0.7, consistency: 0.7, racecraft: 0.7, persona: { aggression: 0.5, discipline: 0.5 } };
const mk = (kind: string) => createTrack({ ...FAST, features(t, W) { if (kind === 'rough') t.rough = [{ s: 330, length: 120, height: 0.17, wavelength: 9, latMin: -W(360), latMax: W(360) }]; if (kind === 'jump') t.jumps = [{ s: 330, length: 22, height: 1.6, latMin: -W(330), latMax: W(330) }]; } });
function win(kind: string, pi: number, ride: any, s0 = 250, s1 = 520) {
  const track = mk(kind), r = createRace({ format: { kind: 'sprint', laps: 1, trackId: track.id }, cars: [{ teamId: 't', driverId: 'player', build: PRESETS[pi].build, adjustableRide: true }], drivers: [driver], seed: 1 }, track);
  const c = r.cars[0], ai = createAi(driver); setRide(c, ride); let t0 = -1, t1 = -1;
  while (!c.finished && r.time < 60 && t1 < 0) { const cmd = ai(r, c, 'balanced', STEP); step(r, [{ ...cmd, ride }]); if (t0 < 0 && c.progress >= s0) t0 = r.time; if (t1 < 0 && c.progress >= s1) t1 = r.time; }
  return t1 - t0;
}
test('cal', () => { for (const pi of [0, 2, 4]) { const o: string[] = []; for (const h of ['low', 'medium', 'high']) { const c = win('none', pi, h), ro = win('rough', pi, h), jp = win('jump', pi, h); o.push(`${h} clean${c.toFixed(2)} rough+${(ro - c).toFixed(2)} (keep ${(c / ro).toFixed(3)}) jump+${(jp - c).toFixed(2)}`); } console.log('CAL p' + pi, o.join(' | ')); } });
