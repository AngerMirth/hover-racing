import type { Approach, DriverProfile, RideHeight } from '../core/types.ts';
import { handlingAt, HANDLING } from '../core/stats.ts';
import { type CarState, type Commands, type RaceState, SWITCH_DELAY, noise, wrapAngle } from './sim.ts';
import { sampleAt } from './track.ts';

/**
 * How this driver carries out an instruction. Every approach aims at the same lap time:
 * the approach changes how much risk is taken around other cars (used once there are other cars),
 * while pace, consistency and racecraft change how well the driver carries it out.
 */
export function driverPlan(d: DriverProfile, _a: Approach) {
  return {
    corner: 0.9 * (0.78 + 0.28 * d.pace), brake: 0.68, line: 0.55 * (0.6 + 0.5 * d.racecraft),
    wobble: (1 - d.consistency) * 0.1,
    // how early the driver notices the rear getting loose (share of the limit)
    caution: 0.8 + 0.15 * d.racecraft,
  };
}

/** Which ride height the driver wants at a position, looking far enough ahead to allow for the switch delay. */
function wantedRide(r: RaceState, c: CarState, speed: number, profile: DriverProfile): RideHeight {
  if (profile.racecraft < 0.35) return 'medium';
  const t = r.track, lead = 6 + speed * (SWITCH_DELAY + 0.3);
  for (const j of t.jumps) { const d = (j.s + j.length - c.s + t.length) % t.length; if (d < lead + 28 || d > t.length - 75) return 'high'; }
  for (const z of t.rough) { const d = (z.s - c.s + t.length) % t.length, inside = (c.s - z.s + t.length) % t.length; if (d < lead || inside < z.length - 8) return 'high'; }
  return c.airborne ? 'high' : 'low';
}

export function createAi(profile: DriverProfile) {
  let stuck = 0, backing = 0;
  const salt = [...profile.id].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  return function drive(r: RaceState, c: CarState, a: Approach, dt: number): Commands {
    const t = r.track, plan = driverPlan(profile, a), speed = Math.hypot(c.vx, c.vz), at = sampleAt(t, c.s);
    const ride = wantedRide(r, c, speed, profile), h = handlingAt(c.target), hw = HANDLING[ride];

    // steering: aim at a point ahead, drifting toward the inside of the coming bend. A heavier, floatier car needs a longer look.
    const lag = 1 / h.steer + 1 / h.yaw, look = 10 + speed * (0.2 + lag), aim = sampleAt(t, c.s + look), bend = sampleAt(t, c.s + look + 22 + speed * lag).k;
    const offset = Math.max(-1, Math.min(1, bend * 55)) * (t.half - 3.5) * plan.line * (0.45 + 0.55 * Math.min(1, h.yaw / 11));
    const want = Math.atan2(aim.x + aim.tz * offset - c.x, aim.z - aim.tx * offset - c.z);
    const err = wrapAngle(want - c.heading);
    // feed-forward: start turning early enough that a slow-responding car still arrives on the line
    const cap = Math.min(2.1, (c.stats.grip * h.grip * 1.2) / Math.max(speed, 8)) * c.stats.turn * Math.min(1, 0.35 + speed / 18);
    const feed = (speed * sampleAt(t, c.s + speed * lag).k) / Math.max(0.2, cap);
    const steer = Math.max(-1, Math.min(1, feed * 0.9 + err * (1.4 + 0.6 * h.yaw / 11) - c.yawRate * (0.12 + 0.2 * (1 - Math.min(1, h.yaw / 11))) + Math.sin(r.time * 2.3 + profile.pace * 9) * plan.wobble));

    // recovery: facing the wrong way or wedged
    const facing = Math.abs(wrapAngle(Math.atan2(at.tx, at.tz) - c.heading));
    stuck = r.countdown <= 0 && speed < 2.5 && !c.spinning ? stuck + dt : 0;
    if (stuck > 1.2 || (facing > 2.1 && speed < 8 && !c.spinning)) backing = 1.1;
    if (backing > 0) { backing -= dt; stuck = 0; return { steer: -Math.sign(err || 1), throttle: -1, ride }; }

    // braking points from the curvature ahead. Each corner is taken a touch differently, more so by a less consistent driver.
    let limit = c.stats.topSpeed;
    for (let d = 0; d <= 200; d += 6) {
      const s = c.s + d, k = Math.abs(sampleAt(t, s).k);
      if (k < 0.002) continue;
      const corner = Math.floor(s / 45), mood = 1 + (noise(r.seed + salt, corner + c.lap * 131) - 0.5) * 0.12 * (1.05 - profile.consistency);
      const v2 = (c.stats.grip * Math.min(hw.grip, h.grip) * plan.corner * mood * (0.86 + 0.14 * Math.min(1, hw.yaw / 11)) * Math.min(1.1, c.stats.turn)) / k;
      limit = Math.min(limit, Math.sqrt(v2 + 2 * c.stats.brake * hw.brake * plan.brake * Math.max(0, d - speed * 0.15)));
    }
    let throttle = speed < limit - 0.5 ? 1 : speed > limit + 1.5 ? -1 : 0.35;
    // feel the rear: ease off when the steering load is close to what the rear can hold, and while it is already sliding
    const load = Math.abs(steer) * Math.min(1, Math.max(0, (speed - 9) / 17)) * (0.8 + 0.6 * Math.max(0, throttle));
    if (throttle > 0 && (load > h.limit * plan.caution || c.slide > 0.3)) throttle = Math.min(throttle, 0.15);
    return { steer, throttle, ride };
  };
}
