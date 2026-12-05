import * as THREE from 'three';
import type { CarBuild, SaveGame } from '../core/types.ts';
import { CHASSIS, CONTROLS, ENGINES, LIVERIES, MOUNTS, PANELS, PRESETS, clone, newSave, nextRide, parseSave } from '../core/build.ts';
import { buildCar, type CarModel } from '../art/car.ts';
import { toon } from '../art/toon.ts';
import { buildGarage } from './garage.ts';
import { createStage } from '../art/stage.ts';
import { LIGHT, applyTokens } from '../art/tokens.ts';
import { syncOutline } from '../art/toon.ts';
import { workshopArt } from '../art/workshop.ts';
import { createInput } from './input.ts';
import { startRace } from './race.ts';
import { fieldEdge, paceIndex, updateIndex } from '../core/adaptive.ts';
import { parLap } from '../race/par.ts';
import { KESTREL } from '../race/kestrel.ts';
import { PROVING } from '../race/track.ts';
const CIRCUITS = [KESTREL, PROVING];
import { readCloud, readLocal, write } from './store.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let save: SaveGame = readLocal() ?? newSave();
let dirty = false, paused = false, damaged = false, inspect = false, view: 'workshop' | 'track' | 'saves' = 'workshop';
const build = () => save.career.team.entries[0].build;

