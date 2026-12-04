/**
 * The chase point the camera follows. It carries the car's velocity but only catches up with a change of direction after a short delay,
 * so through a fast corner the car drifts slightly inside its frame and then settles, like watching through a close-following drone.
 * Straight-line motion has no lag at all. `drift` scales the delay (1 = Race Cam).
 */
export interface Chase { x: number; z: number; vx: number; vz: number }
export const startChase = (x: number, z: number, vx = 0, vz = 0): Chase => ({ x, z, vx, vz });
export function stepChase(c: Chase, car: Chase, speed: number, drift: number, dt: number) {
  const d = Math.min(dt, 0.05), frac = Math.min(1, speed / 75), kv = (3.6 - 1.2 * frac) / drift, kp = 7 / Math.sqrt(drift);
  if (Math.hypot(car.x - c.x, car.z - c.z) > 25) { c.x = car.x; c.z = car.z; c.vx = car.vx; c.vz = car.vz; return; } // after a respawn or a long pause, no catching up
  c.x += c.vx * d; c.z += c.vz * d; c.x += (car.x - c.x) * (1 - Math.exp(-kp * d)); c.z += (car.z - c.z) * (1 - Math.exp(-kp * d));
  c.vx += (car.vx - c.vx) * (1 - Math.exp(-kv * d)); c.vz += (car.vz - c.vz) * (1 - Math.exp(-kv * d));
}
