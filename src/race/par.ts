import type { CarBuild, DriverProfile } from '../core/types.ts';
import { type Track } from './track.ts';
import { STEP, createRace, step } from './sim.ts';
import { createAi } from './ai.ts';
import { PAR_LEVEL } from './pace.ts';

/** The baseline driver every pace index is measured against. Not any rival: a fixed reference so the index means the same thing over time. */
export const PAR_DRIVER: DriverProfile = { id: 'par', name: 'Par', pace: 0.7, consistency: 0.7, racecraft: 0.7, persona: { aggression: 0.5, discipline: 0.5 } };
const cache = new Map<string, number>();
/** Best lap of the baseline AI driver alone in this car on this circuit at Mid ride height (three laps, the same standing start the player gets). */
export function parLap(track: Track, build: CarBuild) {
  const key = `${track.id}|${JSON.stringify(build)}`, hit = cache.get(key);
  if (hit) return hit;
  const r = createRace({ format: { kind: 'sprint', laps: 3, trackId: track.id }, cars: [{ teamId: 'par', driverId: PAR_DRIVER.id, build, ride: 'medium', level: PAR_LEVEL }], drivers: [PAR_DRIVER], seed: 1 }, track);
  const c = r.cars[0], ai = createAi(PAR_DRIVER);
  while (!c.finished && r.time < 400) step(r, [ai(r, c, 'balanced', STEP)]);
  const lap = Math.min(...c.lapTimes); cache.set(key, lap); return lap;
}
