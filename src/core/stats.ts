import type { CarBuild, RideHeight } from './types.ts';
import { PANELS, RIDE } from './build.ts';
import { aeroStyle, chassisPart, controlPart, emitterPart, enginePart } from './parts.ts';
import { AERO_STYLES, ASSIST_MODELS, CHASSIS_MODELS, CONTROL_MODELS, EMITTER_MODELS, ENGINE_MODELS, FRAME_MODELS, STOCK_ASSIST } from './models.ts';

// Every component effect lives here and is calculated once (one level only). All numbers are tunable placeholders.
export interface CarStats { cg: number; shield: number; ideal: RideHeight; mass: number; thrust: number; topSpeed: number; drag: number; grip: number; brake: number; turn: number; stability: number; lift: number;
  /** how well it stands up to hits */ tough: number; /** power delivery */ spool: number; /** steering response of the control pair */ steer: number;
  /** emitter stiffness, extra travel (m) and sideways hold */ spring: number; travel: number; hold: number;
  /** driver-assist kit */ response: number; precision: number; steady: number }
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

const AERO = { frontWing: { grip: 1.2, turn: 0.04, stability: 0, drag: 0.016 }, canards: { grip: 0.6, turn: 0.035, stability: 0, drag: 0.01 }, fenders: { grip: 0.4, turn: 0, stability: 0.05, drag: -0.006 }, rearWing: { grip: 1.8, turn: 0, stability: 0.25, drag: 0.026 }, winglets: { grip: 0.4, turn: 0.01, stability: 0.12, drag: 0.006 }, diffuser: { grip: 1.2, turn: 0, stability: 0.08, drag: 0.004 } };

export function carStats(b: CarBuild): CarStats {
  const ch = CHASSIS_MODELS[b.chassis], ctl = CONTROL_MODELS[b.control], em = EMITTER_MODELS[b.emitterModel ?? 'emitter'], frame = b.frame ? FRAME_MODELS[b.frame] : null, kit = b.assist ? ASSIST_MODELS[b.assist] : null;
  const engines = b.engines.map((e) => ENGINE_MODELS[e]);
  const cm = chassisPart(b).mods, km = controlPart(b).mods, mm = emitterPart(b).mods, eg = [enginePart(b, 0).mods, enginePart(b, 1).mods];
  let mass = ch.mass * (cm.massMul ?? 1) * (frame?.massMul ?? 1) + ctl.mass + (kit?.mass ?? 0) + (b.emitters - 4) * 0.012 + b.emitters * em.mass;
  engines.forEach((e, i) => (mass += e.mass + (eg[i].massAdd ?? 0)));
  let grip = ch.grip, turn = ctl.turn * (km.turn ?? 1) * ch.turn, stability = ctl.stability + ch.stability + (km.stab ?? 0), drag = ctl.drag * ch.drag * em.drag * (cm.drag ?? 1) * (km.drag ?? 1) * Math.sqrt(engines[0].drag * engines[1].drag);
  for (const k of Object.keys(AERO) as (keyof typeof AERO)[]) if (b.aero[k]) {
    const a = AERO[k], s = AERO_STYLES[aeroStyle(b, k)];
    grip += a.grip * s.grip; turn += a.turn * s.turn; stability += a.stability * s.stability; drag += a.drag * (a.drag < 0 ? 2 - s.drag : s.drag); mass += s.mass;
  }
  const assist = kit ?? STOCK_ASSIST;
  return {
    cg: ch.cg, shield: Math.min(1, PANELS[b.mount].sideProtection + (frame?.shield ?? 0)), ideal: 'medium' as RideHeight,
    mass, drag, turn, stability,
    thrust: (engines[0].thrust * (eg[0].thrust ?? 1) + engines[1].thrust * (eg[1].thrust ?? 1)) / mass,
    topSpeed: (engines[0].top * (eg[0].top ?? 1) + engines[1].top * (eg[1].top ?? 1)) / 2 / Math.sqrt(drag),
    grip: 29 / mass ** 0.4 + grip,
    brake: 34 / Math.sqrt(mass),
    lift: (GRAVITY * (3.5 + (b.emitters - 4) * 0.16) * em.lift * (mm.lift ?? 1)) / mass,
    tough: ch.tough * ctl.tough ** 0.3 * em.tough ** 0.4 * (frame?.tough ?? 1),
    spool: (engines[0].spool + engines[1].spool) / 2, steer: ctl.steer,
    spring: em.spring * (mm.spring ?? 1), travel: em.travel + (mm.travel ?? 0), hold: em.hold * (mm.hold ?? 1),
    response: assist.response, precision: assist.precision, steady: assist.stability,
  };
}
