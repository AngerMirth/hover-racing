import { ENGINE_LOOKS } from '../art/carshapes.ts';
import * as THREE from 'three';
import { startChase, stepChase } from './chase.ts';
import { attachFade, type FadeState } from '../art/toon.ts';
import type { Approach, CarBuild, DriverProfile, RideHeight } from '../core/types.ts';
import { buildCar, damageSig, type CarModel } from '../art/car.ts';
import { makeField } from '../core/field.ts';
import { LIVERIES } from '../core/build.ts';
import { type Layout, type Track, createTrack, groundHeight, halfAt, roughness, sampleAt } from '../race/track.ts';
import { KESTREL } from '../race/kestrel.ts';
import { MIN_CLEARANCE, STEP, createRace, setRide, step, wrapAngle, type CarState, type Commands , type RaceState } from '../race/sim.ts';
import { createAi } from '../race/ai.ts';
import { ahead, pitApproach, pitGeo, pitPilot, zoneD, boxS } from '../race/pit.ts';
import { bakeFarShadow } from '../race/farshadow.ts';
import { createSpeedBlur } from '../art/speedblur.ts';
import { createAnimeFx } from '../art/anime.ts';
import { SUN, SHADOW_DIST, SHADOW_HALF, SHADOW_MAP, buildTrackScene } from '../race/view.ts';
import { standsNear } from './ambience.ts';
import { carSound, createAudio, EARSHOT, engineVoice, type RivalSound } from './audio.ts';
import { EMITTER_MODELS, ENGINE_MODELS } from '../core/models.ts';
import { type Damage, describe, rebuildCost, repairPlan } from '../race/damage.ts';
import { money } from '../core/parts.ts';
import { paintPrefs, prefs, setPref } from './prefs.ts';
import { createDoll } from './dmgdoll.ts';

const FIELD = 20, GRID_SLOT = 11;
/** Detail tiers: every car is inked at every distance (the distant stand-ins have their own hull). `quality` steps down on slow machines (frame rate under ~30 for 1.5 s):
 *  0 = ink everywhere, 1 = ink within 45 m, 2 = no ink, 3+ = also a shorter full-model range. */
const quality = { near: 60, step: 0, slow: 0 }, inkRange = () => (quality.step === 0 ? Infinity : quality.step === 1 ? 45 : 0);
/** Render resolution: supersampled while the machine is coping (clean ink lines), native-or-1.5 once the quality tier has stepped down. */
/** The comic impact graphics (starbursts, glint sparks, cartoon puffs) are built but switched off: the user found them too much (2026-12-11). Anime mode keeps the normal collision effects. */
const ANIME_IMPACTS = false;
/** The frame-rate readout is shown unless switched off (one preference for every screen). */
export const fpsPref = () => { try { return localStorage.getItem('hover.fps') !== '0'; } catch { return true; } };
export const setFpsPref = (v: boolean) => { try { localStorage.setItem('hover.fps', v ? '1' : '0'); } catch { /* optional */ } };
export const renderScale = () => (quality.step === 0 ? Math.min(2, Math.max(devicePixelRatio, 1.5)) : Math.min(devicePixelRatio, 1.5));
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** A staged race (the opening): the script places the cars, decides how fast time runs, can take the wheel of any car and can take the camera. */
export interface Stage { race: RaceState; player: number; track: Track; view: ReturnType<typeof buildTrackScene>; camera: THREE.PerspectiveCamera; audio: ReturnType<typeof createAudio>; say(text: string, secs?: number): void; /** shows damage on a car's model at once */ refit(i: number): void; /** the driver has got out: their helmet goes from the cockpit */ unseat(i: number): void; /** lean a car over (nose down is positive) on top of whatever the road makes it do */ tilt(i: number, pitch: number, roll: number): void; /** how a car is built */ cars(i: number): CarBuild; /** a second model of a car, damaged and with nobody in it, built ahead of time and hidden until `swap` */ spare(i: number, dmg: Damage): CarModel; /** put the spare in the car's place: instant, so nothing stutters */ swap(i: number): void; /** a comic impact burst at a point in the world */ hit(x: number, y: number, z: number, size: number): void; /** the car's model, for effects the script adds to it */ model(i: number): CarModel }
export interface RaceScript {
  /** once, when the race has been built: place the cars */
  setup(stage: Stage): void;
  /** seconds of race time to pass in a frame that took `dt` (0 = frozen). `ready` is false until the scene has finished loading. */
  clock(dt: number, ready: boolean): number;
  /** may change the cars' commands before a step */
  command(cmds: Commands[]): void;
  /** true while the script is moving the cars itself (the simulation is not run) */
  holds(): boolean;
  /** while it holds: put the cars where they are `dt` seconds of race time on */
  move(dt: number): void;
  /** after the chase camera has been worked out; `rig` is [camera xyz, target xyz, car xyz, ground]. May move the camera. */
  frame(dt: number, rig: number[], fov: number): void;
  /** the line at the top of the screen */
  lapline(): string;
  dispose(): void;
}

export interface RaceOptions { /** testing only: this driver is held near the player, ahead or behind */ duel?: string; story?: RaceScript; /** open with the short fly-by of the circuit before the lights (skippable) */ intro?: boolean; /** a pre-race card is up (shown by the caller at time `at`): hold the race under it */ card?: { at: number }; layout?: Layout; index?: number; laps?: number; seed?: number; field?: ReturnType<typeof makeField>; /** a championship round: the field is the season's persistent grid, the result is final and goes to `onRace` (which returns a line for the results panel) */ season?: { onRace(r: { order: string[]; dnf: string[]; repairs?: { cost: number; pits: number }; dmg?: Damage; sim?: RaceState }): string }; /** a qualifying lap: the field is the player's car alone, one flying lap from a rolling start; `onLap` gets the time (seconds) and returns a line for the results panel */ qualifying?: { onLap(time: number, repairs: number, dmg: Damage): string }; /** the quality tier changed (the render scale may need updating) */ onQuality?(): void; onResult?(r: { bestClean: number; build: CarBuild; track: Track }): void; renderer: THREE.WebGLRenderer; environment: THREE.Texture | null; build: CarBuild; driver: DriverProfile; ride: RideHeight; ai: boolean; approach: Approach; read(): { steer: number; throttle: number } }

/** Camera modes. Race Cam is the primary elevated view; Follow Cam is closer to a traditional racing view. */
const CAMS = {
  race: { label: 'Race Cam', pitch: 40, height: 19, fov: 48, portraitFov: 64, flatten: 7, bend: 0.14, spin: 0.2, drift: 1.4 },
  follow: { label: 'Follow Cam', pitch: 14, height: 4.4, fov: 62, portraitFov: 72, flatten: 2, bend: 0.08, spin: 0.14, drift: 1 },
} as const;
type CamMode = keyof typeof CAMS;

