import * as THREE from 'three';
import type { Approach, CarBuild, DriverProfile, RideHeight } from '../core/types.ts';
import { buildCar } from '../art/car.ts';
import { createTrack, groundHeight } from '../race/track.ts';
import { MIN_CLEARANCE, STEP, createRace, report, step, wrapAngle, type Commands } from '../race/sim.ts';
import { createAi } from '../race/ai.ts';
import { buildTrackScene } from '../race/view.ts';
import { createAudio } from './audio.ts';

export const TRACK = createTrack();
const LAPS = 4;
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;

export interface RaceOptions { renderer: THREE.WebGLRenderer; environment: THREE.Texture | null; build: CarBuild; driver: DriverProfile; ride: RideHeight; ai: boolean; approach: Approach; read(): { steer: number; throttle: number } }

/** One test run. Nothing about a run in progress is ever saved. */
export function startRace(o: RaceOptions) {
  const race = createRace({ format: { kind: 'sprint', laps: LAPS, trackId: TRACK.id }, cars: [{ teamId: 'player-team', driverId: o.driver.id, build: o.build }], drivers: [o.driver], seed: 1 }, TRACK);
  const car = race.cars[0]; car.ride = o.ride;
  const view = buildTrackScene(TRACK, o.environment), model = buildCar(o.build); view.scene.add(model.group);
  const camera = new THREE.PerspectiveCamera(66, 1, 0.3, 1500), audio = createAudio(), pilot = createAi(o.driver);
  let ai = o.ai, approach = o.approach, ride = o.ride, acc = 0, seen = 0, camYaw = car.heading, camY = car.y, shake = 0, banner = '', bannerFor = 0, count = 4, done = false, t = 0;
  let prev = pose();
  function pose() { return { x: car.x, y: car.y, z: car.z, h: car.heading, g: car.ground }; }
  const say = (text: string, secs = 1.1) => { banner = text; bannerFor = secs; };

  const map = $('minimap') as HTMLCanvasElement, mc = map.getContext('2d')!;
  const xs = TRACK.samples.map((p) => p.x), zs = TRACK.samples.map((p) => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), k = 160 / Math.max(x1 - x0, z1 - z0);
  const onMap = (x: number, z: number): [number, number] => [90 - (x - (x0 + x1) / 2) * k, 90 - (z - (z0 + z1) / 2) * k];
  function drawMap() {
    mc.clearRect(0, 0, 180, 180); mc.lineJoin = 'round';
    mc.beginPath(); TRACK.samples.forEach((p, i) => (i ? mc.lineTo(...onMap(p.x, p.z)) : mc.moveTo(...onMap(p.x, p.z)))); mc.closePath();
    mc.strokeStyle = 'rgba(10,12,18,.85)'; mc.lineWidth = 11; mc.stroke(); mc.strokeStyle = '#8c98ac'; mc.lineWidth = 4; mc.stroke();
    for (const j of TRACK.jumps) { const p = TRACK.samples[Math.floor((j.s + j.length / 2) / TRACK.step) % TRACK.samples.length]; mc.fillStyle = '#ff7a45'; mc.fillRect(onMap(p.x, p.z)[0] - 4, onMap(p.x, p.z)[1] - 4, 8, 8); }
    mc.fillStyle = '#ffb21e'; mc.beginPath(); mc.arc(...onMap(car.x, car.z), 6, 0, 7); mc.fill();
  }

  function controls() {
    $('who-you').setAttribute('aria-pressed', String(!ai)); $('who-ai').setAttribute('aria-pressed', String(ai));
    $('approaches').hidden = !ai;
    document.querySelectorAll<HTMLElement>('#approaches button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.a === approach)));
  }
  controls(); $('results').hidden = true; $('mute').textContent = 'Sound on';

  function tick() {
    const player: Commands = { ...o.read(), ride };
    const cmd = ai || car.finished ? pilot(race, car, car.finished ? 'defensive' : approach, STEP) : player;
    if (ai) ride = cmd.ride; // taking back control keeps the height the AI was using
    prev = pose(); step(race, [cmd]);
    const n = Math.ceil(race.countdown);
    if (n < count) { count = n; say(n ? String(n) : 'GO', n ? 0.9 : 0.8); audio?.beep(n ? 440 : 880); }
    for (; seen < race.events.length; seen++) {
      const e = race.events[seen], power = Number(e.detail) || 6;
      if (e.kind === 'wall' || e.kind === 'bottomed') { view.burst(car.x, e.kind === 'wall' ? car.y : car.ground + 0.1, car.z, car.vx * 0.5, car.vz * 0.5, 36); shake = Math.min(0.5, power * 0.035); audio?.thud(power); if (e.kind === 'bottomed') say('BOTTOMED OUT'); }
      if (e.kind === 'spin') say('SPIN');
      if (e.kind === 'lap' && Number(e.detail) < LAPS) say(`LAP ${Number(e.detail) + 1}  ·  ${clock(car.lapTimes[car.lapTimes.length - 1])}`, 2);
      if (e.kind === 'finish') finish();
    }
  }
  function finish() {
    done = true; say('');
    const best = Math.min(...car.lapTimes), list = $('laps'); list.textContent = '';
    car.lapTimes.forEach((time, i) => { const li = document.createElement('li'); li.textContent = `Lap ${i + 1}  ${clock(time)}${time === best ? '  (best)' : ''}`; list.append(li); });
    $('total').textContent = `Total ${clock(race.time)}. Hard landings: ${report(race).events.filter((e) => e.kind === 'bottomed').length}. Barrier hits: ${race.events.filter((e) => e.kind === 'wall').length}.`;
    $('results').hidden = false;
  }

  return {
    camera, scene: view.scene,
    cycleRide(next: (r: RideHeight) => RideHeight) { if (!ai) ride = next(ride); },
    setAi(v: boolean) { ai = v; controls(); say(v ? `AI DRIVING  ·  ${approach.toUpperCase()}` : 'YOU HAVE CONTROL'); },
    setApproach(a: Approach) { approach = a; controls(); say(a.toUpperCase()); },
    pause(v: boolean) { audio?.pause(v); },
    mute() { if (audio) $('mute').textContent = audio.toggleMute() ? 'Sound off' : 'Sound on'; },
    frame(dt: number, paused: boolean) {
      const w = $('racecanvas'); camera.aspect = w.clientWidth / Math.max(1, w.clientHeight);
      if (!paused) {
        t += dt; acc += dt; while (acc >= STEP) { tick(); acc -= STEP; }
        bannerFor -= dt; shake *= Math.exp(-7 * dt); view.tick(dt);
      }
      // draw between the last two simulation steps so motion stays smooth on any screen
      const a = Math.min(1, acc / STEP), x = prev.x + (car.x - prev.x) * a, y = prev.y + (car.y - prev.y) * a, z = prev.z + (car.z - prev.z) * a, h = prev.h + wrapAngle(car.heading - prev.h) * a;
      const ground = groundHeight(TRACK, car.s, car.lat), speed = Math.hypot(car.vx, car.vz), forward = car.vx * Math.sin(car.heading) + car.vz * Math.cos(car.heading);
      const slope = car.airborne ? Math.atan2(car.vy, Math.max(speed, 12)) : Math.atan2(groundHeight(TRACK, car.s + 2, car.lat) - groundHeight(TRACK, car.s - 2, car.lat), 4) * (Math.cos(car.heading - Math.atan2(car.vx, car.vz)) || 1);
      model.group.position.set(x, ground, z); model.group.rotation.y = h;
      model.update(t, paused ? 0 : dt, { ride: car.ride, steer: car.steer, throttle: car.throttle, altitude: y - ground, pitch: -Math.max(-0.2, Math.min(0.2, slope)) });
      if (!paused) {
        // chase camera follows the nose, leaning toward the direction of travel so slides are visible
        const travel = forward > 8 ? Math.atan2(car.vx, car.vz) : h, want = h + wrapAngle(travel - h) * 0.45;
        camYaw += wrapAngle(want - camYaw) * (1 - Math.exp(-5.5 * dt)); camY += (y - camY) * (1 - Math.exp(-7 * dt));
        const back = 9 + speed * 0.012, jig = () => (Math.random() - 0.5) * shake;
        camera.position.set(x - Math.sin(camYaw) * back + jig(), Math.max(ground + 1.6, camY + 2.9) + jig(), z - Math.cos(camYaw) * back + jig());
        camera.lookAt(x + Math.sin(camYaw) * 8, camY + 0.7, z + Math.cos(camYaw) * 8);
        camera.fov = (camera.aspect < 1 ? 76 : 57) + Math.min(1, speed / 78) * 18; camera.updateProjectionMatrix();
        view.key.position.set(x + 14, y + 26, z - 10); view.key.target.position.set(x, 0, z);
        audio?.drive(speed, car.throttle);
        $('speed').textContent = String(Math.round(speed * 3.6));
        $('lapline').textContent = `LAP ${Math.max(1, car.lap)} / ${LAPS}`;
        $('times').textContent = `${clock(car.lap > 0 ? race.time - car.lapStart : 0)}${car.lapTimes.length ? `   best ${clock(Math.min(...car.lapTimes))}` : ''}`;
        document.querySelectorAll<HTMLElement>('#ridebar span').forEach((e) => e.classList.toggle('on', e.dataset.r === car.ride));
        const travelLeft = Math.max(0, Math.min(1, (y - ground - MIN_CLEARANCE) / 0.85));
        $('cushion').style.width = `${travelLeft * 100}%`; $('cushion').classList.toggle('low', travelLeft < 0.18);
        $('banner').textContent = car.wrongWay > 0.8 ? 'WRONG WAY' : bannerFor > 0 && !done ? banner : '';
        drawMap();
      }
    },
    dispose() { model.dispose(); view.dispose(); audio?.close(); },
  };
}
