/**
 * The homes the player can live in. Each is a rectangle of 1 m cells with the back (north) and east walls standing and the front and west sides cut away for the camera, like the workshop.
 * Half walls divide the space into rooms; windows are holes in the standing walls; posts are structural columns. Coordinates: cell (i, j) covers x from x0 + i and z from z0 + j.
 */
export interface Part { axis: 'x' | 'z'; at: number; from: number; to: number }   // a half wall on the line between cells: axis x = the line x0 + at running over rows [from, to); axis z = the line z0 + at over columns [from, to)
export interface Win { run: 'back' | 'right'; from: number; to: number; sill: number; top: number }   // wall slots [from, to) cut out between heights sill and top
export interface Plan {
  id: string; name: string; tier: number; blurb: string; cols: number; rows: number; x0: number; z0: number; wallH: number; partH: number;
  parts: Part[]; windows: Win[]; posts: [number, number][];
  floor: number; wall: number; trim: string; sky: 'day' | 'dusk' | 'night'; spawn: { x: number; z: number; yaw: number };
}
export const PLANS: Plan[] = [
  { id: 'starter', name: 'Starter flat', tier: 1, blurb: 'One bright room and a bedroom nook over a half wall. Rented, basic, yours.', cols: 9, rows: 6, x0: -4, z0: -3, wallH: 3, partH: 1.15,
    parts: [{ axis: 'x', at: 6, from: 0, to: 3 }], windows: [{ run: 'back', from: 0, to: 2, sill: 1.2, top: 2.6 }], posts: [], floor: 0, wall: 0, trim: '#f2a900', sky: 'day', spawn: { x: -1.2, z: 1.6, yaw: 0.6 } },
  { id: 'loft', name: 'City loft', tier: 2, blurb: 'A brick-walled corner loft with tall windows, a closed-off bedroom and a bathroom nook.', cols: 12, rows: 7, x0: -6, z0: -3.5, wallH: 3.4, partH: 1.3,
    parts: [{ axis: 'x', at: 8, from: 0, to: 3 }, { axis: 'z', at: 3, from: 8, to: 10 }, { axis: 'z', at: 3, from: 11, to: 12 }, { axis: 'x', at: 3, from: 0, to: 2 }, { axis: 'z', at: 2, from: 0, to: 1 }, { axis: 'z', at: 2, from: 2, to: 3 }],
    windows: [{ run: 'back', from: 4, to: 7, sill: 0.9, top: 2.9 }, { run: 'back', from: 9, to: 11, sill: 0.9, top: 2.9 }, { run: 'right', from: 4, to: 6, sill: 0.9, top: 2.9 }], posts: [], floor: 5, wall: 6, trim: '#8a93a6', sky: 'dusk', spawn: { x: -2, z: 1, yaw: 0.6 } },
  { id: 'penthouse', name: 'Skyline penthouse', tier: 3, blurb: 'Floor-to-ceiling glass over the city, marble floors, a master suite and room to spare.', cols: 16, rows: 9, x0: -8, z0: -4.5, wallH: 4.2, partH: 1.4,
    parts: [{ axis: 'x', at: 11, from: 0, to: 4 }, { axis: 'z', at: 4, from: 11, to: 13 }, { axis: 'z', at: 4, from: 14, to: 16 }],
    windows: [{ run: 'back', from: 1, to: 5, sill: 0.05, top: 3.9 }, { run: 'back', from: 6, to: 9, sill: 0.05, top: 3.9 }, { run: 'back', from: 12, to: 16, sill: 0.05, top: 3.9 }, { run: 'right', from: 1, to: 8, sill: 0.05, top: 3.9 }],
    posts: [[5, 5], [10, 5]], floor: 6, wall: 9, trim: '#d8b04a', sky: 'night', spawn: { x: 1.5, z: 3, yaw: 0.6 } },
];
export const plan = (id: string): Plan => PLANS.find((p) => p.id === id) ?? PLANS[0];
/** the wall slots a plan's windows take on a wall */
export const blockedSlots = (p: Plan, run: 'back' | 'right') => { const s: number[] = []; for (const w of p.windows) if (w.run === run) for (let k = w.from; k < w.to; k++) s.push(k); return s; };
