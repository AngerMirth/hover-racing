// Deterministic race simulation. No graphics, no career access: RaceEntry in, RaceReport out.
import type { RaceEntry, RaceEvent, RaceReport, RideHeight, DriverAssistSpec } from '../core/types.ts';
import { GRAVITY, carStats, handlingAt, type CarStats } from '../core/stats.ts';
import { RIDE } from '../core/build.ts';
import { type Track, groundHeight, project, roughness } from './track.ts';

export const STEP = 1 / 60;
export const MIN_CLEARANCE = 0.36;
const HALF_CAR = 1.5;
/** A ride height change must be left selected this long before the emitters start moving: a decision, not a reflex. */
export const SWITCH_DELAY = 0.5;
const SWITCH_RATE = 0.95; // metres of ride height per second once moving
const CUSHION_FREE = 0.1, CUSHION_DRAG = 55; // share of travel that costs nothing, and the speed lost beyond it (m/s²)
/** Rear slide levels: where it can be felt, and where the control system starts bleeding speed to save it. */
export const SLIDE_FELT = 0.3, SLIDE_CATCH = 0.7;

/** The only way to control a car, whether it comes from keys, touch or an AI driver. */
export interface Commands { steer: number; throttle: number; ride: RideHeight }
export interface CarState {
  id: string; stats: CarStats; assist: DriverAssistSpec;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; heading: number; yawRate: number;
  steer: number; throttle: number; ride: RideHeight; target: number; ground: number; index: number; s: number; lat: number;
  pending: RideHeight; arm: number;       // requested height, and time left before it engages
  power: number;                          // engine output after spool-up, -1..1
  slide: number; slideDir: number;        // how far the rear has stepped out (0..1) and which way
  spin: number; spinRate: number;         // seconds of spin left, and its rotation speed
  compression: number;                    // how much of the cushion is currently used up (0..1)
  airborne: boolean; spinning: boolean; wrongWay: number; impactCooldown: number;
  progress: number; lap: number; lapStart: number; lapTimes: number[]; finished: boolean;
}
export interface RaceState { track: Track; laps: number; seed: number; time: number; countdown: number; cars: CarState[]; events: RaceEvent[] }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const approach = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
/** Repeatable random value 0..1 from a race seed and any counter. */
export function noise(seed: number, n: number) {
  let x = (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0; x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
/** Grip is never perfectly even: it varies around the lap and shifts from lap to lap. */
export function surfaceGrip(r: RaceState, s: number, lap: number) {
  return 1 + 0.04 * Math.sin(s * 0.047 + noise(r.seed, 1) * 6.28) * Math.sin(s * 0.013 + noise(r.seed, 2) * 6.28 + lap * 1.7);
}
/** Put a stationary car straight onto a ride height (used on the grid). */
export function setRide(c: CarState, ride: RideHeight) { c.ride = c.pending = ride; c.arm = 0; c.target = c.y = RIDE[ride]; }

export function createRace(entry: RaceEntry, track: Track): RaceState {
  const cars = entry.cars.map((c, i): CarState => {
    const s = (track.length - 8 - i * 9) % track.length, p = track.samples[Math.floor(s / track.step)], lat = entry.cars.length > 1 ? (i % 2 ? -4 : 4) : 0;
    const x = p.x + p.tz * lat, z = p.z - p.tx * lat, at = project(track, x, z);
    return { id: c.driverId, stats: carStats(c.build), assist: { response: 0.7, precision: 0.8, stability: 0.5 },
      x, z, y: RIDE.medium, vx: 0, vy: 0, vz: 0, heading: Math.atan2(p.tx, p.tz), yawRate: 0, steer: 0, throttle: 0, ride: 'medium', target: RIDE.medium, ground: 0, index: at.index, s: at.s, lat: at.lat,
      pending: 'medium', arm: 0, power: 0, slide: 0, slideDir: 0, spin: 0, spinRate: 0, compression: 0, airborne: false, spinning: false, wrongWay: 0, impactCooldown: 0, progress: at.s - track.length, lap: 0, lapStart: 0, lapTimes: [], finished: false };
  });
  return { track, laps: entry.format.laps, seed: entry.seed, time: 0, countdown: 3, cars, events: [] };
}

export function step(r: RaceState, commands: Commands[], dt = STEP) {
  if (r.countdown > 0) r.countdown = Math.max(0, r.countdown - dt); else r.time += dt;
  r.cars.forEach((c, i) => stepCar(r, c, commands[i], dt));
}

function stepCar(r: RaceState, c: CarState, cmd: Commands, dt: number) {
  const t = r.track, k = c.stats, live = r.countdown <= 0;
  const event = (kind: string, detail?: string) => r.events.push({ time: r.time, kind, cars: [c.id], detail });

  // ride height: a request waits, then the emitters travel, and the car's character follows their real position
  if (cmd.ride !== c.pending) { c.pending = cmd.ride; c.arm = cmd.ride === c.ride ? 0 : SWITCH_DELAY; }
  if (c.arm > 0) { c.arm -= dt; if (c.arm <= 0) { c.arm = 0; c.ride = c.pending; event('ride', c.ride); } }
  c.target += clamp(RIDE[c.ride] - c.target, -SWITCH_RATE * dt, SWITCH_RATE * dt);
  const h = handlingAt(c.target);

  c.steer += (clamp(cmd.steer, -1, 1) - c.steer) * approach(h.steer * (0.75 + 0.35 * c.assist.response), dt);
  c.throttle = live ? (c.finished ? (Math.hypot(c.vx, c.vz) > 14 ? -0.35 : 0.2) : clamp(cmd.throttle, -1, 1)) : 0;
  // engine inertia: drive builds up, while lifting and braking answer faster
  const quick = c.throttle < 0 || c.throttle < c.power;
  c.power += (c.throttle - c.power) * approach(h.spool * (quick ? 2.2 : 1), dt);
  c.impactCooldown = Math.max(0, c.impactCooldown - dt);

  const fx = Math.sin(c.heading), fz = Math.cos(c.heading), lx = fz, lz = -fx;
  let vf = c.vx * fx + c.vz * fz, vl = c.vx * lx + c.vz * lz;
  const speed = Math.hypot(vf, vl), grounded = !c.airborne, grip = surfaceGrip(r, c.s, c.lap);

  // the rear: cornering, drive and braking all draw on the same grip. Ask for too much and it steps out.
  const turnDir = Math.abs(c.steer) > 0.08 ? Math.sign(c.steer) : 0;
  const countering = c.slide > 0.1 && turnDir !== 0 && turnDir !== c.slideDir;
  if (c.spin <= 0) {
    const pace = vf > 0 ? clamp((speed - 9) / 17, 0, 1) : 0;
    const load = countering || !grounded ? 0 : Math.abs(c.steer) * pace;
    const drive = Math.max(0, c.power) * (1 - 0.35 * clamp(vf / k.topSpeed, 0, 1)), braking = Math.max(0, -c.power);
    const limit = h.limit * grip * (1 - 0.2 * c.compression) * (0.94 + 0.12 * c.assist.stability);
    const excess = load * (0.8 + 0.6 * drive + 0.3 * braking) - limit;
    if (excess > 0) { if (c.slide < 0.05) c.slideDir = turnDir; c.slide += excess * 1.35 * dt; }
    else c.slide -= (0.8 - excess * 1.4 + (countering ? 1.4 : 0)) * dt;
    if (c.slide > SLIDE_CATCH) { c.slide -= (0.08 + 0.16 * c.assist.stability) * dt; vf *= 1 - 0.3 * dt; } // control system saves it at the cost of speed
    c.slide = clamp(c.slide, 0, 1);
    if (c.slide >= 1) { // pushed past saving
      c.spin = 1 + 0.35 * noise(r.seed, r.events.length * 7 + 3);
      c.spinRate = c.slideDir * (Math.PI * 2 * (0.9 + 0.2 * noise(r.seed, r.events.length * 7 + 5))) / c.spin;
      event('spin');
    }
  }
  c.spinning = c.spin > 0;

  // thrust, braking, reverse
  const air = grounded ? 0 : 1, th = c.spinning ? 0 : c.power;
  let af = 0;
  if (th > 0) af = vf < -0.5 ? k.brake * h.brake * th : k.thrust * h.accel * th * (1 - clamp(vf / k.topSpeed, 0, 1) ** 3) * (air ? 0.35 : 1) * (1 - 0.4 * c.slide);
  else if (th < 0) af = vf > 0.5 ? k.brake * h.brake * th * (air ? 0.15 : 1) : 9 * th * (1 - clamp(-vf / 16, 0, 1));
  af -= vf * Math.abs(vf) * 0.0006 * k.drag + (Math.abs(c.throttle) < 0.05 ? clamp(vf, -1, 1) * 2.2 : 0);
  vf += af * dt;

  // sideways grip is limited, so cars slide when asked for more than they have
  if (grounded && !c.spinning) {
    const maxLat = k.grip * h.grip * grip * (1 - 0.34 * c.slide);
    vl += clamp(-vl * h.hold, -maxLat, maxLat) * dt;
    vf *= 1 - Math.min(1, Math.abs(vl) / 40) * 0.25 * dt;
  }

  // heading: control surfaces steer; stability pulls the nose toward the direction of travel
  const slip = Math.atan2(vl, Math.abs(vf));
  const cap = Math.min(2.1, (k.grip * h.grip * 1.2) / Math.max(speed, 8)) * k.turn * Math.min(1, 0.35 + speed / 18);
  const target = c.steer * cap * (vf < -0.5 ? -1 : 1) + (vf < 0 ? 0 : slip * k.stability * Math.min(1, speed / 20) * (1 - 0.7 * c.slide))
    + c.slideDir * Math.max(0, c.slide - SLIDE_FELT * 0.8) * 1.15 * (countering ? 0.2 : 1);
  c.yawRate += (target - c.yawRate) * approach(grounded ? h.yaw : 0.7, dt);

  c.vx = fx * vf + lx * vl; c.vz = fz * vf + lz * vl;
  if (c.spinning) { // the control system holds the momentum line and bleeds speed until the car is caught
    c.yawRate = c.spinRate; const bleed = Math.exp(-1.1 * dt); c.vx *= bleed; c.vz *= bleed;
    c.spin -= dt;
    if (c.spin <= 0) { c.spin = 0; c.slide = 0; c.yawRate *= 0.2; }
  }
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
  const lift = gap < reach ? clamp(GRAVITY + h.spring * (c.target - gap) - 1.5 * Math.sqrt(h.spring) * (c.vy - groundVel), 0, k.lift) : 0;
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
      if (Math.abs(c.steer) > 0.3 && !c.spinning) { c.slideDir = Math.sign(c.steer); c.slide = Math.min(0.9, c.slide + hit * 0.025); }
      event('bottomed', hit.toFixed(1)); c.impactCooldown = 0.35;
    }
  }

  // anything that eats into the cushion costs a little speed; a tall ride height has travel to spare
  const travel = c.target - MIN_CLEARANCE, rough = c.airborne ? 0 : roughness(t, at.s, at.lat);
  // how much of the cushion's travel the surface is using: the bump height set against the room the emitters have
  c.compression = c.airborne ? 0 : clamp(Math.max((c.target - (c.y - ground)) / travel, rough > 0 ? ground / travel : 0), 0, 1);
  const moving = Math.hypot(c.vx, c.vz), cost = Math.max(0, c.compression - CUSHION_FREE) * CUSHION_DRAG * dt;
  if (cost > 0 && moving > 6) { const keep = Math.max(0, moving - cost) / moving; c.vx *= keep; c.vz *= keep; }
  // broken surface also nudges the nose about, more so when the cushion is nearly used up
  if (rough > 0) c.yawRate += Math.sin(at.s * 1.37 + noise(r.seed, c.lap) * 6.28) * rough * (0.4 + 3 * c.compression) * Math.min(1, moving / 50) * dt;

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
