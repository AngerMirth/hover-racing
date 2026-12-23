/**
 * The opening of a career, staged inside a real race on the country road (race/bush.ts):
 *   the race is found already under way and held still, the camera finds the player's car, the controls are shown, and the world moves again;
 *   the rival stays with the player however they drive; at the last bend the rival throws everything at them, misses and crashes out;
 *   words are had, and an old man from the fence makes an offer.
 * race.ts runs the race and draws it; this file says where the cars start, how fast time runs, what the rival may do, and takes the camera when it wants it.
 */
import * as THREE from 'three';
import { PRESETS, clone } from '../core/build.ts';
import type { CarBuild, DriverProfile } from '../core/types.ts';
import type { FieldCar, makeField } from '../core/field.ts';
import { bushCrash, bushMarks } from '../race/bush.ts';
import { type CarState, type Commands, wrapAngle } from '../race/sim.ts';
import { elevAt, project, sampleAt } from '../race/track.ts';
import { createPerson, type Person } from '../art/person.ts';
import { frameOf, type AvatarLook } from '../art/people.ts';
import { advancePhase } from '../art/gait.ts';
import { ANKLE_Y, ANKLE_Z, STAND_HIP } from '../art/pose.ts';
import type { RaceScript, Stage } from './race.ts';
import { prefs } from './prefs.ts';

export interface Cast { name: string; look: AvatarLook }
export interface StoryDeps {
  player: Cast; rival: Cast; owner: AvatarLook;
  /** testing: go straight to the crash cut-scene */
  fromCrash?: boolean;
  /** the #race element: the story's cards and captions are laid over it */
  root: HTMLElement;
  /** the story is over (or was skipped) */
  done(): void;
}

