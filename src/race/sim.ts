// Deterministic race simulation. No graphics, no career access: RaceEntry in, RaceReport out.
import type { RaceEntry, RaceEvent, RaceReport, RideHeight, DriverAssistSpec } from '../core/types.ts';
import { GRAVITY, RIDE_GRIP, carStats, type CarStats } from '../core/stats.ts';
import { RIDE } from '../core/build.ts';
import { type Track, groundHeight, project } from './track.ts';

export const STEP = 1 / 60;
export const MIN_CLEARANCE = 0.36;
const HALF_CAR = 1.5;

/** The only way to control a car, whether it comes from keys, touch or an AI driver. */
export interface Commands { steer: number; throttle: number; ride: RideHeight }
export interface CarState {
  id: string; stats: CarStats; assist: DriverAssistSpec;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; heading: number; yawRate: number;
  steer: number; throttle: number; ride: RideHeight; target: number; ground: number; index: number; s: number; lat: number;
  airborne: boolean; spinning: boolean; wrongWay: number; impactCooldown: number;
  progress: number; lap: number; lapStart: number; lapTimes: number[]; finished: boolean;
}
export interface RaceState { track: Track; laps: number; time: number; countdown: number; cars: CarState[]; events: RaceEvent[] }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const approach = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export function createRace(entry: RaceEntry, track: Track): RaceState {
  const cars = entry.cars.map((c, i): CarState => {
    const s = (track.length - 8 - i * 9) % track.length, p = track.samples[Math.floor(s / track.step)], lat = entry.cars.length > 1 ? (i % 2 ? -4 : 4) : 0;
    const x = p.x + p.tz * lat, z = p.z - p.tx * lat, at = project(track, x, z);
    return { id: c.driverId, stats: carStats(c.build), assist: { response: 0.7, precision: 0.8, stability: 0.5 },
      x, z, y: RIDE.medium, vx: 0, vy: 0, vz: 0, heading: Math.atan2(p.tx, p.tz), yawRate: 0, steer: 0, throttle: 0, ride: 'medium', target: RIDE.medium, ground: 0, index: at.index, s: at.s, lat: at.lat,
      airborne: false, spinning: false, wrongWay: 0, impactCooldown: 0, progress: at.s - track.length, lap: 0, lapStart: 0, lapTimes: [], finished: false };
  });
  return { track, laps: entry.format.laps, time: 0, countdown: 3, cars, events: [] };
}

export function step(r: RaceState, commands: Commands[], dt = STEP) {
  if (r.countdown > 0) r.countdown = Math.max(0, r.countdown - dt); else r.time += dt;
  r.cars.forEach((c, i) => stepCar(r, c, commands[i], dt));
}

