/**
 * Short looping diagrams for the Handbook, drawn on a 2D canvas in the game's flat colours and ink lines.
 * Each is a pure function of time on a 480 x 270 sheet, so it can be shown still (reduced motion) or looped.
 */
export type AnimId = 'drive' | 'ride' | 'pit' | 'limits';
type Ctx = CanvasRenderingContext2D;
export const ANIM_W = 480, ANIM_H = 270;
const INK = '#14121f', CREAM = '#fff3d6', AMBER = '#e2a336', TEAL = '#19d3c5', RED = '#ff5a48', GROUND = '#232b39', ROAD = '#3a4354', RUNOFF = '#2c3445';
const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** eased 0..1 as u goes from a to b */
const ease = (u: number, a: number, b: number) => { const x = clamp((u - a) / (b - a)); return x * x * (3 - 2 * x); };

function box(c: Ctx, x: number, y: number, w: number, h: number, fill: string, r = 4, line = 2.5) {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); }
}
function label(c: Ctx, text: string, x: number, y: number, colour = CREAM, size = 14, align: CanvasTextAlign = 'center') {
  c.font = `700 ${size}px "Chakra Petch", system-ui, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = 4; c.strokeStyle = INK; c.strokeText(text, x, y); c.fillStyle = colour; c.fillText(text, x, y);
}
/** a hover car seen from above, nose toward +x before turning */
function topCar(c: Ctx, x: number, y: number, a: number, colour = AMBER, s = 1) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s);
  for (const [px, py] of [[-13, -11], [-13, 11], [13, -10], [13, 10]]) box(c, px - 6, py - 4, 12, 8, TEAL, 3, 2);
  c.beginPath(); c.moveTo(24, 0); c.lineTo(10, -8); c.lineTo(-18, -9); c.lineTo(-20, 9); c.lineTo(10, 8); c.closePath();
  c.fillStyle = colour; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
  box(c, -4, -4, 12, 8, '#28343f', 3, 1.5); c.restore();
}
function key(c: Ctx, k: string, x: number, y: number, on: boolean, w = 30) { box(c, x, y, w, 28, on ? AMBER : '#222a37', 3); label(c, k, x + w / 2, y + 15, on ? '#fff' : CREAM, 13); }

/** A rounded corner the car takes, with the keys lighting as they would be held. */
function drive(c: Ctx, t: number) {
  const u = (t % 6) / 6, R = 80, path = (s: number): [number, number, number] => {
    const a = 180, b = R * Math.PI / 2, total = a + b + 110, d = s * total;
    if (d < a) return [60 + d, 190, 0];
    if (d < a + b) { const k = (d - a) / R; return [240 + R * Math.sin(k), 190 - R * (1 - Math.cos(k)), -k]; }
    return [320, 110 - (d - a - b), -Math.PI / 2];
  };
  c.lineCap = 'butt'; c.strokeStyle = ROAD; c.lineWidth = 62; c.beginPath(); c.moveTo(30, 190); c.lineTo(240, 190); c.arcTo(320, 190, 320, 110, R); c.lineTo(320, 0); c.stroke();
  c.setLineDash([8, 10]); c.lineWidth = 2; c.strokeStyle = '#6c7890'; c.stroke(); c.setLineDash([]);
  const [x, y, h] = path(u), turning = u > 0.44 && u < 0.7, slip = turning ? -0.18 * Math.sin(((u - 0.44) / 0.26) * Math.PI) : 0;
  topCar(c, x, y, h + slip);
  const w = u < 0.34 || u > 0.55, s = u >= 0.34 && u < 0.44, a = turning;
  key(c, 'W', 414, 178, w); key(c, 'A', 380, 210, a); key(c, 'S', 414, 210, s); key(c, 'D', 448, 210, false);
  label(c, s ? 'Brake before the corner' : a ? 'Steer in, and let it settle' : 'Power', 150, 40, CREAM, 15);
}

/** Side view: the car changes height over rough road. */
function ride(c: Ctx, t: number) {
  const u = (t % 9) / 9, stage = Math.floor(u * 3), lift = [14, 30, 46], names = ['LOW', 'MID', 'HIGH'], s = u * 3 - stage;
  const from = lift[(stage + 2) % 3], h = from + (lift[stage] - from) * ease(s, 0, 0.18);
  const scroll = t * 160, road = 205;
  const bump = (x: number) => { const p = (x + scroll) % 340; return p > 210 && p < 290 ? Math.abs(Math.sin((p - 210) / 80 * Math.PI * 3)) * 13 : 0; };
  c.beginPath(); c.moveTo(0, ANIM_H); for (let x = 0; x <= ANIM_W; x += 4) c.lineTo(x, road - bump(x)); c.lineTo(ANIM_W, ANIM_H); c.closePath(); c.fillStyle = ROAD; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
  const jolt = bump(190) * (stage === 0 ? 1 : stage === 1 ? 0.45 : 0.1), y = road - h - jolt;
  for (const x of [150, 236]) { c.beginPath(); c.moveTo(x - 12, y + 6); c.lineTo(x + 12, y + 6); c.lineTo(x + 18, road - bump(x)); c.lineTo(x - 18, road - bump(x)); c.closePath(); c.fillStyle = 'rgba(25,211,197,.28)'; c.fill(); box(c, x - 15, y - 2, 30, 10, TEAL); }
  c.beginPath(); c.moveTo(126, y - 4); c.lineTo(270, y - 4); c.lineTo(248, y - 20); c.lineTo(212, y - 24); c.lineTo(196, y - 38); c.lineTo(162, y - 36); c.lineTo(132, y - 22); c.closePath(); c.fillStyle = AMBER; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
  names.forEach((n, i) => { box(c, 360, 40 + (2 - i) * 34, 74, 28, i === stage ? AMBER : '#222a37', 3); label(c, n, 397, 55 + (2 - i) * 34, i === stage ? '#fff' : CREAM, 13); });
  key(c, 'Space', 34, 40, s < 0.14, 70);
  label(c, ['Sharp, but bumps jolt and slow it', 'The balance', 'Stable over bumps, but steers late'][stage], 200, 248, CREAM, 15);
}

/** Top view: a damaged car peels into the pit lane, stops in its box and rejoins. */
function pit(c: Ctx, t: number) {
  const u = (t % 8) / 8, lane = 150, track = 70;
  c.strokeStyle = ROAD; c.lineCap = 'butt'; c.lineWidth = 46; c.beginPath(); c.moveTo(0, track); c.lineTo(480, track); c.stroke();
  c.lineWidth = 30; c.beginPath(); c.moveTo(50, track); c.bezierCurveTo(100, track, 90, lane, 140, lane); c.lineTo(340, lane); c.bezierCurveTo(390, lane, 380, track, 430, track); c.stroke();
  for (let i = 0; i < 5; i++) box(c, 150 + i * 38, 176, 32, 28, i === 2 ? 'rgba(25,211,197,.35)' : RUNOFF, 2);
  label(c, 'YOU', 242, 216, TEAL, 12);
  const blend = (x: number) => (x < 50 || x > 430 ? track : x < 140 ? track + (lane - track) * ease(x, 50, 140) : x > 340 ? lane - (lane - track) * ease(x, 340, 430) : lane);
  const stopX = 242, inX = -30 + (stopX + 30) * ease(u, 0, 0.4) ** 1, outX = stopX + (520 - stopX) * ease(u, 0.66, 1);
  const x = u < 0.4 ? inX : u < 0.66 ? stopX : outX, dip = u >= 0.4 && u < 0.66 ? ease(u, 0.4, 0.45) - ease(u, 0.61, 0.66) : 0, y = blend(x) + dip * 40;
  const nx = x + 6, a = u >= 0.4 && u < 0.66 ? 0 : Math.atan2(blend(nx) - blend(x), 6);
  topCar(c, x, y, a, AMBER, 0.95);
  const fixed = u > 0.55;
  c.beginPath(); c.arc(x - 8, y - 9, 5, 0, 7); c.fillStyle = fixed ? '#6fe09a' : RED; c.fill(); c.lineWidth = 1.5; c.strokeStyle = INK; c.stroke();
  key(c, 'B', 34, 190, u < 0.12, 34);
  label(c, u < 0.2 ? 'Press B: the car takes the next pit entry' : u < 0.4 ? 'It drives itself in' : u < 0.66 ? 'Repairs: more damage, longer stop' : 'Back out to race', 240, 250, CREAM, 15);
}

/** Top view: a car runs wide past the white line; warning, final warning, malus. */
function limits(c: Ctx, t: number) {
  const cycle = Math.floor(t / 4) % 3, u = (t % 4) / 4;
  box(c, -10, 40, 500, 170, RUNOFF, 0, 0); box(c, -10, 100, 500, 110, ROAD, 0, 0);
  c.strokeStyle = CREAM; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 100); c.lineTo(480, 100); c.stroke();
  const off = ease(u, 0.15, 0.4) - ease(u, 0.6, 0.85), x = -30 + u * 540, y = 140 - off * 68;
  const slope = (6 * (ease(u + 0.01, 0.15, 0.4) - ease(u + 0.01, 0.6, 0.85) - off)) / 5.4;
  topCar(c, x, y, -Math.atan2(slope * 68, 6), AMBER);
  if (u > 0.45) label(c, ['TRACK LIMITS: WARNING', 'TRACK LIMITS: FINAL WARNING', 'PENALTY: LESS POWER FOR 5 s'][cycle], 240, 236, cycle === 2 ? RED : AMBER, 17);
  label(c, 'The white line is the limit', 240, 20, CREAM, 14);
}

const DRAW: Record<AnimId, (c: Ctx, t: number) => void> = { drive, ride, pit, limits };
/** the moment shown when motion is reduced */
export const STILL: Record<AnimId, number> = { drive: 3.2, ride: 7.5, pit: 4.2, limits: 10.4 };
export function drawAnim(c: Ctx, id: AnimId, t: number) {
  const s = c.canvas.width / ANIM_W; c.setTransform(s, 0, 0, s, 0, 0);
  c.fillStyle = GROUND; c.fillRect(0, 0, ANIM_W, ANIM_H);
  DRAW[id](c, t);
}
