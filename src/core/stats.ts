import type { CarBuild, ChassisId, ControlId, EngineId, RideHeight } from './types.ts';

// Every component effect lives here and is calculated once (one level only). All numbers are tunable placeholders.
export interface CarStats { mass: number; thrust: number; topSpeed: number; drag: number; grip: number; brake: number; turn: number; stability: number; lift: number }
export const GRAVITY = 15;
export const RIDE_GRIP: Record<RideHeight, number> = { low: 1.12, medium: 1, high: 0.87 };

const CHASSIS: Record<ChassisId, { mass: number; drag: number; stability: number }> = { needle: { mass: 0.92, drag: 0.93, stability: -0.15 }, warden: { mass: 1, drag: 1, stability: 0 }, maul: { mass: 1.14, drag: 1.08, stability: 0.35 } };
const ENGINE: Record<EngineId, { thrust: number; top: number; mass: number }> = { cyclone: { thrust: 13.5, top: 70, mass: 0.03 }, lance: { thrust: 11, top: 79, mass: 0.01 } };
const CONTROL: Record<ControlId, { turn: number; stability: number; drag: number }> = { blade: { turn: 1, stability: 1.7, drag: 1 }, delta: { turn: 0.93, stability: 2.2, drag: 0.96 }, plank: { turn: 1.08, stability: 1.35, drag: 1.05 } };
const AERO = { frontWing: { grip: 1.2, turn: 0.04, stability: 0, drag: 0.016 }, canards: { grip: 0.6, turn: 0.035, stability: 0, drag: 0.01 }, fenders: { grip: 0.4, turn: 0, stability: 0.05, drag: -0.006 }, rearWing: { grip: 1.8, turn: 0, stability: 0.25, drag: 0.026 }, winglets: { grip: 0.4, turn: 0.01, stability: 0.12, drag: 0.006 }, diffuser: { grip: 1.2, turn: 0, stability: 0.08, drag: 0.004 } };

export function carStats(b: CarBuild): CarStats {
  const ch = CHASSIS[b.chassis], ctl = CONTROL[b.control], engines = b.engines.map((e) => ENGINE[e]);
  const mass = ch.mass + engines[0].mass + engines[1].mass + (b.emitters - 4) * 0.012;
  let grip = 0, turn = ctl.turn, stability = ctl.stability + ch.stability, drag = ctl.drag * ch.drag;
  for (const k of Object.keys(AERO) as (keyof typeof AERO)[]) if (b.aero[k]) { grip += AERO[k].grip; turn += AERO[k].turn; stability += AERO[k].stability; drag += AERO[k].drag; }
  return {
    mass, drag, turn, stability,
    thrust: (engines[0].thrust + engines[1].thrust) / mass,
    topSpeed: (engines[0].top + engines[1].top) / 2 / Math.sqrt(drag),
    grip: 29 / mass ** 0.4 + grip,
    brake: 34 / Math.sqrt(mass),
    lift: (GRAVITY * (3.5 + (b.emitters - 4) * 0.16)) / mass,
  };
}