const RIVAL = 'story-rival';
/** the cars of the opening: bargain-basement, but the player's is well looked after */
function cheap(base: number, livery: string, number: number): CarBuild {
  const b = clone(PRESETS[base].build); b.livery = livery; b.number = number; b.finish = 'feeder'; b.upkeep = 'full'; b.decals = [];
  b.grades = { chassis: 'club', e0: 'club', e1: 'club', control: 'club', emitter: 'club' };
  return b;
}
export function storyField(playerId: string, playerName: string, rivalName: string): { field: ReturnType<typeof makeField>; driver: DriverProfile } {
  const who = (id: string, name: string, pace: number): DriverProfile => ({ id, name, pace, consistency: 0.85, racecraft: 0.7, persona: { aggression: 0.25, discipline: 0.9 } });
  const me = who(playerId, playerName, 0.8);
  const list: FieldCar[] = [
    { driver: me, approach: 'balanced', name: 'You', entry: { teamId: 'player-team', driverId: playerId, build: cheap(0, 'marigold', 47) } },
    { driver: who(RIVAL, rivalName, 0.85), approach: 'defensive', name: 'Rival', entry: { teamId: 'story-1', driverId: RIVAL, build: cheap(0, 'nightjar', 13) } },
    ...([['Deano Pratt', 'verdant', 8, 4], ['Shaz Oduya', 'cobalt', 21, 0], ['Old Merv', 'slate', 62, 4]] as const).map(([name, livery, n, base], i): FieldCar => ({ driver: who(`story-${i + 2}`, name, 0.45), approach: 'defensive', name: 'Local', entry: { teamId: `story-${i + 2}`, driverId: `story-${i + 2}`, build: cheap(base, livery, n) } })),
  ];
  return { driver: me, field: { entry: { cars: list.map((f) => f.entry), drivers: list.map((f) => f.driver), relations: [] }, field: list } };
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ease = (u: number) => { const x = clamp(u, 0, 1); return x * x * (3 - 2 * x); };
/** one smooth curve through (distance, value) keys: it levels off only where it turns back, so a car following it never stops and starts */
const through = (keys: [number, number][], x: number) => {
  const n = keys.length;
  if (x <= keys[0][0]) return keys[0][1];
  if (x >= keys[n - 1][0]) return keys[n - 1][1];
  const slope = (i: number) => { if (i <= 0 || i >= n - 1) return 0; const a = (keys[i][1] - keys[i - 1][1]) / (keys[i][0] - keys[i - 1][0]), b = (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  let i = 1; while (x > keys[i][0]) i++;
  const [x0, y0] = keys[i - 1], [x1, y1] = keys[i], h = x1 - x0, u = (x - x0) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * y0 + (u3 - 2 * u2 + u) * h * slope(i - 1) + (-2 * u3 + 3 * u2) * y1 + (u3 - u2) * h * slope(i);
};
type V = THREE.Vector3;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const KEYS: [string, string, string][] = [['KeyW', 'W', 'Hold to go'], ['KeyS', 'S', 'Brake. Hold it to reverse'], ['KeyA', 'A', 'Steer left'], ['KeyD', 'D', 'Steer right']];
const SWEEP = 6, RAMP = 2.6;

type Phase = 'load' | 'sweep' | 'keys' | 'drive' | 'cut' | 'aftermath' | 'owner' | 'end';

export function createStory(o: StoryDeps): RaceScript & { skip(): void; jump(toBend: number): void } {
  let stage: Stage, phase: Phase = 'load', pt = 0 /* real seconds in this phase */, ran = 0 /* race seconds since the world moved again */, over = false;
  let m: ReturnType<typeof bushMarks>, crash: ReturnType<typeof bushCrash>, L = 0, ri = 1, pi = 0;
  let car: CarState, rival: CarState;
  const first = (n: string) => n.trim().split(/\s+/)[0] || n;

  // ---- what is laid over the picture
  const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const layer = mk('div'); layer.id = 'story';
  const bars = mk('div', 'st-bars'), fade = mk('div', 'st-fade'), skip = mk('button', 'st-skip', 'Skip intro');
  const keys = mk('div', 'st-keys'), say = mk('p', 'st-say'), board = mk('div', 'st-board'), go = mk('button', 'primary st-go', "Let's race");
  const caps = new Map<string, HTMLElement>();
  for (const [code, label] of KEYS) { const k = mk('kbd', 'st-key', label); k.dataset.code = code; k.style.gridArea = label.toLowerCase(); caps.set(code, k); board.append(k); }
  keys.append(board, say, go);
  const talk = mk('div', 'st-talk'), who = mk('b'), line = mk('p'), more = mk('button', 'primary', 'Next');
  talk.append(who, line, more);
  layer.append(bars, fade, keys, talk, skip);
  keys.hidden = talk.hidden = true;
  o.root.append(layer); o.root.classList.add('story', 'cine');
  const cine = (on: boolean) => { o.root.classList.toggle('cine', on); };
  const bar = (on: boolean) => bars.classList.toggle('on', on);
  const black = (on: boolean) => fade.classList.toggle('on', on);

  // ---- talking: one line at a time
  let lines: { who: string; text: string; button?: string; act?: () => void }[] = [], lineAt = 0, after: () => void = () => {};
  function showLine() {
    const l = lines[lineAt]; talk.hidden = false; who.textContent = l.who; line.textContent = l.text; more.textContent = l.button ?? 'Next'; l.act?.(); more.focus({ preventScroll: true });
  }
  function speak(list: typeof lines, then: () => void) { lines = list; lineAt = 0; after = then; showLine(); }
  more.onclick = () => { if (talk.hidden) return; if (++lineAt < lines.length) showLine(); else { talk.hidden = true; after(); } };

  // ---- keys
  let taught = 0;
  const startDriving = () => {
    if (phase !== 'keys') return;
    phase = 'drive'; pt = 0; keys.hidden = true; cine(false); bar(false); (document.activeElement as HTMLElement | null)?.blur(); stage.audio?.setMuted(!prefs.sound); stage.say('GO!', 1.6);
  };
  go.onclick = startDriving;
  const down = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if (phase === 'keys') { caps.get(e.code)?.classList.add('held'); if (e.code === 'Enter') { e.preventDefault(); startDriving(); } }
  };
  const up = (e: KeyboardEvent) => caps.get(e.code)?.classList.remove('held');
  addEventListener('keydown', down); addEventListener('keyup', up);
  const finishUp = () => { if (over) return; over = true; o.done(); };
  skip.onclick = finishUp;

  // ---- placing cars by hand
  /** the road `toGo` metres before the finish line, smoothly between its samples: the spot `lat` metres left of the middle, and which way it runs there */
  function road(toGo: number, lat: number) {
    const t = stage.track, s = (((-toGo) % L) + L) % L, n = t.samples.length, f = s / t.step, i = Math.floor(f) % n, u = f - Math.floor(f), p = t.samples[i], q = t.samples[(i + 1) % n];
    const tx = p.tx + (q.tx - p.tx) * u, tz = p.tz + (q.tz - p.tz) * u, len = Math.hypot(tx, tz) || 1, x = p.x + (q.x - p.x) * u, z = p.z + (q.z - p.z) * u;
    return { s, x: x + (tz / len) * lat, z: z - (tx / len) * lat, heading: Math.atan2(tx, tz) };
  }
  /** puts a car on the road, doing `v` m/s; `turn` is how far its nose is off the road's direction (to the left) */
  function place(c: CarState, toGo: number, lat: number, v: number, turn = 0) {
    const a = road(toGo, lat);
    set(c, a.x, a.z, a.heading + turn, v); c.s = a.s; c.lat = lat; c.progress = -toGo;
  }
  function set(c: CarState, x: number, z: number, heading: number, v: number) {
    const t = stage.track, at = project(t, x, z);
    c.x = x; c.z = z; c.heading = wrapAngle(heading); c.vx = Math.sin(heading) * v; c.vz = Math.cos(heading) * v; c.yawRate = 0;
    c.s = at.s; c.lat = at.lat; c.index = at.index; c.ground = elevAt(t, at.s); c.y = c.ground + 0.88; c.airborne = false; c.spinning = false; c.slide = 0; c.wrongWay = 0; c.compression = 0;
  }

  // ---- the people
  const people: { p: Person; phase: number; x: number; z: number; face: number; v: number }[] = [];
  function person(cast: AvatarLook) {
    const p = createPerson({ hair: cast.hair, gear: false });
    p.setBuild(frameOf(cast)); p.restyle({ hair: cast.hair, hairColour: cast.hairColour, beard: cast.beard, skin: cast.skin, iris: cast.iris }); p.recolour(cast.suit, cast.suitD); p.dress(cast.wear);
    p.group.visible = false; stage.view.scene.add(p.group); const me = { p, phase: 0, x: 0, z: 0, face: 0, v: 0 }; people.push(me); return me;
  }
  type Actor = ReturnType<typeof person>;
  /** walks an actor toward a spot; returns true when there */
  function walk(a: Actor, x: number, z: number, speed: number, dt: number) {
    const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz), step = Math.min(d, speed * dt);
    if (d < 0.05) { a.v = 0; return true; }
    a.x += (dx / d) * step; a.z += (dz / d) * step; a.v = speed; a.phase = advancePhase(a.phase, step, speed); a.face += wrapAngle(Math.atan2(dx, dz) - a.face) * Math.min(1, 8 * dt);
    return false;
  }
  function pose(a: Actor, t: number, dt: number, y: number, p: { armL?: string; armR?: string; mood?: 'focused' | 'pleased' | 'unimpressed'; look?: V | null; shake?: number; hip?: number; feet?: [V, V] } = {}) {
    a.p.group.position.set(a.x, y, a.z); a.p.group.rotation.y = a.face;
    const blink = (t * 0.31 + a.phase) % 1 < 0.04 ? 1 : 0;
    a.p.animate({ t, dt, seed: 3, speed: a.v, phase: a.phase, lean: 0, armL: { kind: (p.armL ?? 'rest') as 'rest' }, armR: { kind: (p.armR ?? 'rest') as 'rest' }, look: p.look ?? null, mood: p.mood ?? 'focused', blink, gesture: p.shake !== undefined ? { name: 'shake', p: p.shake } : null, hip: p.hip, feet: p.feet });
  }

  // ---- the crash, played out by hand
  // Everything here is worked out for the exact moment being drawn (never in fixed steps), so nothing shudders in slow motion.
  let cut = { t: 0, v0: 40, d: 0, lat0: 0, turn0: 0, rd: 0, rlat0: 0, rv: 55, rtoGo: 0, from: null as null | { x: number; z: number; h: number; s: number }, flown: 0, len: 1, end: 0 };
  let toBendAtCut = 0, shake = 0, hitAt = 0, slow = 1, wreckYaw = 0;
  const bendFromFinish = () => L - m.bendIn, bendLen = () => m.bendOut - m.bendIn;
  /** the wreck comes to rest side-on to the camera that will watch it (which looks back toward the finish) */
  function view() {
    const fin = sampleAt(stage.track, 0), back = v3(crash.rest.x - fin.x, 0, crash.rest.z - fin.z).normalize();
    return { fin, back, side: v3(back.z, 0, -back.x) };
  }
  function startCut() {
    phase = 'cut'; pt = 0; cine(true); bar(true);
    const v0 = clamp(Math.hypot(car.vx, car.vz), 28, 52);
    toBendAtCut = -car.progress - bendFromFinish();
    const lat0 = clamp(car.lat, -5, 5), a = road(-car.progress, lat0);
    cut = { t: 0, v0, d: 0, lat0, turn0: clamp(wrapAngle(car.heading - a.heading), -0.4, 0.4), rd: 0, rlat0: clamp(lat0 + 1.2 * crash.outside, -6, 6), rv: Math.max(54, v0 + 14), rtoGo: -car.progress + 22, from: null, flown: 0, len: 1, end: 0 };
    const { back } = view(), along = Math.atan2(crash.tx, crash.tz), a1 = Math.atan2(back.x, back.z) + Math.PI / 2, a2 = a1 - Math.PI;
    wreckYaw = Math.abs(wrapAngle(a1 - along)) < Math.abs(wrapAngle(a2 - along)) ? a1 : a2;
    // the rival is put just behind: this is a cut, so nothing is seen to jump
    moveCars(0);
    for (let i = 0; i < stage.race.cars.length; i++) if (i !== pi && i !== ri) place(stage.race.cars[i], -car.progress + 160 + i * 25, i % 2 ? 2 : -2, 30);
  }
  /** where the player's car is, left of the middle, for a distance `x` past the turn-in (negative before it) */
  const playerLat = (x: number) => through([[-toBendAtCut, cut.lat0], [-32, 3 * crash.outside], [-8, 2.7 * crash.outside], [bendLen() * 0.55, -4.6 * crash.outside], [bendLen() + 50, -0.5 * crash.outside], [bendLen() + 120, -3.5]], x);
  /** the angle a car's nose makes with the road when it follows `lat(x)` */
  const lean = (lat: (x: number) => number, x: number) => Math.atan((lat(x + 1.5) - lat(x - 1.5)) / 3);
  function drivePlayer(dt: number) {
    const toGo0 = toBendAtCut + bendFromFinish(), toGo = toGo0 - cut.d;
    let v = cut.v0 + (44 - cut.v0) * ease(cut.t / 1.2);
    if (toGo < 0) v = Math.min(v, Math.sqrt(2 * 16 * Math.max(0, 74 + toGo))); // over the line, ease off and pull up
    cut.d += v * dt;
    const x = cut.d - toBendAtCut, turn = v > 1 ? lean(playerLat, x) + cut.turn0 * Math.exp(-6 * cut.t) : lean(playerLat, x);
    place(car, toGo0 - cut.d, playerLat(x), v, turn);
    car.steer = clamp((lean(playerLat, x + 5) - turn) * 5 + (x > -8 && x < bendLen() ? -crash.outside * 0.4 : 0), -1, 1); car.throttle = toGo < 0 ? -0.2 : 1;
  }
  function driveRival(dt: number) {
    if (phase !== 'cut') { wreckPose(); return; }
    const lat = (u: number) => through([[-90, cut.rlat0], [-8, playerLat(-8) + 0.8 * crash.outside]], u);
    if (!cut.from) {
      cut.rtoGo -= cut.rv * dt;
      const u = bendFromFinish() - cut.rtoGo; // past the turn-in when positive
      place(rival, cut.rtoGo, lat(u), cut.rv, lean(lat, u));
      rival.steer = 0; rival.throttle = 1;
      if (u >= -9) { cut.from = { x: rival.x, z: rival.z, h: rival.heading, s: rival.progress }; cut.len = Math.hypot(crash.rest.x - rival.x, crash.rest.z - rival.z); }
      return;
    }
    cut.flown = Math.min(cut.len, cut.flown + cut.rv * dt);
    const u = cut.flown / cut.len, f = cut.from, cx = f.x + Math.sin(f.h) * cut.len * 0.45, cz = f.z + Math.cos(f.h) * cut.len * 0.45;
    const q = (a: number, b: number, d: number) => (1 - u) * (1 - u) * a + 2 * (1 - u) * u * b + u * u * d;
    const way = (w: number) => Math.atan2((1 - w) * (cx - f.x) + w * (crash.rest.x - cx), (1 - w) * (cz - f.z) + w * (crash.rest.z - cz));
    // still trying to turn in as it goes: the nose stays pointed into the bend while the car carries straight on, and swings round to where it ends up
    cut.end = wrapAngle(wreckYaw - way(1));
    set(rival, q(f.x, cx, crash.rest.x), q(f.z, cz, crash.rest.z), way(u) + cut.end * ease((u - 0.25) / 0.75), cut.rv);
    rival.steer = -crash.outside; rival.throttle = -1; rival.slide = 0.9; rival.progress = f.s + cut.flown;
    if (Math.random() < dt * 40) stage.view.dust(rival.x, 0.2, rival.z, rival.vx * 0.3, rival.vz * 0.3, 2, u > 0.3 ? 0 : 1);
    if (u >= 1) impact();
  }
  function wreckPose() {
    // it drops off its cushion and rocks to a stop
    const k = hitAt, rock = Math.exp(-6 * k) * Math.sin(17 * k);
    set(rival, crash.rest.x, crash.rest.z, wreckYaw + 0.12 * rock, 0); rival.y = rival.ground + 0.42 + 0.46 * (1 - ease(k / 0.3)) + 0.12 * rock; rival.throttle = 0; rival.power = 0; rival.steer = -crash.outside;
  }
  function moveCars(dt: number) {
    cut.t += dt; if (phase === 'aftermath') hitAt += dt;
    drivePlayer(dt); driveRival(dt);
    for (let i = 0; i < stage.race.cars.length; i++) if (i !== pi && i !== ri) { const c = stage.race.cars[i]; place(c, -c.progress - 30 * dt, c.lat, 30); }
    stage.race.time += dt;
  }
  function impact() {
    shake = 0.45; phase = 'aftermath'; pt = 0; hitAt = 0; wreckPose();
    const v = stage.view; v.country?.smash();
    for (let i = 0; i < 4; i++) v.burst(crash.rest.x + (Math.random() - 0.5) * 3, 0.6 + Math.random(), crash.rest.z + (Math.random() - 0.5) * 3, crash.tx * 14, crash.tz * 14, 40);
    v.dust(crash.rest.x, 0.3, crash.rest.z, crash.tx * 6, crash.tz * 6, 40, 0);
    const d = rival.dmg; for (const k of Object.keys(d.aero) as (keyof typeof d.aero)[]) d.aero[k] = 0; d.em = d.em.map((h, i) => (i % 2 ? 0 : Math.min(h, 0.3))); d.ctl = 0;
    stage.refit(ri);
    stage.audio?.impact('wall', 26, 1); setTimeout(() => stage.audio?.impact('car', 14, 0.7), 140);
  }

  // ---- the rival gets out, over the side of the cockpit
  /** where in the car the driver sits */
  const SEAT_Z = -0.03;
  /** the climb, in metres: [seconds, hips (out from the seat, height), leading foot (out, height of the sole), other foot (out, height)] */
  const CLIMB = [
    [0.0, 0.0, 0.45, 0.3, 0.4, 0.25, 0.4], // in the seat
    [0.9, 0.0, 1.28, 0.12, 0.4, -0.08, 0.4], // pushed up, standing in the cockpit
    [1.35, 0.12, 1.3, 0.5, 1.15, -0.02, 0.4], // a leg swings up over the side
    [1.75, 0.55, 1.42, 0.92, 0.6, 0.12, 0.6], // and is planted on the side pod
    [2.15, 0.8, 1.48, 0.95, 0.6, 0.5, 1.12], // the other follows it over
    [2.45, 0.9, 1.32, 0.95, 0.6, 0.92, 0.6],
    [2.72, 1.32, 1.38, 1.6, 0.4, 1.3, 0.5], // a hop down
    [3.0, 1.55, STAND_HIP - 0.2, 1.53, 0.0, 1.53, 0.0], // the knees take it
    [3.4, 1.55, STAND_HIP, 1.51, 0.0, 1.51, 0.0], // standing: the same stance as the ordinary pose, so it hands over unseen
  ];
  let exit: null | { seat: V; out: V; stand: V } = null;
  function climbOut(dt: number, u: number, eye: V) {
    const a = rivalA;
    if (!exit) {
      // the side of the car the camera can see
      const h = rival.heading, fwd = v3(Math.sin(h), 0, Math.cos(h)), left = v3(Math.cos(h), 0, -Math.sin(h)), r = v3(rival.x, 0, rival.z), sgn = left.dot(eye.clone().sub(r)) >= 0 ? 1 : -1;
      const seat = r.clone().addScaledVector(fwd, SEAT_Z), out = left.multiplyScalar(sgn);
      exit = { seat, out, stand: seat.clone().addScaledVector(out, 2.2).addScaledVector(fwd, 0.4) };
      stage.unseat(ri); a.p.group.visible = true; a.face = h; a.x = seat.x; a.z = seat.z;
    }
    const { seat, out, stand } = exit, outward = Math.atan2(out.x, out.z);
    const end = CLIMB[CLIMB.length - 1][0];
    a.v = 0;
    if (u < end) {
      const key = (i: number) => through(CLIMB.map((k) => [k[0], k[i]] as [number, number]), u);
      const size = a.p.size, d = key(1), foot = (side: number, at: number, h: number) => v3(side * 0.105, h / size + ANKLE_Y, (at - d) / size + ANKLE_Z);
      a.x = seat.x + out.x * d; a.z = seat.z + out.z * d;
      a.face = rival.heading + wrapAngle(outward - rival.heading) * ease((u - 0.35) / 0.7); // turns in the seat to face the side
      // the leg on the side they are turning toward goes first
      const lead = wrapAngle(outward - rival.heading) > 0 ? 1 : -1, A = foot(lead, key(3), key(4)), B = foot(-lead, key(5), key(6));
      const arm = u < 1.25 ? 'bar' : u > 2.4 && u < 3.0 ? 'sprawl' : 'rest';
      pose(a, clockT, dt, 0, { armL: arm, armR: arm, mood: 'unimpressed', hip: key(2) / size, feet: lead < 0 ? [A, B] : [B, A] });
      return;
    }
    walk(a, stand.x, stand.z, 1.3, dt);
    const { fin } = view(), at = u < 5.5 ? v3(fin.x, 0, fin.z) : eye;
    if (u >= 3.9) { a.v = 0; a.face += wrapAngle(Math.atan2(at.x - a.x, at.z - a.z) - a.face) * Math.min(1, 4 * dt); }
    pose(a, clockT, dt, 0, u < 3.9 ? { mood: 'unimpressed' } : u < 5.5 ? { armL: 'headhand', armR: 'headhand', mood: 'unimpressed' } : { armL: 'hip', armR: 'rest', mood: 'unimpressed', look: eye.clone(), shake: (u % 1.6) / 1.6 });
  }

  // ---- the words
  function rivalWords() {
    const name = o.rival.name, me = first(o.player.name);
    speak([
      { who: name, text: 'You turned in on me! You saw me coming and you shut the door!' },
      { who: name, text: 'That was MY race. Look at it. Look what you\u2019ve done to my car!' },
      { who: name, text: `Enjoy it, ${me}. Wherever you go from here, I\u2019ll be there. You and me are never finished.` },
    ], () => { black(true); setTimeout(startOwner, 1300); });
  }
  let driverA: Actor, owner: Actor, rivalA: Actor, ownerSpot = v3(), ownerCam = v3(), ownerAim = v3();
  function startOwner() {
    if (over) return;
    phase = 'owner'; pt = 0; bar(true); cine(true);
    // the player's car pulled up past the line; its driver beside it; the old man walks over from the fence
    const t = stage.track, toGo = -70, lat = -3.2; place(car, toGo, lat, 0); car.throttle = 0; car.power = 0; car.steer = 0;
    for (let i = 0; i < stage.race.cars.length; i++) if (i !== pi && i !== ri) place(stage.race.cars[i], 600 + i * 30, 0, 0);
    const a = sampleAt(t, car.s), fwd = v3(a.tx, 0, a.tz), left = v3(a.tz, 0, -a.tx), base = v3(car.x, 0, car.z);
    const at = (f: number, l: number) => base.clone().addScaledVector(fwd, f).addScaledVector(left, l);
    const me = at(-0.4, 2.5), start = at(5.5, 7.6); ownerSpot = at(1.0, 3.3);
    driverA.x = me.x; driverA.z = me.z; driverA.face = Math.atan2(start.x - me.x, start.z - me.z); driverA.v = 0; driverA.p.group.visible = true;
    owner.x = start.x; owner.z = start.z; owner.face = Math.atan2(me.x - start.x, me.z - start.z); owner.p.group.visible = true;
    if (rivalA) rivalA.p.group.visible = false;
    ownerCam = at(-4.0, 6.4).setY(1.85); ownerAim = at(0.5, 2.6).setY(0.85);
    black(false); skip.textContent = 'Skip';
  }
  let offered = false;
  function offer() {
    offered = true;
    speak([
      { who: 'Old man from the fence', text: 'Don\u2019t mind them. You took your line, and you took it well.' },
      { who: 'Old man from the fence', text: 'Tidiest old heap I\u2019ve seen in years, too. Somebody\u2019s been looking after that car.' },
      { who: 'Old man from the fence', text: 'I run a race team. Not what it was. I need a driver.', button: 'Shake on it' },
    ], () => { phase = 'end'; pt = 0; black(true); setTimeout(finishUp, 1400); });
  }

  // ---- the cameras
  const eye = v3(), aim = v3();
  const shoot = (from: V, to: V, fov: number) => { const cam = stage.camera; cam.position.copy(from); if (shake > 0.005) cam.position.add(v3(Math.sin(clockT * 34) * shake * 0.5, Math.sin(clockT * 47 + 1) * shake * 0.5, Math.sin(clockT * 29 + 2) * shake * 0.3)); cam.lookAt(to); cam.fov = cam.aspect < 1 ? fov * 1.3 : fov; cam.updateProjectionMatrix(); };
  /** the camera starts high over the field, comes round, and settles exactly where the chase camera sits */
  function sweep(rig: number[], fov: number, u: number) {
    const [px, py, pz, lx, ly, lz, x, y, z] = rig, e = ease(ease(u) * 0.5 + u * 0.5), cy = y + 1.2;
    const dx = px - x, dy = py - cy, dz = pz - z, r = Math.hypot(dx, dy, dz), az = Math.atan2(dx, dz), el = Math.asin(dy / r);
    const R = r + (95 - r) * Math.pow(1 - e, 1.6), A = az + 2.5 * (1 - e), E = el + (0.46 - el) * (1 - e * e);
    eye.set(x + R * Math.cos(E) * Math.sin(A), cy + R * Math.sin(E), z + R * Math.cos(E) * Math.cos(A));
    // at first it takes in the whole field and the country beyond; then it finds the player's car
    const fx = x - Math.sin(az) * 26, fz = z - Math.cos(az) * 26, k = ease(u * 1.25);
    aim.set(fx + (lx - fx) * k, cy + (ly - cy) * k, fz + (lz - fz) * k);
    shoot(eye, aim, 40 + (fov - 40) * e);
  }

  let clockT = 0;
  return {
    setup(s: Stage) {
      stage = s; L = s.track.length; m = bushMarks(s.track); crash = bushCrash(s.track, m); pi = s.player; ri = s.race.cars.findIndex((c) => c.id === RIVAL);
      car = s.race.cars[pi]; rival = s.race.cars[ri];
      s.race.exhibition = true; s.race.countdown = 0; s.race.time = 240; // well into the race
      const run = m.run;
      place(car, run, -2.8, 42); car.lap = 1; car.power = 0.9; car.throttle = 1;
      place(rival, run - 3.6, 2.9, 42); rival.lap = 1; rival.power = 0.9; rival.throttle = 1;
      let n = 0;
      for (let i = 0; i < s.race.cars.length; i++) if (i !== pi && i !== ri) { const c = s.race.cars[i]; place(c, run + [34, 49, 74][n], [-2.5, 3.2, -0.5][n], 38); c.lap = 1; c.power = 0.7; c.throttle = 1; n++; }
      // grit hanging in the air behind every car: the moment is caught mid-flight
      for (const c of s.race.cars) for (let k = 0; k < 5; k++) s.view.dust(c.x - Math.sin(c.heading) * (2.5 + k * 1.6), 0.25, c.z - Math.cos(c.heading) * (2.5 + k * 1.6), c.vx, c.vz, 2, 0);
      s.view.tick(0.28);
      driverA = person(o.player.look); owner = person(o.owner); rivalA = person(o.rival.look);
    },

    clock(dt: number, ready: boolean) {
      clockT += dt;
      if (phase === 'load') {
        if (ready && o.fromCrash) { // testing: straight to the crash
          phase = 'drive'; keys.hidden = true; const toGo = bendFromFinish() + 75; place(car, toGo, 0, 46); place(rival, toGo + 9, 2.8, 46); startCut();
        } else if (ready) { phase = 'sweep'; pt = 0; bar(true); stage.audio?.setMuted(true); }
        return 0;
      }
      pt += dt; shake *= Math.exp(-4 * dt);
      if (phase === 'sweep') { if (pt >= SWEEP) { phase = 'keys'; pt = 0; keys.hidden = false; go.focus({ preventScroll: true }); } return 0; }
      if (phase === 'keys') {
        const i = Math.floor(pt / 1.5) % KEYS.length; taught = Math.max(taught, Math.floor(pt / 1.5));
        KEYS.forEach(([code], k) => caps.get(code)!.classList.toggle('on', k === i));
        const text = `${KEYS[i][1]}  \u00B7  ${KEYS[i][2]}`; if (say.textContent !== text) say.textContent = text;
        go.classList.toggle('ready', taught >= KEYS.length - 1);
        return 0;
      }
      if (phase === 'drive') { const s = dt * (0.08 + 0.92 * ease(pt / RAMP)); ran += s; return s; }
      if (phase === 'cut' || phase === 'aftermath') { // slow as the lunge comes, slower as it misses, back to full speed after; always eased, never switched
        const want = phase === 'aftermath' ? (pt < 0.3 ? 0.35 : 1) : cut.from ? 0.32 : 0.65;
        slow += (want - slow) * (1 - Math.exp(-5 * dt)); return dt * slow;
      }
      return dt;
    },

    command(cmds: Commands[]) {
      if (phase !== 'drive') return;
      const bendFromFinish = L - m.bendIn, toBend = -car.progress - bendFromFinish;
      if (toBend <= 72) { startCut(); return; }
      // the rival stays with the player: a little ahead, a little behind, and tucked in behind as the last bend comes
      const v = Math.hypot(car.vx, car.vz), gap = rival.progress - car.progress, goal = toBend < 420 ? -9 : 1.5 + 5.5 * Math.sin(ran * 0.4), err = gap - goal, k = rival.stats;
      const b = clamp(-err * 0.028, 0, 0.9);
      rival.eff = b ? { ...k, thrust: k.thrust * (1 + b), topSpeed: k.topSpeed * (1 + 0.45 * b), grip: k.grip * (1 + 0.5 * b), brake: k.brake * (1 + 0.6 * b) } : k;
      const slower = (i: number, to: number) => { const c = stage.race.cars[i], s = Math.hypot(c.vx, c.vz); if (s > to) cmds[i].throttle = Math.min(cmds[i].throttle, s > to + 3 ? -0.8 : 0); };
      if (err > 3) slower(ri, Math.max(0, v - Math.min(16, (err - 3) * 0.55)));
      if (gap < -70) { place(rival, -car.progress + 26, car.lat > 0 ? -3 : 3, Math.max(20, v)); }
      // the others are along for the scenery: they never get in among the two at the front
      for (let i = 0; i < stage.race.cars.length; i++) if (i !== pi && i !== ri) { const c = stage.race.cars[i], behind = car.progress - c.progress; if (behind < 30) slower(i, Math.max(0, v - 6)); if (behind > 260) place(c, -car.progress + 120 + i * 20, i % 2 ? 2.5 : -2.5, Math.max(15, v * 0.8)); }
    },

    holds: () => phase === 'cut' || phase === 'aftermath' || phase === 'owner' || phase === 'end',
    move(dt: number) { if (phase === 'cut' || phase === 'aftermath') moveCars(dt); },

    frame(dt: number, rig: number[], fov: number) {
      const t = stage.track, v = stage.view;
      if (phase === 'load') { sweep(rig, fov, 0); return; }
      if (phase === 'sweep') { sweep(rig, fov, pt / SWEEP); return; }
      if (phase === 'cut' && !cut.from) { // alongside the road, ahead of the pair, watching the rival close
        const a = road(-car.progress - 9, car.lat * 0.3 - 5.6 * crash.outside);
        eye.set(a.x, 1.5, a.z); aim.set((car.x + rival.x) / 2, 0.8, (car.z + rival.z) / 2); shoot(eye, aim, 42); return;
      }
      if (phase === 'cut') { // from the inside of the bend: the player turns away, the rival does not
        const p = crash.off(16, -8.4); eye.set(p.x, 2.7, p.z); aim.set(rival.x, 0.8, rival.z); shoot(eye, aim, 50); return;
      }
      if (phase === 'aftermath') {
        const r = v3(crash.rest.x, 0, crash.rest.z), { back, side } = view();
        if (pt < 0.5) { const p = crash.off(16, -8.4); eye.set(p.x, 2.7, p.z); aim.copy(r).setY(0.8); shoot(eye, aim, 50 - pt * 12); return; }
        // behind the wreck, looking down the road to the finish: the player's car crosses the line back there while the rival climbs out.
        // A long lens from well back, so what happens at the line reads at a size worth looking at.
        const push = ease((pt - 0.5) / 7);
        eye.copy(r).addScaledVector(back, 19 - 3 * push).addScaledVector(side, 1.6 * crash.outside).setY(3.6 - 0.5 * push);
        aim.copy(r).addScaledVector(back, -6).addScaledVector(side, -0.4 * crash.outside).setY(0.6); shoot(eye, aim, 27);
        if (pt > 1.0) climbOut(dt, pt - 1.0, eye.clone());
        if (pt > 0.6 && Math.random() < dt * 7) v.dust(crash.rest.x + crash.tx * 1.5, 0.8, crash.rest.z + crash.tz * 1.5, 0, 0, 1, 2); // smoke off the wreck
        if (pt >= 6 && talk.hidden && !lines.length) rivalWords();
        return;
      }
      if (phase === 'owner' || phase === 'end') {
        const there = walk(owner, ownerSpot.x, ownerSpot.z, 1.15, dt);
        if (there) owner.face += wrapAngle(Math.atan2(driverA.x - owner.x, driverA.z - owner.z) - owner.face) * Math.min(1, 5 * dt);
        driverA.face += wrapAngle(Math.atan2(owner.x - driverA.x, owner.z - driverA.z) - driverA.face) * Math.min(1, 3 * dt);
        pose(owner, clockT, dt, 0, { armR: there ? 'hip' : 'rest', mood: 'focused', look: v3(driverA.x, 1.55, driverA.z) });
        pose(driverA, clockT, dt, 0, { mood: offered ? 'pleased' : 'focused', look: v3(owner.x, 1.55, owner.z) });
        eye.copy(ownerCam).lerp(ownerAim, 0.26 * ease(pt / 10)); shoot(eye, ownerAim, 36);
        if (there && pt > 1 && !offered) offer();
      }
    },

    lapline() { const toGo = Math.max(0, -car.progress), pos = stage.race.cars.filter((c) => c.progress > car.progress).length + 1; return `P${pos}/${stage.race.cars.length}  \u00B7  ${toGo >= 1000 ? `${(toGo / 1000).toFixed(1)} km` : `${Math.round(toGo / 10) * 10} m`} TO GO`; },

    dispose() {
      over = true; removeEventListener('keydown', down); removeEventListener('keyup', up); layer.remove(); o.root.classList.remove('story', 'cine');
      for (const a of people) a.p.group.removeFromParent();
    },
    skip: finishUp,
    /** test hook: put the two at the front `toBend` metres short of the last bend */
    jump(toBend: number) { if (phase !== 'drive') return; const toGo = L - m.bendIn + toBend; place(car, toGo, 0, 40); place(rival, toGo + 8, 3, 40); for (let i = 0; i < stage.race.cars.length; i++) if (i !== pi && i !== ri) place(stage.race.cars[i], toGo + 60 + i * 10, i % 2 ? 2 : -2, 30); },
  };
}
