/** Walking for the player's avatar: a circle moving on the floor, sliding along walls and furniture. Pure, so it can be tested without a renderer. */
export interface Box { x0: number; x1: number; z0: number; z1: number }
export interface Pos { x: number; z: number }

/** push a circle out of a box; returns true when it was overlapping */
function out(p: Pos, r: number, b: Box) {
  const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1)), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return false;
  if (d2 > 1e-10) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; return true; }
  // centre inside the box: leave through the nearest face
  const l = p.x - b.x0, rr = b.x1 - p.x, t = p.z - b.z0, bt = b.z1 - p.z, m = Math.min(l, rr, t, bt);
  if (m === l) p.x = b.x0 - r; else if (m === rr) p.x = b.x1 + r; else if (m === t) p.z = b.z0 - r; else p.z = b.z1 + r;
  return true;
}
/** move by (dx, dz) inside `room`, not entering any of `blocks`; a long step is split so a fast mover cannot jump a thin wall */
export function walk(p: Pos, dx: number, dz: number, r: number, room: Box, blocks: Box[]): Pos {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.5))), q = { x: p.x, z: p.z };
  for (let i = 0; i < n; i++) {
    q.x += dx / n; q.z += dz / n;
    q.x = Math.max(room.x0 + r, Math.min(room.x1 - r, q.x)); q.z = Math.max(room.z0 + r, Math.min(room.z1 - r, q.z));
    for (let k = 0; k < 3; k++) { let hit = false; for (const b of blocks) hit = out(q, r, b) || hit; if (!hit) break; }
    q.x = Math.max(room.x0 + r, Math.min(room.x1 - r, q.x)); q.z = Math.max(room.z0 + r, Math.min(room.z1 - r, q.z));
  }
  return q;
}
/** the screen-relative walking direction: W goes away from the camera, D to the right of the screen. `az` is the camera's azimuth around the scene. */
export function heading(ix: number, iz: number, az: number) {
  const fx = -Math.sin(az), fz = -Math.cos(az), rx = -fz, rz = fx, x = rx * ix + fx * iz, z = rz * ix + fz * iz, l = Math.hypot(x, z);
  return l > 1e-6 ? { x: x / l, z: z / l } : { x: 0, z: 0 };
}
