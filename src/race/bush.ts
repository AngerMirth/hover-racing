/**
 * The rural road of the opening race: a long loop through farm country, of which only one stretch is ever raced.
 * The raced stretch is written as a list of straights and bends (length or radius and angle), so it can be read and tuned;
 * the road back to the far end of it is never seen (it is more than 600 m away, beyond the haze).
 */
import { type Layout, type Track, project } from './track.ts';

type Seg = { straight: number } | { radius: number; turn: number }; // turn in degrees, + = left
/** the raced stretch in order, from where the cars are when the game opens to the finish line */
const RACED: Seg[] = [
  { straight: 640 },           // the straight where the player learns the controls
  { radius: 520, turn: 28 },   // gentle left
  { straight: 210 },
  { radius: 460, turn: -48 },  // gentle right
  { straight: 300 },
  { radius: 600, turn: 20 },
  { straight: 240 },
  { radius: 72, turn: 74 },    // the one that needs the brake
  { straight: 470 },
  { radius: 400, turn: -26 },
  { straight: 280 },
  { radius: 115, turn: -44 },  // the last bend: where the rival throws everything at it
];
const RUN_IN = 120; // metres from the exit of the last bend to the finish line
const RUN_OUT = 420;

const STEP = 40;
function route() {
  const pts: [number, number][] = [];
  let x = 0, z = 0, h = 0, d = 0;
  const marks: { bendIn: [number, number]; bendOut: [number, number]; tight: [number, number] } = { bendIn: [0, 0], bendOut: [0, 0], tight: [0, 0] };
  const push = () => pts.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
  const run = (len: number, curve: number) => { // curve = radians per metre
    const n = Math.max(1, Math.ceil(len / (curve && Math.abs(curve) > 1 / 200 ? 18 : STEP))), ds = len / n;
    for (let i = 0; i < n; i++) { const mid = h + (curve * ds) / 2; x += Math.sin(mid) * ds; z += Math.cos(mid) * ds; h += curve * ds; d += ds; push(); }
  };
  push();
  RACED.forEach((s, i) => {
    if ('straight' in s) run(s.straight, 0);
    else {
      const len = s.radius * Math.abs(s.turn) * Math.PI / 180;
      if (i === RACED.length - 1) marks.bendIn = [x, z];
      if (s.radius < 100) marks.tight = [x, z];
      run(len, Math.sign(s.turn) / s.radius);
      if (i === RACED.length - 1) marks.bendOut = [x, z];
    }
  });
  run(RUN_IN, 0); const finish: [number, number] = [x, z], finishD = d;
  run(RUN_OUT, 0);
  // the way back round, never seen: out to one side, down, and in again behind the start
  const side = x + 1200, top = z + 800;
  pts.push([x + 30, z + 250], [x + 140, z + 500], [x + 420, top], [x + 800, top + 40], [side - 200, top - 150], [side, top - 500], [side, (top - 500) * 0.66], [side, (top - 500) * 0.33], [side, -100], [side - 250, -650], [(side - 250) * 0.6, -820], [(side - 250) * 0.25, -760], [20, -560], [0, -420], [0, -280], [0, -140]);
  return { pts, finish, finishD, raced: finishD, marks };
}
const R = route();

export const BUSH: Layout = {
  id: 'bush', name: 'Wattle Creek Road', points: R.pts, scale: 1, noPit: true,
  start: R.finishD, // the start line of the loop is the finish line of this race
  baseHalf: 7.5, runoff: 2, widen: { straight: 0, tight: 2.5 }, laps: 1,
};

export interface BushMarks {
  /** metres before the finish at which the opening scene finds the field */ run: number;
  /** distance along the road of the turn-in and exit of the last bend, and of the tight bend (the finish line is 0) */ bendIn: number; bendOut: number; tight: number;
}
export function bushMarks(t: Track): BushMarks {
  const at = (p: [number, number]) => project(t, p[0], p[1]).s;
  return { run: R.raced - 40, bendIn: at(R.marks.bendIn), bendOut: at(R.marks.bendOut), tight: at(R.marks.tight) };
}

/** Where the rival's race ends: they go straight on at the turn-in of the last bend, off the outside, through the fence and into a water tank. */
export function bushCrash(t: Track, m: BushMarks) {
  const n = t.samples.length, at = (s: number) => t.samples[((Math.round(s / t.step) % n) + n) % n], a = at(m.bendIn), after = at(m.bendOut);
  const turn = Math.atan2(a.tz * after.tx - a.tx * after.tz, a.tx * after.tx + a.tz * after.tz), outside = turn > 0 ? -1 : 1; // + lat is left: the outside of a right-hander
  const lx = a.tz, lz = -a.tx, off = (along: number, lat: number) => ({ x: a.x + a.tx * along + lx * lat * outside, z: a.z + a.tz * along + lz * lat * outside });
  const rest = off(50, 14), tank = off(55.2, 15.2);
  return { outside, tx: a.tx, tz: a.tz, /** the wreck's resting place and the tank it ends against */ rest, tank, off };
}
