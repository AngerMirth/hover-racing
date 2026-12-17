import type { CarBuild, ChassisId, ControlId, EngineId, RideHeight } from './types.ts';
import { PANELS, RIDE } from './build.ts';
import { modsOf } from './parts.ts';

// Every component effect lives here and is calculated once (one level only). All numbers are tunable placeholders.
export interface CarStats { cg: number; shield: number; ideal: RideHeight; mass: number; thrust: number; topSpeed: number; drag: number; grip: number; brake: number; turn: number; stability: number; lift: number }
export const GRAVITY = 15;

/** Ride height changes how the same car behaves. The car's own parts decide how good it is; this decides its character. */
export interface Handling {
  grip: number;   // cornering grip multiplier
  accel: number;  // engine drive multiplier
  brake: number;  // braking multiplier
  spool: number;  // how quickly engine power builds (1/s): the car's inertia under the throttle
  steer: number;  // how quickly steering follows the input (1/s)
  yaw: number;    // how quickly the nose responds to that steering (1/s)
  hold: number;   // how quickly sideways motion is cancelled: low values feel floaty
  limit: number;  // load the rear takes before it starts to step out
  top: number;    // top-speed multiplier: a high ride sheds drag, a low one trades some top end for response
  under: number;  // how much of its turning ability the car can use: below 1 it pushes wide (understeer)
  spring: number; // cushion stiffness
}
export const HANDLING: Record<RideHeight, Handling> = {
  // LOW, the sprinter: punchy off the line and sharp into corners, a little short of top speed, and the rear lets go first when pushed
  low: { top: 0.95, grip: 1.05, accel: 1.07, brake: 1.05, spool: 5.6, steer: 13, yaw: 11.5, hold: 8.6, limit: 0.93, under: 1.1, spring: 105 },
  // MEDIUM, the all-rounder: the baseline everything else is measured against
  medium: { top: 1, grip: 1, accel: 1, brake: 1, spool: 3.9, steer: 8.5, yaw: 7.8, hold: 6.3, limit: 1.13, under: 1, spring: 75 },
  // HIGH, the muscle car: slow to build speed and slow to shed it, big top speed, stable but lazy in a corner and wide on entry
  high: { top: 1.12, grip: 1.05, accel: 0.97, brake: 0.95, spool: 2.7, steer: 6, yaw: 5.8, hold: 4.4, limit: 1.6, under: 0.97, spring: 52 },
};
/** Handling at any emitter height, so a switch blends smoothly instead of snapping between settings. */
export function handlingAt(height: number): Handling {
  const [a, b] = height < RIDE.medium ? (['low', 'medium'] as const) : (['medium', 'high'] as const);
  const u = Math.max(0, Math.min(1, (height - RIDE[a]) / (RIDE[b] - RIDE[a]))), out = {} as Handling;
  for (const k of Object.keys(HANDLING.low) as (keyof Handling)[]) out[k] = HANDLING[a][k] + (HANDLING[b][k] - HANDLING[a][k]) * u;
  return out;
}

/** cg: how far the centre of gravity sits ahead of the middle of the car (m). Heavier forward = harder to swing the nose, easier to swing the tail. */
const CHASSIS: Record<ChassisId, { mass: number; drag: number; stability: number; cg: number }> = { needle: { mass: 0.92, drag: 0.93, stability: -0.15, cg: 0.1 }, warden: { mass: 1, drag: 1, stability: 0, cg: 0.2 }, maul: { mass: 1.14, drag: 1.08, stability: 0.35, cg: 0.32 } };
const ENGINE: Record<EngineId, { thrust: number; top: number; mass: number }> = { cyclone: { thrust: 13.5, top: 70, mass: 0.03 }, lance: { thrust: 11, top: 79, mass: 0.01 } };
const CONTROL: Record<ControlId, { turn: number; stability: number; drag: number }> = { blade: { turn: 1, stability: 1.7, drag: 1 }, delta: { turn: 0.93, stability: 2.2, drag: 0.96 }, plank: { turn: 1.08, stability: 1.35, drag: 1.05 } };
const AERO = { frontWing: { grip: 1.2, turn: 0.04, stability: 0, drag: 0.016 }, canards: { grip: 0.6, turn: 0.035, stability: 0, drag: 0.01 }, fenders: { grip: 0.4, turn: 0, stability: 0.05, drag: -0.006 }, rearWing: { grip: 1.8, turn: 0, stability: 0.25, drag: 0.026 }, winglets: { grip: 0.4, turn: 0.01, stability: 0.12, drag: 0.006 }, diffuser: { grip: 1.2, turn: 0, stability: 0.08, drag: 0.004 } };

export function carStats(b: CarBuild): CarStats {
  const ch = CHASSIS[b.chassis], ctl = CONTROL[b.control], engines = b.engines.map((e) => ENGINE[e]), pm = modsOf(b);
  const mass = ch.mass * pm.massMul + engines[0].mass + engines[1].mass + pm.engineMass + (b.emitters - 4) * 0.012;
  let grip = 0, turn = ctl.turn * pm.turn, stability = ctl.stability + ch.stability + pm.stab, drag = ctl.drag * ch.drag * pm.drag;
  for (const k of Object.keys(AERO) as (keyof typeof AERO)[]) if (b.aero[k]) { grip += AERO[k].grip; turn += AERO[k].turn; stability += AERO[k].stability; drag += AERO[k].drag; }
  return {
    cg: ch.cg, shield: PANELS[b.mount].sideProtection, ideal: 'medium' as RideHeight, // the ride height the car's parts are designed around; manufacturers may favour others later
    mass, drag, turn, stability,
    thrust: (engines[0].thrust * pm.thrust0 + engines[1].thrust * pm.thrust1) / mass,
    topSpeed: (engines[0].top * pm.top0 + engines[1].top * pm.top1) / 2 / Math.sqrt(drag),
    grip: 29 / mass ** 0.4 + grip,
    brake: 34 / Math.sqrt(mass),
    lift: (GRAVITY * (3.5 + (b.emitters - 4) * 0.16) * pm.lift) / mass,
  };
}