function stepCar(r: RaceState, c: CarState, cmd: Commands, dt: number) {
  const t = r.track, k = c.stats, live = r.countdown <= 0;
  const event = (kind: string, detail?: string) => r.events.push({ time: r.time, kind, cars: [c.id], detail });
  c.ride = cmd.ride;
  c.target += clamp(RIDE[c.ride] - c.target, -1.4 * dt, 1.4 * dt);
  c.steer += (clamp(cmd.steer, -1, 1) - c.steer) * approach(4 + 10 * c.assist.response, dt);
  c.throttle = live ? (c.finished ? (Math.hypot(c.vx, c.vz) > 14 ? -0.35 : 0.2) : clamp(cmd.throttle, -1, 1)) : 0;
  c.impactCooldown = Math.max(0, c.impactCooldown - dt);

  const fx = Math.sin(c.heading), fz = Math.cos(c.heading), lx = fz, lz = -fx;
  let vf = c.vx * fx + c.vz * fz, vl = c.vx * lx + c.vz * lz;
  const speed = Math.hypot(vf, vl);

  // thrust, braking, reverse
  const air = c.airborne ? 1 : 0, th = c.throttle;
  let af = 0;
  if (th > 0) af = vf < -0.5 ? k.brake * th : k.thrust * th * (1 - clamp(vf / k.topSpeed, 0, 1) ** 3) * (air ? 0.35 : 1);
  else if (th < 0) af = vf > 0.5 ? k.brake * th * (air ? 0.15 : 1) : 9 * th * (1 - clamp(-vf / 16, 0, 1));
  af -= vf * Math.abs(vf) * 0.0006 * k.drag + (Math.abs(th) < 0.05 ? clamp(vf, -1, 1) * 2.2 : 0);
  vf += af * dt;

  // sideways grip is limited, so cars slide when asked for more than they have
  if (!c.airborne) {
    const maxLat = k.grip * RIDE_GRIP[c.ride] * (c.spinning ? 0.75 : 1);
    vl += clamp(-vl * 9, -maxLat, maxLat) * dt;
    vf *= 1 - Math.min(1, Math.abs(vl) / 40) * 0.25 * dt;
  }

  // heading: control surfaces steer; stability pulls the nose toward the direction of travel until the slip is too large
  const slip = Math.atan2(vl, Math.abs(vf));
  const wasSpinning = c.spinning;
  c.spinning = speed > 14 && (Math.abs(slip) > 0.85 || vf < -10 || (c.spinning && Math.abs(c.yawRate) > 1.4));
  if (c.spinning && !wasSpinning) event('spin');
  const cap = Math.min(2.1, (k.grip * RIDE_GRIP[c.ride] * 1.22) / Math.max(speed, 8)) * k.turn * Math.min(1, 0.35 + speed / 18);
  const target = c.steer * cap * (vf < -0.5 ? -1 : 1) + (c.spinning || vf < 0 ? 0 : slip * k.stability * Math.min(1, speed / 20));
  c.yawRate += (target - c.yawRate) * approach(c.airborne ? 0.7 : c.spinning ? 1.1 : 9, dt);

  c.vx = fx * vf + lx * vl; c.vz = fz * vf + lz * vl;
  c.heading = wrapAngle(c.heading + c.yawRate * dt);
  const px = c.x, pz = c.z;
  c.x += c.vx * dt; c.z += c.vz * dt;

  let at = project(t, c.x, c.z, c.index);
  // barriers
  const limit = t.half - HALF_CAR;
  if (Math.abs(at.lat) > limit) {
    const side = Math.sign(at.lat), nx = at.sample.tz * side, nz = -at.sample.tx * side, over = Math.abs(at.lat) - limit;
    c.x -= nx * over; c.z -= nz * over;
    const into = c.vx * nx + c.vz * nz;
    if (into > 0) {
      c.vx -= nx * into * 1.3; c.vz -= nz * into * 1.3;
      const loss = 1 - Math.min(0.45, into * 0.011); c.vx *= loss; c.vz *= loss;
      let along = Math.atan2(at.sample.tx, at.sample.tz);
      if (Math.abs(wrapAngle(along - c.heading)) > Math.PI / 2) along += Math.PI;
      c.yawRate += wrapAngle(along - c.heading) * Math.min(1, into / 18) * 2.6;
      if (into > 6 && !c.impactCooldown) { event('wall', into.toFixed(1)); c.impactCooldown = 0.35; }
    }
    c.vx *= 1 - 0.35 * dt; c.vz *= 1 - 0.35 * dt;
    at = project(t, c.x, c.z, at.index);
  }

  // hover lift: pushes only, within the emitters' reach. Gravity always applies.
  let ground = groundHeight(t, at.s, at.lat);
  if (ground - c.y > 0.25) { // ran into the tall face of a ramp
    c.x = px; c.z = pz; c.vx *= -0.25; c.vz *= -0.25; at = project(t, c.x, c.z, at.index); ground = groundHeight(t, at.s, at.lat);
    if (!c.impactCooldown) { event('wall', 'ramp face'); c.impactCooldown = 0.35; }
  }
  const rise = ground - c.ground, groundVel = Math.abs(rise) < 0.45 ? rise / dt : 0;
  c.ground = ground;
  const gap = c.y - ground, reach = c.target + 0.55;
  const lift = gap < reach ? clamp(GRAVITY + 75 * (c.target - gap) - 13 * (c.vy - groundVel), 0, k.lift) : 0;
  c.vy += (lift - GRAVITY) * dt; c.y += c.vy * dt;
  const wasAir = c.airborne;
  c.airborne = c.y - ground > reach;
  if (c.airborne && !wasAir) event('airborne');
  if (c.y - ground < MIN_CLEARANCE) {
    const hit = groundVel - c.vy;
    c.y = ground + MIN_CLEARANCE; c.vy = Math.max(c.vy, groundVel);
    if (hit > 2 && !c.impactCooldown) {
      const loss = 1 - Math.min(0.22, hit * 0.025); c.vx *= loss; c.vz *= loss;
      c.yawRate += c.steer * hit * 0.12; // landing crooked unsettles the car
      event('bottomed', hit.toFixed(1)); c.impactCooldown = 0.35;
    }
  }

  // progress and laps
  c.index = at.index; c.lat = at.lat;
  let ds = at.s - c.s; if (ds > t.length / 2) ds -= t.length; if (ds < -t.length / 2) ds += t.length;
  c.s = at.s; c.progress += ds;
  c.wrongWay = ds < -0.05 && speed > 6 ? c.wrongWay + dt : 0;
  if (live && !c.finished && c.progress >= c.lap * t.length) {
    if (c.lap > 0) { c.lapTimes.push(r.time - c.lapStart); event('lap', String(c.lap)); }
    c.lapStart = c.lap > 0 ? r.time : 0; c.lap++;
    if (c.lap > r.laps) { c.finished = true; c.lap = r.laps; event('finish'); }
  }
}

export function report(r: RaceState): RaceReport {
  return { order: [...r.cars].sort((a, b) => b.progress - a.progress).map((c) => c.id), events: r.events };
}