async function start() {
  await Promise.race([Promise.all([document.fonts.load("italic 700 40px 'Chakra Petch'"), document.fonts.load("700 40px 'Chakra Petch'")]), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
  applyTokens(); const stage = createStage(), { renderer, scene, camera } = stage; (window as unknown as { __hover: unknown }).__hover = { renderer, scene };
  const shop = workshopArt($('shop'));
  let car: CarModel | null = null, t = 0, yaw = 0.72, pitch = 0.27, dist = 9.4, spin = true, carYaw = 0.8;
  const rebuild = () => { car?.dispose(); if (car) scene.remove(car.group); car = buildCar(build(), damaged); scene.add(car.group); car.update(t, 1, drive()); };
  let race: ReturnType<typeof startRace> | null = null;
  const input = createInput({ ride: () => { if (race) return race.cycleRide(nextRide); save.settings.rideHeight = nextRide(save.settings.rideHeight); markDirty(); hud(); }, pause: () => setPause(!paused), paused: () => paused });
  const drive = () => ({ ride: save.settings.rideHeight, ...input.read(), parked: !inspect });

  function setPause(v: boolean) { paused = v; race?.pause(v); $('quit').hidden = !race; $('pause').hidden = !v; input.clear(); document.body.classList.toggle('paused', v); if (v) $('resume').focus(); else (document.activeElement as HTMLElement | null)?.blur(); }
  function markDirty() { dirty = true; $('savestate').textContent = 'Unsaved changes'; }
  function hud() {
    const b = build(), p = PANELS[b.mount];
    $('ride').textContent = save.settings.rideHeight === 'medium' ? 'mid' : save.settings.rideHeight; document.querySelectorAll<HTMLButtonElement>('#rides button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.r === save.settings.rideHeight)));
    $('facts').innerHTML = '';
    for (const [k, v] of [['Side protection', p.text], ['Cooling', `${ENGINES[b.engines[0]].teuPerEngine + ENGINES[b.engines[1]].teuPerEngine} Thermal Exchanger Units fitted`], ['Lift', `${b.emitters} matched emitters`]]) {
      const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; $('facts').append(dt, dd);
    }
  }

  // ---- workshop: garage panel, mechanic, inspect mode
  const bubble = $('bubble'); let bubbleTimer = 0;
  const say = (text: string, mood: 'focused' | 'pleased' | 'unimpressed' = 'focused') => {
    shop.setMood(mood); bubble.textContent = text; bubble.classList.add('show'); clearTimeout(bubbleTimer); bubbleTimer = window.setTimeout(() => { bubble.classList.remove('show'); shop.setMood('focused'); }, 6500);
  };
  const LINES: Record<string, (n: string) => string> = {
    preset: (n) => `${n}. Right, I know this one. Hold still while I swap the bits.`,
    chassis: (n) => `${n}? Fine. I'll have to re-hang the whole car.`,
    mount: (n) => `${n} engines. That moves the weight, so mind the handling.`,
    engine: (n) => `${n} it is. Check the cooling units are all still seated.`,
    emitters: (n) => `${n}, matched left to right. Lift has to be even or she'll tilt.`,
    control: (n) => `${n}. Make sure they swing clean before you trust them.`,
    finish: (n) => `${n} finish. Same car underneath, different promise on the door.`,
    livery: (n) => `${n}? Suits her. Don't let anyone scrape it.`,
    aero: (n) => `${n}. Everything on a wing costs you somewhere else.`,
  };
  const garage = buildGarage($('garage'), {
    build,
    replace(b, label) { save.career.team.entries[0].build = b; markDirty(); refresh(); say(LINES.preset(label), 'pleased'); },
    changed(label, kind) { markDirty(); refresh(); say(LINES[kind](label), kind === 'livery' ? 'pleased' : 'focused'); },
  });
  const refresh = () => { garage.sync(); hud(); rebuild(); };
  const damage = $<HTMLButtonElement>('damage');
  damage.onclick = () => { damaged = !damaged; damage.setAttribute('aria-pressed', String(damaged)); rebuild(); damage.blur(); say(damaged ? 'Ouch. A lost emitter and a torn panel. I can fix that, but not by staring at it.' : 'Good as new. Try not to put it in a wall.', damaged ? 'unimpressed' : 'pleased'); };

  // ---- camera: the workshop pose (drag to turn the car on its cradles) or the free Inspect camera (drag to orbit, wheel to zoom, car hovers)
  const el = renderer.domElement;
  let drag: { x: number; y: number } | null = null;
  el.addEventListener('pointerdown', (e) => { if (view !== 'workshop' || paused) return; drag = { x: e.clientX, y: e.clientY }; spin = false; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => {
    if (!drag || paused) return;
    if (inspect) { yaw -= (e.clientX - drag.x) * 0.008; pitch = Math.min(1.45, Math.max(-0.02, pitch + (e.clientY - drag.y) * 0.006)); } else carYaw += (e.clientX - drag.x) * 0.01;
    drag = { x: e.clientX, y: e.clientY };
  });
  el.addEventListener('pointerup', () => (drag = null)); el.addEventListener('pointercancel', () => (drag = null));
  el.addEventListener('wheel', (e) => { if (view !== 'workshop' || paused || !inspect) return; e.preventDefault(); dist = Math.min(18, Math.max(6, dist + e.deltaY * 0.008)); }, { passive: false });
  const angleSets = {
    shop: [['Front quarter', 0.8], ['Side', 1.5], ['Rear quarter', 2.5], ['Front', 0.05]] as [string, number][],
    free: [['Front quarter', 0.72, 0.27], ['Side', Math.PI / 2, 0.08], ['Rear quarter', 2.5, 0.3], ['Top', Math.PI / 2, 1.45]] as [string, number, number][],
  };
  const angles = $('angles'), rides = $('rides');
  function modeUi() {
    angles.textContent = '';
    for (const a of inspect ? angleSets.free : angleSets.shop) { const b = document.createElement('button'); b.textContent = a[0]; b.onclick = () => { if (inspect) { yaw = a[1]; pitch = (a as [string, number, number])[2]; spin = false; } else carYaw = a[1]; b.blur(); }; angles.append(b); }
    if (inspect) { const b = document.createElement('button'); b.textContent = 'Turntable'; b.onclick = () => { spin = !spin; b.blur(); }; angles.append(b); }
    $('ridegrp').hidden = !inspect; $('shop').classList.toggle('inspect', inspect); $('inspect').setAttribute('aria-pressed', String(inspect));
    $('hint').innerHTML = inspect ? 'Drag to orbit, scroll to zoom. <kbd data-key="forward">W</kbd> <kbd data-key="reverse">S</kbd> thrust, <kbd data-key="left">A</kbd> <kbd data-key="right">D</kbd> steer, <kbd data-key="ride">Space</kbd> ride height.' : 'Drag the car to turn it on its cradles. Inspect gives you a free camera and lets it hover.';
    stage.hangar.visible = inspect; stage.catcher.visible = !inspect; stands.visible = !inspect; resize();
  }
  $('inspect').onclick = () => { inspect = !inspect; if (inspect) { spin = true; } modeUi(); $('inspect').blur(); };
  for (const r of ['low', 'medium', 'high'] as const) { const b = document.createElement('button'); b.dataset.r = r; b.textContent = r === 'medium' ? 'Mid' : r[0].toUpperCase() + r.slice(1); b.onclick = () => { save.settings.rideHeight = r; markDirty(); hud(); b.blur(); }; rides.append(b); }

  // ---- views
  function show(v: typeof view) {
    view = v;
    for (const id of ['workshop', 'track', 'saves'] as const) { $(id).hidden = id !== v; $(`tab-${id}`).setAttribute('aria-selected', String(id === v)); }
    if (v === 'workshop') $('shopcar').prepend(el);
    if (v === 'track') { const b = build(); $('carline').textContent = `Your car: #${b.number}, ${CHASSIS[b.chassis]}, ${MOUNTS[b.mount]}, ${b.emitters} emitters.`; }
    resize();
  }
  for (const id of ['workshop', 'track', 'saves'] as const) $(`tab-${id}`).onclick = () => show(id);

  // ---- test track
  let lastAi = false;
  function go(ai: boolean) {
    race?.dispose(); lastAi = ai; setPause(false);
    $('race').hidden = false; $('racecanvas').append(el);
    race = startRace({ edge: fieldEdge(save.career.adapt?.index ?? 0, save.career.league), onResult: ({ bestClean, build, track }) => { const idx = save.career.adapt?.index ?? 0, next = updateIndex(idx, paceIndex(parLap(track, build), bestClean)); if (next !== idx) { save.career.adapt = { index: next }; markDirty(); } }, layout: CIRCUITS[Number(($('circuit') as HTMLSelectElement).value) || 0], renderer, environment: scene.environment, build: clone(build()), driver: save.career.driver, ride: save.settings.rideHeight, ai, approach: 'balanced', read: input.read });
    sizeRace();
  }
  function leave() { race?.dispose(); race = null; $('race').hidden = true; setPause(false); show('track'); }
  function sizeRace() { if (!race) return; const w = $('racecanvas'); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(w.clientWidth, w.clientHeight, false); syncOutline(renderer); }
  new ResizeObserver(sizeRace).observe($('racecanvas'));
  const press = (id: string, f: () => void) => ($(id).onclick = () => { f(); $(id).blur(); });
  press('go-you', () => go(false)); press('go-ai', () => go(true)); press('again', () => go(lastAi)); press('leave', leave); press('quit', leave);
  press('who-you', () => race?.setAi(false)); press('who-ai', () => race?.setAi(true)); press('mute', () => race?.mute()); press('view', () => race?.cycleView()); press('fps', () => race?.toggleFps()); press('racepause', () => setPause(true));
  document.querySelectorAll<HTMLButtonElement>('#approaches button').forEach((b) => (b.onclick = () => { race?.setApproach(b.dataset.a as 'balanced'); b.blur(); }));
  const stands = new THREE.Group(); scene.add(stands);
  const steel = toon({ color: '#f0b030', spec: 0.6, size: 0.9 }), grey = toon({ color: '#4a5262', spec: 0.5, size: 0.92 });
  for (const z of [-1.1, 0.9]) {
    const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; stands.add(o); };
    put(new THREE.BoxGeometry(1.5, 0.1, 0.22), steel, 0, 0.75);
    for (const s of [-1, 1]) { put(new THREE.CylinderGeometry(0.06, 0.09, 0.72, 12), grey, s * 0.58, 0.37); put(new THREE.CylinderGeometry(0.22, 0.25, 0.06, 20), grey, s * 0.58, 0.03); }
  }

  function resize() {
    if (race) return;
    const box = el.parentElement!, w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); syncOutline(renderer);
    if (!inspect) {
      // Level camera with the principal point moved to the painted horizon, so car and room share one perspective.
      camera.fov = 41.6; camera.aspect = 1600 / 1140; camera.setViewOffset(1600, 1140, 0, 240, 1600, 900);
    } else { camera.clearViewOffset(); camera.fov = w / h < 1.2 ? 44 : 32; camera.aspect = w / h; }
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe($('shopcar'));

  // ---- pause, fullscreen, saving
  $('pausebtn').onclick = () => setPause(true); $('resume').onclick = () => setPause(false);
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });
  $('full').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { $('savestate').textContent = 'Fullscreen is not available here'; } };
  const backup = $<HTMLTextAreaElement>('backup'), note = (m: string) => ($('savemsg').textContent = m);
  async function doSave() { save.savedAt = Date.now(); dirty = false; backup.value = JSON.stringify(save); $('savestate').textContent = 'Saving…'; const m = await write(save); note(m); $('savestate').textContent = m.startsWith('Could not') ? 'Not saved' : 'Saved'; }
  $('savebtn').onclick = doSave;
  $('copy').onclick = async () => { backup.value = JSON.stringify(save); try { await navigator.clipboard.writeText(backup.value); note('Backup copied. Paste it into a text file to keep it.'); } catch { backup.select(); note('Copy is blocked here. The text is selected: press Ctrl+C or Cmd+C.'); } };
  $('restore').onclick = () => { const s = parseSave(backup.value.trim()); if (!s) return note('That text is not a complete save backup. Nothing was changed.'); save = s; markDirty(); refresh(); note('Backup loaded. Press Save to keep it.'); };

  $('loading').hidden = true; show('workshop'); modeUi(); refresh(); backup.value = JSON.stringify(save);
  $('savestate').textContent = save.savedAt ? 'Save loaded' : 'New game';
  readCloud().then((s) => { if (s && s.savedAt > save.savedAt && !dirty) { save = s; refresh(); $('savestate').textContent = 'Save loaded'; backup.value = JSON.stringify(s); } });

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (race) { race.frame(dt, paused); renderer.render(race.scene, race.camera); return; }
    const showing = view === 'workshop';
    if (paused || !showing || !car) { if (showing && paused) renderer.render(scene, camera); return; }
    t += dt; if (spin && inspect) yaw += dt * 0.22;
    car.update(t, dt, drive()); stage.key.intensity = LIGHT.keyPower * (inspect ? 1 : shop.sun(t) / 0.95); if (!inspect) shop.update(t);
    if (inspect) { const tx = 0, ty = 0.75; camera.position.set(tx + Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist); camera.lookAt(tx, ty, 0); car.group.position.set(0, 0, 0); car.group.rotation.y = 0; }
    else { camera.position.set(0, 2.05, 9.4); camera.rotation.set(0, 0, 0); car.group.position.set(-1.15, 0, 0); car.group.rotation.y = carYaw; }
    stands.position.copy(car.group.position); stands.rotation.y = car.group.rotation.y;
    renderer.render(scene, camera);
  });
}
start().catch((e) => { const l = $('loading'); l.hidden = false; l.textContent = 'The 3D view could not start. Check that hardware acceleration is on in your browser, then reload.'; console.error(e); });