/** One race. Nothing about a race in progress is ever saved. */
export function startRace(o: RaceOptions) {
  const layout = o.layout ?? KESTREL, TRACK: Track = createTrack(layout), LAPS = o.laps ?? layout.laps ?? 4;
  const seed = o.seed ?? ((Date.now() & 0x7fffffff) || 1);
  const { entry, field } = o.field ?? makeField({ teamId: 'player-team', driverId: o.driver.id, build: o.build }, o.driver, seed, FIELD, GRID_SLOT, o.index ?? 0, layout.id);
  const race = createRace({ format: { kind: o.qualifying ? 'qualifying' : 'sprint', laps: o.qualifying ? 1 : LAPS, trackId: TRACK.id }, ...entry, seed }, TRACK);
  const N = race.cars.length, pi = race.cars.findIndex((c) => c.id === o.driver.id), car = race.cars[pi];
  if (o.story) car.adjustable = false; // the family's height control is not on this car yet
  else setRide(car, o.ride); // rivals are already on the height they committed to; only the player's team can change during the race
  const approaches = field.map((f) => f.approach), names = new Map(entry.drivers.map((d) => [d.id, d.name])), byId = new Map(race.cars.map((c) => [c.id, c]));
  const pilots = entry.drivers.map((d) => createAi(d));

  const built0 = performance.now(), view = buildTrackScene(TRACK, o.environment, o.qualifying || o.story ? [] : race.cars.map((c, i) => ({ bay: c.bay, number: entry.cars[i].build.number, player: i === pi }))), farBake = bakeFarShadow(o.renderer, view.scene, TRACK, SUN); // the fixed scenery's shadows for the whole circuit, baked before any car exists
  const models: { full: CarModel; proxy: CarModel["proxy"]; fs: FadeState; ps: FadeState; sig: string; body: boolean; fvis: boolean; pvis: boolean }[] = race.cars.map((c, i) => {
    const full = buildCar(entry.cars[i].build), proxy = full.proxy; view.scene.add(full.group, proxy.group); const fs: FadeState = { v: 1, dir: 1 }, ps: FadeState = { v: 0, dir: -1 }; attachFade(full.group, fs); attachFade(proxy.group, ps); return { full, proxy, fs, ps, sig: damageSig(c.dmg), body: true, fvis: true, pvis: false };
  });
  const buildMs = Math.round(performance.now() - built0);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 1500);
  let staged: Stage | null = null; // filled in once the models exist
  if (o.story) { // the cars are put where the story finds them before anything else looks at them
    const early = { race, player: pi, track: TRACK, view, camera } as Stage; staged = early; o.story.setup(early);
  }
  const audio = createAudio(carSound(o.build.engines.map((e) => engineVoice(ENGINE_MODELS[e], ENGINE_LOOKS[e].voice)), car.eff.topSpeed, EMITTER_MODELS[o.build.emitterModel ?? 'emitter']));
  const muscles = entry.cars.map((c) => c.build.engines.reduce((t, e) => t + engineVoice(ENGINE_MODELS[e]).muscle, 0) / c.build.engines.length);
  /** The other cars as heard from this one: where they are, and whether the gap is closing. */
  function around(): RivalSound[] {
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading), list: RivalSound[] = [];
    race.cars.forEach((c, i) => {
      if (i === pi) return;
      const dx = c.x - car.x, dz = c.z - car.z, dist = Math.hypot(dx, dz);
      if (dist > EARSHOT) return;
      list.push({ id: c.id, muscle: muscles[i], dist, pan: (-dx * fz + dz * fx) / Math.max(4, dist), closing: -((c.vx - car.vx) * dx + (c.vz - car.vz) * dz) / Math.max(1, dist), ahead: dx * fx + dz * fz, throttle: c.finished ? 0.3 : c.throttle, fast: Math.min(1, Math.hypot(c.vx, c.vz) / Math.max(1, car.eff.topSpeed)) });
    });
    return list;
  }
  let pitReq = false, ai = o.ai, approach = o.approach, ride = o.ride, acc = 0, seen = 0, camYaw = car.heading, camY = car.y, camBend = 0, chase = startChase(car.x, car.z, car.vx, car.vz), shake = 0, banner = '', bannerFor = 0, count = -1, lastPos = 0, startTotal = race.countdown, done = false, t = 0;
  const wasAir = new Map<string, boolean>();
  let passed = false; // rival-only run: they are ahead and easing off
  let lunge: { id: string; until: number } | null = null;
  let warm = 0, mode: CamMode = 'follow', zoom = 1, showFps = fpsPref(), fpsAcc = 0, fpsN = 0, towerClock = 0, boardClock = 0, boardInfo: { lap: string; rows: string[] } | undefined, heardRide = ({ low: 0, medium: 1, high: 2 } as const)[o.ride];
  let prev = race.cars.map(pose);
  function pose(c: CarState) { return { x: c.x, y: c.y, z: c.z, h: c.heading }; }
  const say = (text: string, secs = 1.1) => { banner = text; bannerFor = secs; };

  /** Race order: finishers first in the order they crossed the line, then everyone else by distance covered. */
  function standings() {
    const fin = race.finishOrder.map((id) => byId.get(id)!), rest = race.cars.filter((c) => !c.finished).sort((a, b) => b.progress - a.progress);
    return [...fin, ...rest];
  }

  const map = $('minimap') as HTMLCanvasElement, mc = map.getContext('2d')!;
  // a story race is a sprint along part of the road, so the map shows that stretch and nothing else
  const mapStretch = o.story ? TRACK.samples.filter((p) => p.s > TRACK.length + car.progress - 60 || p.s < 60) : TRACK.samples;
  if (o.story) mapStretch.sort((a, b) => ((a.s + TRACK.length / 2) % TRACK.length) - ((b.s + TRACK.length / 2) % TRACK.length));
  const xs = mapStretch.map((p) => p.x), zs = mapStretch.map((p) => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), k = 160 / Math.max(x1 - x0, z1 - z0);
  const onMap = (x: number, z: number): [number, number] => [90 - (x - (x0 + x1) / 2) * k, 90 - (z - (z0 + z1) / 2) * k];
  const dot = (c: CarState) => LIVERIES[entry.cars[race.cars.indexOf(c)].build.livery]?.base ?? '#fff';
  const dots = race.cars.map(dot);
  function drawMap() {
    mc.clearRect(0, 0, 180, 180); mc.lineJoin = 'round';
    mc.beginPath(); if (story) mapStretch.forEach((p, i) => (i ? mc.lineTo(...onMap(p.x, p.z)) : mc.moveTo(...onMap(p.x, p.z)))); else { TRACK.samples.forEach((p, i) => (i ? mc.lineTo(...onMap(p.x, p.z)) : mc.moveTo(...onMap(p.x, p.z)))); mc.closePath(); }
    mc.strokeStyle = 'rgba(10,12,18,.85)'; mc.lineWidth = 11; mc.stroke(); mc.strokeStyle = '#8c98ac'; mc.lineWidth = 4; mc.stroke();
    for (const j of TRACK.jumps) { const p = TRACK.samples[Math.floor((j.s + j.length / 2) / TRACK.step) % TRACK.samples.length]; mc.fillStyle = '#ff7a45'; mc.fillRect(onMap(p.x, p.z)[0] - 4, onMap(p.x, p.z)[1] - 4, 8, 8); }
    mc.strokeStyle = '#d89a18'; mc.lineWidth = 4; mc.setLineDash([3, 3]);
    for (const z of TRACK.rough) { mc.beginPath(); for (let d = 0; d <= z.length; d += 6) { const p = TRACK.samples[Math.floor(((z.s + d) % TRACK.length) / TRACK.step)]; const [mx, my] = onMap(p.x, p.z); d ? mc.lineTo(mx, my) : mc.moveTo(mx, my); } mc.stroke(); }
    mc.setLineDash([]);
    race.cars.forEach((c, i) => { if (i === pi) return; mc.fillStyle = dots[i]; mc.beginPath(); mc.arc(...onMap(c.x, c.z), 3, 0, 7); mc.fill(); });
    mc.fillStyle = '#ffb21e'; mc.strokeStyle = '#000'; mc.lineWidth = 2; mc.beginPath(); mc.arc(...onMap(car.x, car.z), 6, 0, 7); mc.fill(); mc.stroke();
  }

  if (staged) Object.assign(staged, { audio, say, refit: (i: number) => refit(i), unseat: (i: number) => { unseated.add(i); models[i].sig = ''; refit(i); }, tilt: (i: number, pitch: number, roll: number) => { tilts.set(i, { pitch, roll }); }, cars: (i: number) => entry.cars[i].build, spare: (i: number, dmg: Damage) => spare(i, dmg), swap: (i: number) => swapIn(i), hit: (x: number, y: number, z: number, size: number) => animeHit(x, y, z, size), model: (i: number) => models[i].full });
  const story = o.story;
  function controls() {
    $('who-you').setAttribute('aria-pressed', String(!ai)); $('who-ai').setAttribute('aria-pressed', String(ai));
    $('approaches').hidden = !ai;
    document.querySelectorAll<HTMLElement>('#approaches button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.a === approach)));
  }
  controls(); $('results').hidden = true; $('finishbox').hidden = true; $('finishing').hidden = true; audio?.setMuted(!prefs.sound);
  const viewBtn = () => { $('view').textContent = CAMS[mode].label; $('fps').setAttribute('aria-pressed', String(showFps)); paintPrefs(); $('fpsline').hidden = !showFps; };
  viewBtn(); view.setAnime(prefs.anime);
  const wheel = (e: WheelEvent) => { e.preventDefault(); zoom = Math.max(0.7, Math.min(1.6, zoom * Math.exp(e.deltaY * 0.001))); };
  $('racecanvas').addEventListener('wheel', wheel, { passive: false });
  // Hold the left mouse button to orbit the camera around the car; let go and it eases back to the normal chase view.
  let orbYaw = 0, orbPitch = 0, tYaw = 0, tPitch = 0, orbDrag = false, ox = 0, oy = 0; // the mouse sets the targets; the camera eases to them every frame, so a slower or uneven mouse rate never shows as stepping
  let lookBack = false;
  const keyBack = (down: boolean) => (e: KeyboardEvent) => { if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && !e.metaKey) lookBack = down; };
  const kd = keyBack(true), ku = keyBack(false), bd = () => { lookBack = true; }, bu = () => { lookBack = false; };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', bu);
  const backBtn = $('back'); backBtn.addEventListener('pointerdown', bd); backBtn.addEventListener('pointerup', bu); backBtn.addEventListener('pointerleave', bu); backBtn.addEventListener('pointercancel', bu);
  const rc = $('racecanvas'); rc.style.touchAction = 'none';
  const pdown = (e: PointerEvent) => { if (e.button !== 0) return; orbDrag = true; ox = e.clientX; oy = e.clientY; try { rc.setPointerCapture(e.pointerId); } catch { /* ignore */ } };
  const pmove = (e: PointerEvent) => { if (!orbDrag) return; tYaw -= (e.clientX - ox) * 0.006; tPitch = Math.max(-0.3, Math.min(1.1, tPitch + (e.clientY - oy) * 0.005)); ox = e.clientX; oy = e.clientY; };
  const pup = (e: PointerEvent) => { if (orbDrag) { const w = wrapAngle(tYaw); orbYaw -= tYaw - w; tYaw = 0; tPitch = 0; } orbDrag = false; try { rc.releasePointerCapture(e.pointerId); } catch { /* ignore */ } };
  rc.addEventListener('pointerdown', pdown); rc.addEventListener('pointermove', pmove); rc.addEventListener('pointerup', pup); rc.addEventListener('pointercancel', pup);

  /** A car that has taken the flag eases off and drifts to the nearer side of the racing surface, out of the way of those still racing. */
  function cooldown(c: CarState): Commands {
    const speed = Math.hypot(c.vx, c.vz), side = c.lat >= 0 ? 1 : -1, goal = side * Math.max(0, TRACK.core - 3.5);
    const off = c.lat + Math.max(-2.5, Math.min(2.5, goal - c.lat)), aim = sampleAt(TRACK, c.s + 14 + speed * 0.5);
    const err = wrapAngle(Math.atan2(aim.x + aim.tz * off - c.x, aim.z - aim.tx * off - c.z) - c.heading);
    return { steer: Math.max(-1, Math.min(1, err * 1.4 - c.yawRate * 0.25)), throttle: -0.3, ride: c.ride };
  }
  const aiCmd = (i: number, mine: boolean): Commands => { const c = race.cars[i]; return c.finished ? cooldown(c) : pilots[i](race, c, mine ? approach : approaches[i], STEP); };
  function tick() {
    if (story?.holds()) return; // a cut-scene: the story moves the cars, frame by frame
    // on the pit road with a stop asked for, the pit assist brakes and steers the car into its box (the driver chooses where to leave the track)
    // B (a stop asked for) hands the car to the AI's pit driving from 520 m before the entry (it eases off the racing line, brakes, takes the entry), then to the pit assist on the road
    const auto = pitReq && !ai && !car.finished && pitApproach(race, car) !== null; if (auto) car.tainted = true;
    const hands = o.read(), assist = ai || car.finished ? null : auto ? aiCmd(pi, true) : pitPilot(race, car, pitReq), player: Commands = { ...hands, ...(assist ?? {}), ride, pit: pitReq };
    const cmds = race.cars.map((c, i): Commands => {
      if (i !== pi) return aiCmd(i, false);
      if (ai) c.tainted = true; // a lap the AI drove (or helped drive) says nothing about the player's own pace
      return ai || c.finished ? aiCmd(i, true) : player;
    });
    if (ai) ride = cmds[pi].ride; // taking back control keeps the height the AI was using
    if (lunge) {
      const c = byId.get(lunge.id)!;
      if (race.time > lunge.until) lunge = null;
      else if (Math.abs(c.progress - car.progress) < 6) { say(`${(names.get(lunge.id) ?? '').split(' ').pop()?.toUpperCase()} DIVES`, 1.2); lunge = null; }
    }
    story?.command(cmds); if (story?.holds()) return;
    // the rival-only test run: they race normally when close; left behind they are helped back, well ahead they wait for you
    if (o.duel) {
      const i = race.cars.findIndex((c) => c.id === o.duel), them = race.cars[i];
      if (them && !them.finished && !car.finished) {
        const gap = them.progress - car.progress;
        // behind or alongside they have a clear edge, enough to lunge and get past; once well past they ease, you come back by, and it starts again
        if (gap > 9) passed = true; else if (gap < -3) passed = false;
        them.tether = passed ? 0 : Math.min(0.9, 0.3 + Math.max(0, -gap - 6) * 0.035);
        const to = Math.max(18, Math.hypot(car.vx, car.vz) - Math.min(18, 6 + Math.max(0, gap - 9) * 0.5)), v = Math.hypot(them.vx, them.vz);
        if (passed && v > to) cmds[i].throttle = Math.min(cmds[i].throttle, v > to + 3 ? -0.8 : 0);
      }
    }
    prev = race.cars.map(pose); step(race, cmds);
    // start lights: five come on one by one, then all go out after a hold that varies from race to race
    const lit = race.countdown <= 0 ? 0 : Math.min(5, Math.floor((startTotal - race.countdown) / 0.5) + 1);
    if (lit !== count) { if (lit > count && lit > 0) audio?.beep(440); if (lit === 0 && count > 0) { say('GO', 0.8); audio?.beep(880); audio?.cheer(1); } count = lit; document.querySelectorAll<HTMLElement>('#lights i').forEach((e, k) => e.classList.toggle('on', k < lit)); }
    $('lights').classList.toggle('gone', lit === 0 && race.countdown <= 0 && race.time > 1.5); // checked every step: the lights change only once, but the box must still go once the race is under way
    for (; seen < race.events.length; seen++) {
      const e = race.events[seen], power = Number(e.detail) || 6, mine = e.cars.includes(car.id);
      if (e.kind === 'limit' && mine) say(e.detail === 'warning' ? 'TRACK LIMITS · WARNING' : e.detail === 'final' ? 'TRACK LIMITS · FINAL WARNING' : 'TRACK LIMITS · PENALTY −10% FOR 5 s', e.detail === 'penalty' ? 2.2 : 1.6);
      if (e.kind === 'contact' || e.kind === 'wall') {
        const cs = e.cars.map((id) => byId.get(id)!), mx = cs.reduce((a, c) => a + c.x, 0) / cs.length, mz = cs.reduce((a, c) => a + c.z, 0) / cs.length, my = cs.reduce((a, c) => a + c.y, 0) / cs.length;
        const near = Math.hypot(mx - car.x, mz - car.z) < 45;
        if (mine || near) view.burst(mx, my + 0.2, mz, cs[0].vx * 0.4, cs[0].vz * 0.4, mine ? Math.min(40, 10 + power * 3) : 12);
        if ((mine || near) && power >= 3) animeHit(mx, my + 0.6, mz, Math.min(1, power / 10) * (mine ? 1 : 0.8));
        if (mine) shake = Math.max(shake, Math.min(0.5, power * 0.03));
        if (mine || near) audio?.impact(e.kind === 'contact' ? 'car' : 'wall', power, mine ? 1 : 0.3 * (1 - Math.hypot(mx - car.x, mz - car.z) / 45));
        if ((mine || near) && power >= 5) audio?.gasp(Math.min(1, power / 12) * standsNear(view.crowds, mx, mz, 1, 0).crowd);
      }
      if (e.kind === 'bottomed' && mine) { view.burst(car.x, car.ground + 0.1, car.z, car.vx * 0.5, car.vz * 0.5, 36); shake = Math.min(0.5, power * 0.035); animeHit(car.x, car.ground + 0.5, car.z, Math.min(1, power / 12)); audio?.impact('land', power); say('BOTTOMED OUT'); }
      if (e.kind === 'damage' && mine) { say(`DAMAGE  ·  ${(e.detail ?? '').toUpperCase()}`, 2.6); shake = Math.max(shake, 0.3); }
      if (e.kind === 'engine' && mine) { say((e.detail ?? '').toUpperCase(), 3); shake = Math.max(shake, 0.25); }
      if (e.kind === 'pit' && mine) { const w = (e.detail ?? '').split(':'); if (w[0] === 'in') { pitReq = false; say(`IN THE BOX  ·  ${w[1]} PART${w[1] === '1' ? '' : 'S'} TO FIX`, 2.2); } else if (w[0] === 'fixed') say('REPAIRS DONE  ·  GO', 1.4); else if (w[0] === 'none') { pitReq = false; say('NOTHING TO FIX', 1.4); } else if (w[0] === 'lane') say('PIT LANE  ·  LIMITER', 1.4); else if (w[0] === 'out') say('BACK ON TRACK', 1.2); }
      if (e.kind === 'spin') audio?.gasp(standsNear(view.crowds, car.x, car.z, 1, 0).crowd * (mine ? 1 : 0.4));
      if (e.kind === 'spin' && mine) { say('CONTROL LOST  ·  CATCHING IT'); audio?.spin(); shake = Math.max(shake, 0.15); }
      if (e.kind === 'ride' && mine) { const rank = { low: 0, medium: 1, high: 2 } as const, now = rank[e.detail as keyof typeof rank]; audio?.servo(now > heardRide); heardRide = now; }
      if (e.kind === 'dive' && !story && e.cars[1] === car.id) lunge = { id: e.cars[0], until: race.time + 2.5 }; // announced only if it gets to you
      if (e.kind === 'lap' && mine && Number(e.detail) < LAPS) say(`LAP ${Number(e.detail) + 1}  ·  ${clock(car.lapTimes[car.lapTimes.length - 1])}`, 2);
      if (e.kind === 'finish' && mine) { if (o.qualifying) qualified(); else { finish(); o.onResult?.({ bestClean: car.bestClean, build: o.build, track: TRACK }); } }
    }
  }
  /** The race runs on in real time after the player takes the flag. A box offers Leave (the rest of the race is run behind a cover, however long that takes) or Continue (watch it out; the final results come when the last car is home, and only then). */
  let phase: 'racing' | 'asked' | 'waiting' | 'closing' | 'over' = 'racing', finishedAt = 0, settling = false;
  const everyoneHome = () => race.cars.every((c) => c.finished);
  function finish() {
    done = true; say(''); finishedAt = race.time; audio?.cheer(1); if (!o.qualifying && race.finishOrder[0] === car.id) audio?.win();
    if (everyoneHome()) { phase = 'over'; report(); return; }
    phase = 'asked'; $('finishtitle').textContent = `Race finished: ${ordinal(race.finishOrder.indexOf(car.id) + 1)}!`; $('finishbox').hidden = false;
  }
  /** The flying lap is done: nothing else to watch, so the result goes straight up. */
  function qualified() {
    done = true; phase = 'over'; say(''); const lap = car.lapTimes[0], line = o.qualifying!.onLap(lap, repairCost(), car.dmg), list = $('laps'); list.textContent = '';
    const li = document.createElement('li'); li.textContent = `Qualifying lap: ${clock(lap)}`; list.append(li);
    $('total').textContent = line; $('results').querySelector('strong')!.textContent = 'Qualifying complete'; $('again').hidden = true; $('results').hidden = false;
  }
  const onContinue = () => { if (phase !== 'asked') return; phase = 'waiting'; $('finishbox').hidden = true; };
  /** Runs the rest of the race to the flag without drawing it, behind the cover (about 30 ms at a time so the cover stays alive). */
  function closeOut() {
    if (phase === 'closing' || phase === 'over') return;
    phase = 'closing'; $('finishbox').hidden = true; $('finishing').hidden = false; settling = true; const cap = race.time + 150;
    const slice = () => {
      if (gone) return;
      const t0 = performance.now();
      while (!everyoneHome() && race.time < cap && performance.now() - t0 < 30) step(race, race.cars.map((_, i): Commands => aiCmd(i, i === pi)));
      if (!everyoneHome() && race.time < cap) { setTimeout(slice, 0); return; }
      seen = race.events.length - 1; settling = false; phase = 'over'; $('finishing').hidden = true; report();
    };
    setTimeout(slice, 60);
  }
  let gone = false;
  /** Each frame: when the last car is home (or a stuck one has had two minutes) the race is over. */
  function checkEnd() {
    if (phase !== 'asked' && phase !== 'waiting') return;
    if (everyoneHome()) { phase = 'over'; $('finishbox').hidden = true; report(); } else if (phase === 'waiting' && race.time > finishedAt + 120) closeOut();
  }
  $('finish-continue').addEventListener('click', onContinue); $('finish-leave').addEventListener('click', closeOut);
  /** everything the player's car cost to repair: the pit stops, plus what is still broken when the flag falls (mended in the workshop) */
  const doll = createDoll($('doll'), car.build);
  const repairCost = () => car.repairCost + repairPlan(car.build, car.dmg).cost + rebuildCost(car.build, car.dmg);
  function report() {
    let note = ''; if (o.season) { note = o.season.onRace({ order: [...race.finishOrder], dnf: race.cars.filter((c) => !c.finished).map((c) => c.id), repairs: { cost: repairCost(), pits: car.pits }, dmg: car.dmg, sim: race }); }
    const order = standings(), pos = order.indexOf(car) + 1, best = Math.min(...car.lapTimes), list = $('laps'); list.textContent = '';
    order.slice(0, 10).concat(pos > 10 ? [car] : []).forEach((c) => { const li = document.createElement('li'), p = order.indexOf(c) + 1; li.textContent = `${p}. ${c === car ? 'You' : names.get(c.id)}${c === car ? '' : c.finished ? '' : ' (still racing)'}`; if (c === car) li.style.color = 'var(--accent)'; list.append(li); });
    const own = car.lapTimes.map((x, i) => `L${i + 1} ${clock(x)}${x === best ? '*' : ''}`).join('  ');
    $('total').textContent = `You finished ${ordinal(pos)} of ${N}. Total ${clock(race.time)}, best lap ${clock(best)}. ${own}. Contacts: ${race.events.filter((e) => e.kind === 'contact' && e.cars.includes(car.id)).length}. Barrier hits: ${race.events.filter((e) => e.kind === 'wall' && e.cars[0] === car.id).length}.${!o.season && (car.pits || repairCost()) ? ` Pit stops: ${car.pits}. Repairs would have cost ${money(repairCost())} (not charged on the test track).` : ''}${note ? ' ' + note : ''}`;
    $('again').hidden = true; // the only way on from the final results is to leave
    $('results').hidden = false;
  }

  const FX_FULL = 95, FX_END = 230;
  const blur = createSpeedBlur(o.renderer); let paused0 = false, blurS = 0, blurAcc = 0, blurPrev = 0, blurAmt = 0, blurX = 0.5, blurY = 0.4;
  const anime = createAnimeFx(o.renderer), hv = new THREE.Vector3(); let animeAmt = 0; const animeX = 0.5, animeY = 0.5, animeBack = false; // a screen effect: the lines always radiate from the middle of the screen, the same in every camera direction view.setAnime(prefs.anime);
  /** A comic-style impact starburst where something hit (only while the anime effects are on). size 0..1. */
  let lastHit = -9; const animeHit = (wx: number, wy: number, wz: number, size: number) => { if (!ANIME_IMPACTS || !prefs.anime || quality.step >= 3) return; const nowT = performance.now() / 1000; if (nowT - lastHit < 0.25 && size < 0.8) return; lastHit = nowT; hv.set(wx, wy, wz).project(camera); if (hv.z > 1 || Math.abs(hv.x) > 1.15 || Math.abs(hv.y) > 1.15) return; anime.hit(hv.x * 0.5 + 0.5, hv.y * 0.5 + 0.5, size * Math.min(1, Math.max(0.3, 22 / Math.hypot(wx - camera.position.x, wy - camera.position.y, wz - camera.position.z)))); };
  let shMap = Math.min(SHADOW_MAP, o.renderer.capabilities.maxTextureSize); view.key.shadow.mapSize.set(shMap, shMap); // steps down (2048, then 1024) on a machine that is struggling
  const setShadowMap = (n: number) => { if (n >= shMap) return; shMap = n; view.key.shadow.mapSize.set(n, n); view.key.shadow.map?.dispose(); view.key.shadow.map = null; };
  // The opening fly-by (about 2.5 s, skippable) holds the simulation: the cars sit on the grid and the lights have not started. The look-behind warm-up (just below) runs inside it.
  let rig = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; // the normal chase camera this frame: camera spot, what it looks at, the car, the ground under it
  /** the camera rig swung about the car (camera and what it looks at together) by `yaw`, raised or lowered by `pitch`: the view of the mouse orbit and of Look back */
  function swung(g: number[], yaw: number, pitch: number) {
    const [px, py, pz, lx, ly, lz, x, y, z, ground] = g, fx = x, fy = y + 1.2, fz = z, dx = px - fx, dy = py - fy, dz = pz - fz, r = Math.hypot(dx, dy, dz);
    const el0 = Math.asin(Math.max(-1, Math.min(1, dy / r))), el = Math.max(0.05, Math.min(1.45, el0 + pitch)), c = Math.cos(yaw), sn = Math.sin(yaw), az = Math.atan2(dx, dz) + yaw;
    const ax = lx - fx, az0 = lz - fz, lx2 = ax * c + az0 * sn, lz2 = az0 * c - ax * sn, w = Math.min(1, Math.abs(pitch) * 2.5); // only a raised or lowered view turns to look at the car itself
    const nlx = fx + lx2, nly = ly, nlz = fz + lz2;
    return [fx + r * Math.cos(el) * Math.sin(az), Math.max(ground + 1, fy + r * Math.sin(el)), fz + r * Math.cos(el) * Math.cos(az), nlx + (fx - nlx) * w, nly + (fy - nly) * w, nlz + (fz - nlz) * w];
  }
  // Looking behind swings the camera right round the car, to scenery that the chase view never shows, so the first time was a hitch (shaders, buffers and textures all uploaded at once).
  // Before the lights, the scene is drawn once from each of these swung views (under the picture that is actually shown, which is drawn last), so nothing is left to load.
  const warmCam = camera.clone(), warmQ: number[][] = []; for (const p of [0, -0.35, 0.5]) for (let k = 6; k < 18; k++) warmQ.push([(k % 12) * Math.PI / 6, p]);
  /** Under the card only: draw the whole scene once with nothing hidden or culled, and both screen effects once, so every shader, shape and texture is already on the graphics card. */
  function prime() {
    const was: [THREE.Object3D, boolean, boolean][] = [];
    view.scene.traverse((x) => { was.push([x, x.visible, x.frustumCulled]); const unbound = (x as THREE.SkinnedMesh).isSkinnedMesh && !(x as THREE.SkinnedMesh).skeleton; /* an empty layer of a person's clothes: there is nothing to draw, and drawing it fails */ if (!(x as THREE.Light).isLight && !unbound) x.visible = true; x.frustumCulled = false; });
    for (const m of models) m.full.setBody(true);
    o.renderer.render(view.scene, camera);
    for (const [x, v, f] of was) { x.visible = v; x.frustumCulled = f; }
    for (const m of models) m.full.setBody(m.body);
    blur.render(view.scene, camera, 0.02, 0.5, 0.5); anime.render(0.5, 0.5, 0.5);
  }
  const INTRO = 2.5; let introT = o.intro ? 0 : INTRO;
  // The pre-race card covers the screen while the scene is made ready. The race is held still under it; it goes after CARD_MS (or on a skip), never before everything is loaded.
  const CARD_MS = 2000, card = $('racecard'); let held = !!o.card, deep = !!o.card, warmed = 0;
  const loaded = () => !deep && !warmQ.length && warmed > 2;
  function release() { if (!held || !loaded()) return; held = false; card.hidden = true; if (introT < INTRO) showIntro(); }
  const introEl = $('intro'), raceEl = $('race');
  function showIntro() { introEl.hidden = false; introEl.classList.remove('out'); raceEl.classList.add('intro'); $('introname').textContent = TRACK.name; $('introkind').textContent = o.qualifying ? 'QUALIFYING  ·  ONE FLYING LAP' : o.season ? `RACE  ·  ${LAPS} LAPS  ·  ${N} CARS` : `TEST RUN  ·  ${LAPS} LAPS`; }
  if (introT < INTRO && !held) showIntro(); else { introEl.hidden = true; raceEl.classList.remove('intro'); }
  const skipIntro = () => { if (held) { release(); return; } if (introT < INTRO * 0.8) introT = INTRO * 0.8; }; // the remaining fifth settles into the chase view; it never cuts
  const skipKey = (e: KeyboardEvent) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) skipIntro(); };
  window.addEventListener('keydown', skipKey); $('racecanvas').addEventListener('pointerdown', skipIntro); card.addEventListener('pointerdown', skipIntro);
  /** a car's model shows damage in steps (see art/car.ts): when any part moves to another step the model is rebuilt to match (a rebuild is rare: a few per race) */
  const spares = new Map<number, { full: CarModel; dmg: Damage; fs: FadeState; ps: FadeState }>();
  function spare(i: number, dmg: Damage) {
    const full = buildCar(entry.cars[i].build, dmg, { empty: true }), fs: FadeState = { v: 1, dir: 1 }, ps: FadeState = { v: 0, dir: -1 };
    view.scene.add(full.group, full.proxy.group); full.group.visible = full.proxy.group.visible = false; attachFade(full.group, fs); attachFade(full.proxy.group, ps);
    spares.set(i, { full, dmg, fs, ps }); return full;
  }
  function swapIn(i: number) {
    const s = spares.get(i), m = models[i]; if (!s) return; spares.delete(i);
    view.scene.remove(m.full.group, m.proxy.group); m.full.dispose(); m.proxy.dispose(); unseated.add(i); race.cars[i].dmg = s.dmg;
    models[i] = { full: s.full, proxy: s.full.proxy, fs: s.fs, ps: s.ps, sig: damageSig(s.dmg), body: m.body, fvis: true, pvis: false };
  }
  const unseated = new Set<number>(), tilts = new Map<number, { pitch: number; roll: number }>();
  function refit(i: number) {
    const m = models[i], c = race.cars[i], sig = damageSig(c.dmg); if (sig === m.sig) return;
    view.scene.remove(m.full.group, m.proxy.group); m.full.dispose(); m.proxy.dispose();
    const full = buildCar(entry.cars[i].build, c.dmg, { empty: unseated.has(i) }), proxy = full.proxy; view.scene.add(full.group, proxy.group);
    const fs: FadeState = { v: m.fs.v, dir: m.fs.dir }, ps: FadeState = { v: m.ps.v, dir: m.ps.dir }; attachFade(full.group, fs); attachFade(proxy.group, ps);
    models[i] = { full, proxy, fs, ps, sig, body: m.body, fvis: m.fvis, pvis: m.pvis };
  }
  function placeCar(i: number, a: number, dt: number, paused: boolean, isPlayer: boolean) {
    refit(i);
    const c = race.cars[i], m = models[i], p = prev[i];
    const x = p.x + (c.x - p.x) * a, y = p.y + (c.y - p.y) * a, z = p.z + (c.z - p.z) * a, h = p.h + wrapAngle(c.heading - p.h) * a, ground = groundHeight(TRACK, c.s, c.lat);
    const dist = Math.hypot(x - camera.position.x, z - camera.position.z), band = 14, fFull = isPlayer ? 1 : Math.max(0, Math.min(1, (quality.near + band - dist) / (2 * band))), showFull = fFull > 0, showProxy = fFull < 1;
    // the glow of the engines and the hover cushion outlasts the body: full strength to FX_FULL, gone by FX_END
    const fx = isPlayer ? 1 : Math.max(0, Math.min(1, (FX_END - dist) / (FX_END - FX_FULL))), showFx = showFull || fx > 0; // the two models cross-fade over a band of distance instead of swapping
    m.body = showFull; m.fvis = showFx; m.pvis = showProxy; m.fs.v = fFull; m.ps.v = 1 - fFull; m.full.group.visible = showFx; m.full.setBody(showFull); m.proxy.group.visible = showProxy; const ink = isPlayer ? quality.step < 2 : dist < inkRange(); m.full.setOutline(ink); m.proxy.setOutline(ink);
    const speed = Math.hypot(c.vx, c.vz), slope = c.airborne ? Math.atan2(c.vy, Math.max(speed, 12)) : Math.atan2(groundHeight(TRACK, c.s + 2, c.lat) - groundHeight(TRACK, c.s - 2, c.lat), 4) * (Math.cos(c.heading - Math.atan2(c.vx, c.vz)) || 1);
    const pitch = -Math.max(-0.2, Math.min(0.2, slope));
    if (showFx) { m.full.group.position.set(x, ground, z); const tl = tilts.get(i); m.full.group.rotation.set(tl?.pitch ?? 0, h, tl?.roll ?? 0, 'YXZ'); m.full.update(t, paused ? 0 : dt, { ride: c.ride, steer: c.steer, throttle: c.throttle, altitude: y - ground, pitch, fx }); }
    if (showProxy) { const g = m.proxy.group; g.position.set(x, y, z); g.rotation.set(pitch, h, -c.steer * 0.09, 'YXZ'); }
    return { x, y, z, h, ground, speed };
  }

  return {
    camera, scene: view.scene, view, /** test hook */ sim: race, carId: car.id,
    /** ask for a pit stop at the next pit entry (or take the request back) */
    togglePit() { if (story) return; if (ai) { say('THE AI DECIDES WHEN TO PIT'); return; } if (car.pit || car.finished || o.qualifying) return; pitReq = !pitReq; say(pitReq ? 'BOX THIS LAP  ·  TAKE THE PIT ENTRY' : 'STAYING OUT', 1.4); },
    cycleRide(next: (r: RideHeight) => RideHeight) { if (!ai && !story) ride = next(ride); },
    state() { return race; },
    setAi(v: boolean) { if (story) return; ai = v; controls(); say(v ? `AI DRIVING  ·  ${approach.toUpperCase()}` : 'YOU HAVE CONTROL'); },
    setApproach(a: Approach) { approach = a; controls(); say(a.toUpperCase()); },
    pause(v: boolean) { audio?.pause(v); },
    /** test hook: seconds of the opening fly-by played (set it to jump), and its length */
    introAt(v?: number) { if (v !== undefined) introT = Math.max(0, Math.min(INTRO, v)); return introT; }, introLength: INTRO,
    cycleView() { mode = mode === 'race' ? 'follow' : 'race'; viewBtn(); },
    toggleFps() { showFps = !showFps; setFpsPref(showFps); viewBtn(); },
    /** True once the player has taken the flag but the race is not yet over (Pause then Leave should finish the race, not abandon it). */
    playerHome() { return phase === 'asked' || phase === 'waiting'; },
    /** Run the rest of the race and show the final results. */
    closeOut,
    toggleBlur() { setPref('blur', !prefs.blur); if (!prefs.blur) blurS = 0; },
    toggleAnime() { setPref('anime', !prefs.anime); view.setAnime(prefs.anime); },
    /** Draw the race (with the speed blur when it is on). */
    render() { if (settling) return;
      for (let n = held ? 4 : 1, wq; n > 0 && (wq = warmQ.pop()); n--) { // one swung view a frame (drawn full size, shadow map left alone, then covered by the real picture)
        const r = o.renderer, sh = r.shadowMap.autoUpdate, g = swung(rig, wq[0], wq[1]); warmCam.fov = camera.fov; warmCam.aspect = camera.aspect; warmCam.updateProjectionMatrix(); warmCam.position.set(g[0], g[1], g[2]); warmCam.lookAt(g[3], g[4], g[5]); warmCam.updateMatrixWorld(true);
        const all = warmQ.length >= 24; // the first dozen views draw every car's full model too (far cars are normally the simple stand-in, and swing into full detail the first time the view turns toward them)
        if (all) for (const m of models) { m.full.group.visible = true; m.full.setBody(true); m.proxy.group.visible = true; }
        r.shadowMap.autoUpdate = false; r.render(view.scene, warmCam); r.shadowMap.autoUpdate = sh;
        if (all) for (const m of models) { m.full.group.visible = m.fvis; m.full.setBody(m.body); m.proxy.group.visible = m.pvis; } }
      if (held) { warmed++;
        if (deep) { deep = false; prime(); }
        const age = performance.now() - (o.card?.at ?? 0), ready = loaded();
        $('rc-skip').textContent = ready ? 'Space or click to continue' : 'Getting the circuit ready…'; card.classList.toggle('ready', ready);
        if (age >= CARD_MS && !paused0) release(); }
      const f = (window as unknown as { __hover?: { forceBlur?: number } }).__hover?.forceBlur; blur.render(view.scene, camera, f ?? (paused0 ? 0 : blurAmt), blurX, blurY); if (prefs.anime && quality.step < 3) { const hk = (window as unknown as { __hover?: { forceAnime?: number; forceHit?: number[] | null } }).__hover; if (hk?.forceHit) { const fh = hk.forceHit as unknown as number[][]; for (const q of Array.isArray(fh[0]) ? fh : [hk.forceHit]) anime.hit(q[0], q[1], q[2], q[3] ?? 0, q[4]); hk.forceHit = null; } anime.render(hk?.forceAnime ?? (paused0 ? 0 : animeAmt), animeX, animeY, animeBack); } }, // forceAnime / forceHit: test hooks // forceBlur: test hook
    /** what the player's car would cost to repair as it stands */
    repairCost,
    damage: () => car.dmg,
    mute() { setPref('sound', !prefs.sound); audio?.setMuted(!prefs.sound); },
    frame(dt: number, paused: boolean) {
      paused0 = paused; if (!paused) anime.update(dt);
      fpsAcc += dt; fpsN++;
      if (fpsAcc > 0.5) { if (showFps) $('fpsline').textContent = `${Math.round(fpsN / fpsAcc)} fps  ·  ${((fpsAcc / fpsN) * 1000).toFixed(1)} ms  ·  ${N} cars  ·  tier ${quality.step}/${quality.near} m  ·  built in ${buildMs} ms  ·  pace index ${(o.index ?? 0).toFixed(2)}`; const fps = fpsN / fpsAcc;
        warm++;
        if (warm > 8) quality.slow = fps < 30 ? quality.slow + 1 : Math.max(0, quality.slow - 1);
        if (warm > 8 && quality.slow >= 3) { quality.slow = 0; quality.step++; if (quality.step >= 2) setShadowMap(1024); if (quality.step > 2) quality.near = Math.max(35, quality.near - 12); o.onQuality?.(); }
        fpsAcc = fpsN = 0; }
      const w = $('racecanvas'); camera.aspect = w.clientWidth / Math.max(1, w.clientHeight);
      // `wdt` is the time that passes in the world this frame: none while a story holds it still, a share of it in slow motion
      const wdt = paused ? 0 : story ? story.clock(dt, !held) : dt;
      if (!paused) {
        t += wdt; if (held) acc = 0; else if (introT < INTRO) { introT = Math.min(INTRO, introT + dt); introEl.classList.toggle('out', introT > INTRO - 0.4); if (introT >= INTRO) { introEl.hidden = true; raceEl.classList.remove('intro'); } } else acc += wdt; while (acc >= STEP) { if (!settling) tick(); acc -= STEP; } checkEnd();
        bannerFor -= wdt; shake *= Math.exp(-7 * wdt); if (!story) view.pits.update(t, { active: pitReq || car.wantPit || car.road, serving: !!car.pit, dist: ahead(TRACK, car.s, boxS(TRACK, car.bay)), warm: held }); view.tick(wdt); view.update(t, boardInfo); view.country?.tick(wdt);
      }
      // draw between the last two simulation steps so motion stays smooth on any screen
      let a = Math.min(1, acc / STEP);
      // a cut-scene places the cars for exactly this moment, so they, the camera and what it looks at all agree
      const held2 = !!story?.holds();
      if (held2) { if (!paused) story!.move(wdt); prev = race.cars.map(pose); a = 1; acc = 0; }
      const me = placeCar(pi, a, wdt, paused, true), { x, y, z, h, ground, speed } = me;
      const forward = car.vx * Math.sin(car.heading) + car.vz * Math.cos(car.heading);
      if (!paused) {
        const cam = CAMS[mode], frac = Math.min(1, speed / 75), travel = forward > 8 ? Math.atan2(car.vx, car.vz) : h;
        // yaw: follow the nose, leaning only a little toward the direction of travel so a slide stays readable
        const lean = Math.max(-cam.spin, Math.min(cam.spin, wrapAngle(travel - h) * 0.3));
        // the camera answers the steering, never the track: straight ahead it stays in its chase position even approaching a corner.
        // It looks a little into the way you are actually steering (a little more for harder or sustained turns) and settles back quickly when you stop.
        const turning = 0.75 * car.steer + 0.25 * Math.tanh(car.yawRate * 1.4), need = cam.bend * turning * Math.min(1, speed / 20) * (1 - 0.8 * car.slide) * (car.spinning ? 0 : 1);
        camBend += (need - camBend) * (1 - Math.exp(-(Math.abs(need) > Math.abs(camBend) ? 3.5 : 10) * dt));
        stepChase(chase, { x, z, vx: car.vx, vz: car.vz }, speed, cam.drift, wdt); // drone-like: the camera trails a change of direction slightly
        camYaw += wrapAngle(h + lean + camBend - camYaw) * (1 - Math.exp(-(7 - 2 * frac) * dt)); camY += (y - camY) * (1 - Math.exp(-5 * dt));
        const rad = Math.PI / 180, pitch = (cam.pitch - cam.flatten * frac) * rad, fov = (camera.aspect < 1 ? cam.portraitFov : cam.fov) + 8 * frac * (mode === 'race' ? 1 : 0.6), height = (cam.height + (mode === 'race' ? 3 : 0.8) * frac) * zoom;
        const back = height / Math.tan(pitch + fov * 0.2 * rad), reach = height / Math.tan(pitch);
        const jig = () => (Math.random() - 0.5) * (shake + 0.04 * frac * frac + car.compression * 0.06);
        const cx = chase.x - Math.sin(camYaw) * back, cz = chase.z - Math.cos(camYaw) * back, cy = Math.max(ground + (mode === 'race' ? 4 : 1.8), camY + height);
        let px = cx + jig(), py = cy + jig(), pz = cz + jig(), lx = cx + Math.sin(camYaw) * reach, ly = cy - Math.tan(pitch) * reach, lz = cz + Math.cos(camYaw) * reach;
        { const k = 1 - Math.exp(-(orbDrag ? 24 : 6) * dt); orbYaw += (tYaw - orbYaw) * k; orbPitch += (tPitch - orbPitch) * k; } // ease toward the mouse, or back to the chosen camera on release
        const yawNow = orbYaw + (lookBack ? Math.PI : 0), orb = Math.abs(yawNow) + Math.abs(orbPitch);
        rig = [px, py, pz, lx, ly, lz, x, y, z, ground];
        if (orb > 0.0005) [px, py, pz, lx, ly, lz] = swung(rig, yawNow, orbPitch); // the whole camera rig swings about the car (camera and what it looks at together), so passing through the default view has no step in height or aim
        let fovK = 1;
        if (introT < INTRO) { // the opening fly-by: starts high and far back over the grid, long lens, drifts in from the right and glides forward down into the normal chase view (it ends exactly on the normal camera, so there is no cut)
          const u = introT / INTRO, e = 1 - (1 - u) * (1 - u), kk = 1 - e, bx = px - x, bz = pz - z, bl = Math.hypot(bx, bz) || 1, ux = bx / bl, uz = bz / bl; // (ux, uz): from the car toward the camera, i.e. backwards along the track
          const bk = 120 * Math.pow(kk, 1.25), rt = 22 * kk, hi = 38 * Math.pow(kk, 1.1); // farther back, to the right of the car (right = (uz, -ux)), higher
          px += ux * bk + uz * rt; pz += uz * bk - ux * rt; py = Math.max(ground + 3, py + hi);
          const tx = x - ux * 30, tz = z - uz * 30; lx += (tx - lx) * kk; ly += (y + 1 - ly) * kk; lz += (tz - lz) * kk; fovK = 0.68 + 0.32 * e; // at first it looks at the middle of the field (ahead of the player's car)
        }
        camera.position.set(px, py, pz); view.follow(camera.position);
        camera.lookAt(lx, ly, lz);
        { // speed blur strength: from speed, and from acceleration (a launch or a hard pull away smears a little more)
          const k = 1 - Math.exp(-6 * Math.min(dt, 0.05)); blurAcc += (Math.max(0, (speed - blurPrev) / Math.max(dt, 1e-3)) - blurAcc) * k; blurPrev = speed;
          const want = Math.min(1, Math.max(0, (speed - 22) / 65) * 0.7 + Math.min(1, blurAcc / 14) * 0.4 * Math.min(1, speed / 10));
          blurS += (want - blurS) * (1 - Math.exp(-5 * Math.min(dt, 0.05)));
          if (story && (wdt <= 0 || held2)) blurS = 0; // held still or watched from outside: nothing streaks past
          blurAmt = prefs.blur && quality.step < 2 ? blurS * 0.055 : 0;
          animeAmt = prefs.anime ? Math.min(1, Math.max(0, (blurS - 0.15) / 0.8)) : 0;
          if (blurAmt > 0.004) { camera.updateMatrixWorld(); const v = new THREE.Vector3(x, y + 0.6, z).project(camera); blurX = v.x * 0.5 + 0.5; blurY = v.y * 0.5 + 0.5; }
        }
        camera.fov = fov * fovK; camera.updateProjectionMatrix();
        if (story) { story.frame(dt, rig, camera.fov); view.follow(camera.position); }
        // gantry beams would hang between the camera and the car, so they step aside as it passes
        for (const g of view.gantries) { const d = ((car.s - g.s) % TRACK.length + TRACK.length) % TRACK.length; g.top.visible = !(d < back + 6 || d > TRACK.length - 3); }
        view.streak(x, y, z, car.vx, car.vz, wdt > 0 && !held2 ? Math.max(0, (speed - 28) / 45) : 0, wdt, mode === 'follow');
        view.lens(o.renderer.domElement.height, fov);
        // the cars disturb the world (all from sim state, never written back): broken ground and big slides throw dust, a launch from rest kicks up grit,
        // landings thump a ring of dust, and a car riding along a barrier throws a stream of sparks
        for (const c of race.cars) {
          const was = wasAir.get(c.id) ?? false; wasAir.set(c.id, c.airborne);
          if (Math.hypot(c.x - x, c.z - z) > 75) continue;
          const sp = Math.hypot(c.vx, c.vz);
          if (was && !c.airborne) view.dust(c.x, c.ground + 0.1, c.z, c.vx * 0.3, c.vz * 0.3, 10 + Math.round(sp / 6), c.compression > 0.6 ? 0 : 1);
          if (c.airborne) continue;
          const rough = roughness(TRACK, c.s, c.lat), launch = c.throttle > 0.6 && sp < 22 ? 30 * (1 - sp / 22) : 0;
          const want = (rough > 0.05 ? 24 * rough : 0) + (c.slide > 0.45 ? 14 * c.slide : 0) + c.compression * 10 + launch;
          if ((sp > 12 || launch > 0) && Math.random() < want * wdt * Math.min(1, Math.max(0.5, sp / 30))) view.dust(c.x - c.vx * 0.05, c.ground + 0.1, c.z - c.vz * 0.05, c.vx, c.vz, 1, rough > 0.05 && !launch ? 0 : 1);
          if (sp > 14 && Math.abs(c.lat) > halfAt(TRACK, c.s) - 1.5 && Math.random() < 14 * wdt) view.burst(c.x, c.y + 0.1, c.z, c.vx * 0.5, c.vz * 0.5, 2);
        }
        $('vignette').style.opacity = String(Math.min(1, Math.max(0, (speed - 35) / 45)));
        { // the shadow box follows the car in whole shadow-map texels, so static shadows never crawl as it moves
          const sl = Math.hypot(SUN.x, SUN.y, SUN.z), lx = SUN.x / sl, ly = SUN.y / sl, lz = SUN.z / sl, rl = Math.hypot(lz, lx) || 1, rx = lz / rl, rz = -lx / rl, ux = ly * rz, uy = lz * rx - lx * rz, uz = -ly * rx, texel = (2 * SHADOW_HALF) / shMap;
          let tx = x, ty = y - 1, tz = z; const a1 = tx * rx + tz * rz, a2 = tx * ux + ty * uy + tz * uz;
          const d1 = Math.round(a1 / texel) * texel - a1, d2 = Math.round(a2 / texel) * texel - a2; tx += rx * d1 + ux * d2; ty += uy * d2; tz += rz * d1 + uz * d2;
          view.key.position.set(tx + lx * SHADOW_DIST, ty + ly * SHADOW_DIST, tz + lz * SHADOW_DIST); view.key.target.position.set(tx, ty, tz); }
      }
      for (let i = 0; i < N; i++) if (i !== pi) placeCar(i, a, wdt, paused, false);
      if (!paused) {
        const load = Math.abs(car.steer) * Math.min(1, Math.max(0, (speed - 9) / 17));
        const grid = race.countdown > 0; // held on the line: the pedal revs the car though it cannot move it
        audio?.drive({ hold: held, pit: !!car.pit, speed: wdt > 0 ? speed : 0, grid: grid && wdt > 0, throttle: wdt > 0 ? (grid ? Math.max(0, o.read().throttle) : car.throttle) : 0, power: car.power, load, slide: car.slide, rough: roughness(TRACK, car.s, car.lat) * (car.airborne ? 0 : 1), airborne: car.airborne, compression: car.compression, edge: Math.max(0, Math.min(1, (Math.abs(car.lat) - halfAt(TRACK, car.s) + 5) / 4)), rivals: wdt > 0 ? around() : [], world: { ...standsNear(view.crowds, car.x, car.z, -Math.cos(car.heading), Math.sin(car.heading)), pit: car.road ? 1 : grid ? 0.35 : 0, country: TRACK.id === 'bush' } });
        const order = standings(), pos = order.indexOf(car) + 1;
        // a place gained in front of the stands brings them to their feet
        if (lastPos && pos < lastPos && race.time > 6) { const near = standsNear(view.crowds, car.x, car.z, 1, 0).crowd; if (near > 0.2) audio?.cheer(0.45 + 0.4 * near); }
        lastPos = pos;
        $('speed').textContent = String(Math.round(speed * 3.6)); doll.update(car.dmg);
        boardClock -= dt; if (boardClock <= 0) { boardClock = 0.5; boardInfo = { lap: `LAP ${Math.max(1, order[0].lap)}/${LAPS}`, rows: order.slice(0, 6).map((c, i) => `${String(i + 1).padStart(2)}  ${c === car ? 'YOU' : (names.get(c.id) ?? '').toUpperCase().slice(0, 13)}`) }; }
        $('lapline').textContent = story ? story.lapline() : o.qualifying ? (car.lap > 0 ? 'FLYING LAP' : 'QUALIFYING  ·  RUN-UP') : `P${pos}/${N}  ·  LAP ${Math.max(1, car.lap)}/${LAPS}`;
        { const dl = $('dmgline'), ds = describe(car.dmg, car.build), g = pitGeo(TRACK), toSa = ahead(TRACK, car.s, g.sa), inZone = zoneD(TRACK, car.s) >= 0;
          const pitTxt = car.pit ? `IN THE BOX  ·  ${car.pit.hold.toFixed(1)} s` : car.road ? (pitReq || car.wantPit ? 'PIT LANE  ·  LIMITER  ·  BOXING' : 'PIT LANE  ·  LIMITER') : pitReq ? (toSa > 0 && toSa < 900 ? `BOX THIS LAP  ·  PIT ENTRY ${Math.round(toSa)} m ON THE LEFT` : inZone ? 'BOX THIS LAP  ·  PIT ENTRY' : 'BOX THIS LAP') : '';
          const txt = [...(car.pit ? [] : ds), pitTxt].filter(Boolean).join('  ·  '); dl.hidden = !txt; dl.textContent = txt; const pb = $('pitbtn'); pb.setAttribute('aria-pressed', String(pitReq || !!car.pit)); }
        { const b = Math.round(car.boost * 100), el = $('assist'), bad = car.malus > 0; el.hidden = b < 1 && !bad; if (bad) el.textContent = `RACE CONTROL MALUS −10%  ·  ${car.malus.toFixed(1)} s`; else if (b >= 1) el.textContent = `RACE CONTROL ASSIST +${b}%`; }
        $('times').textContent = `${clock(car.lap > 0 ? race.time - car.lapStart : 0)}${car.lapTimes.length ? `   best ${clock(Math.min(...car.lapTimes))}` : ''}`;
        document.querySelectorAll<HTMLElement>('#ridebar span').forEach((e) => { e.classList.toggle('on', e.dataset.r === car.ride); e.classList.toggle('pend', e.dataset.r === car.pending && car.pending !== car.ride); });
        $('slide').style.width = `${car.slide * 100}%`; $('slide').classList.toggle('low', car.slide >= 0.7);
        const travelLeft = Math.max(0, Math.min(1, (y - ground - MIN_CLEARANCE) / 0.85));
        $('cushion').style.width = `${travelLeft * 100}%`; $('cushion').classList.toggle('low', travelLeft < 0.18);
        { const words = car.wrongWay > 0.8 ? 'WRONG WAY' : bannerFor > 0 && !done ? banner : '', el = $('banner'); if (el.textContent !== words) el.textContent = words; }
        towerClock -= dt;
        if (towerClock <= 0) { // timing tower: the cars around you, with gaps
          towerClock = 0.25; const from = Math.max(0, Math.min(N - 7, pos - 4)), rows = order.slice(from, from + 7), tower = $('tower'); tower.textContent = '';
          for (const c of rows) {
            const p = order.indexOf(c) + 1, gap = c === car ? '' : `${p < pos ? '-' : '+'}${(Math.abs(c.progress - car.progress) / Math.max(25, speed)).toFixed(1)}`, row = document.createElement('div');
            row.textContent = `${String(p).padStart(2)}  ${c === car ? 'YOU' : (names.get(c.id) ?? '').toUpperCase().slice(0, 13).padEnd(13)} ${c.ride[0].toUpperCase()} ${gap}${c.boost > 0.01 ? ' ▲' : ''}`; // L / M / H: the height each rival committed to; ▲ = race control assistance
            if (c === car) row.className = 'me'; tower.append(row);
          }
        }
        drawMap();
      }
    },
    dispose() { gone = true; story?.dispose(); for (const s of spares.values()) { view.scene.remove(s.full.group, s.full.proxy.group); s.full.dispose(); s.full.proxy.dispose(); } spares.clear(); window.removeEventListener('keydown', skipKey); $('racecanvas').removeEventListener('pointerdown', skipIntro); card.removeEventListener('pointerdown', skipIntro); card.hidden = true; introEl.hidden = true; raceEl.classList.remove('intro'); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', bu); blur.dispose(); anime.dispose(); farBake.dispose(); $('finish-continue').removeEventListener('click', onContinue); $('finish-leave').removeEventListener('click', closeOut); $('racecanvas').removeEventListener('wheel', wheel); rc.removeEventListener('pointerdown', pdown); rc.removeEventListener('pointermove', pmove); rc.removeEventListener('pointerup', pup); rc.removeEventListener('pointercancel', pup); $('vignette').style.opacity = '0'; models.forEach((m) => { m.full.dispose(); m.proxy.dispose(); }); view.dispose(); doll.dispose(); audio?.close(); },
  };
}
