import type { Approach, DriverProfile, RideHeight } from '../core/types.ts';
import { RIDE_GRIP } from '../core/stats.ts';
import { type CarState, type Commands, type RaceState, wrapAngle } from './sim.ts';
import { sampleAt } from './track.ts';

const PLANS: Record<Approach, { corner: number; brake: number; line: number }> = {
  aggressive: { corner: 1.04, brake: 0.86, line: 0.8 }, balanced: { corner: 0.9, brake: 0.68, line: 0.55 }, defensive: { corner: 0.76, brake: 0.52, line: 0.3 },
};

/** How this driver carries out an instruction. The instruction sets intent; ability and persona shape it. */
export function driverPlan(d: DriverProfile, a: Approach) {
  const p = PLANS[a], boldness = (d.persona.aggression - 0.5) * (a === 'aggressive' ? 0.16 : 0.07);
  return { corner: p.corner * (0.84 + 0.2 * d.pace) + boldness, brake: Math.min(0.95, p.brake + boldness), line: p.line * (0.6 + 0.5 * d.racecraft),
    wobble: (1 - d.consistency) * (0.1 + (a === 'aggressive' ? (1 - d.persona.discipline) * 0.1 : 0)) };
}

export function createAi(profile: DriverProfile) {
  let stuck = 0, backing = 0;
  return function drive(r: RaceState, c: CarState, a: Approach, dt: number): Commands {
    const t = r.track, plan = driverPlan(profile, a), speed = Math.hypot(c.vx, c.vz), at = sampleAt(t, c.s);
    const jumpAhead = t.jumps.some((j) => { const d = (j.s + j.length - c.s + t.length) % t.length; return d < 40 + speed * 1.2 || d > t.length - 75; });
    const ride: RideHeight = profile.racecraft < 0.35 ? 'medium' : c.airborne || jumpAhead ? 'high' : 'low';

    // steering: aim at a point ahead, drifting toward the inside of the coming bend
    const look = 10 + speed * 0.36, aim = sampleAt(t, c.s + look), bend = sampleAt(t, c.s + look + 22).k;
    const offset = Math.max(-1, Math.min(1, bend * 55)) * (t.half - 3.5) * plan.line;
    const want = Math.atan2(aim.x + aim.tz * offset - c.x, aim.z - aim.tx * offset - c.z);
    const err = wrapAngle(want - c.heading);
    const steer = Math.max(-1, Math.min(1, err * 3 - c.yawRate * 0.18 + Math.sin(r.time * 2.3 + profile.pace * 9) * plan.wobble));

    // recovery: facing the wrong way or wedged
    const facing = Math.abs(wrapAngle(Math.atan2(at.tx, at.tz) - c.heading));
    stuck = r.countdown <= 0 && speed < 2.5 ? stuck + dt : 0;
    if (stuck > 1.2 || (facing > 2.1 && speed < 8)) backing = 1.1;
    if (backing > 0) { backing -= dt; stuck = 0; return { steer: -Math.sign(err || 1), throttle: -1, ride }; }

    // braking points from the curvature ahead
    let limit = c.stats.topSpeed;
    for (let d = 0; d <= 190; d += 6) {
      const k = Math.abs(sampleAt(t, c.s + d).k);
      if (k < 0.002) continue;
      const v2 = (c.stats.grip * RIDE_GRIP[ride === 'high' ? 'high' : 'low'] * plan.corner * Math.min(1.1, c.stats.turn)) / k;
      limit = Math.min(limit, Math.sqrt(v2 + 2 * c.stats.brake * plan.brake * Math.max(0, d - speed * 0.15)));
    }
    return { steer, throttle: speed < limit - 0.5 ? 1 : speed > limit + 1.5 ? -1 : 0.35, ride };
  };
}
