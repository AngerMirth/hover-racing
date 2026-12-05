import * as THREE from 'three';
import type { CarBuild, SaveGame } from '../core/types.ts';
import { CHASSIS, CONTROLS, ENGINES, LIVERIES, MOUNTS, PANELS, PRESETS, clone, newSave, nextRide, parseSave } from '../core/build.ts';
import { buildCar, type CarModel } from '../art/car.ts';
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
let dirty = false, paused = false, damaged = false, view: 'hangar' | 'workshop' | 'track' | 'saves' = 'hangar';
const build = () => save.career.team.entries[0].build;

async function start() {
  await Promise.race([Promise.all([document.fonts.load("italic 700 40px 'Chakra Petch'"), document.fonts.load("700 40px 'Chakra Petch'")]), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
  applyTokens(); const stage = createStage(), { renderer, scene, camera } = stage; (window as unknown as { __hover: unknown }).__hover = { renderer, scene };
  const shop = workshopArt($('shop'));
  let car: CarModel | null = null, t = 0, yaw = 0.72, pitch = 0.27, dist = 9.4, spin = true;
  const rebuild = () => { car?.dispose(); if (car) scene.remove(car.group); car = buildCar(build(), damaged); scene.add(car.group); car.update(t, 1, drive()); };
  let race: ReturnType<typeof startRace> | null = null;
  const input = createInput({ ride: () => { if (race) return race.cycleRide(nextRide); save.settings.rideHeight = nextRide(save.settings.rideHeight); markDirty(); hud(); }, pause: () => setPause(!paused), paused: () => paused });
  const drive = () => ({ ride: save.settings.rideHeight, ...input.read(), parked: view === 'workshop' });

  function setPause(v: boolean) { paused = v; race?.pause(v); $('quit').hidden = !race; $('pause').hidden = !v; input.clear(); document.body.classList.toggle('paused', v); if (v) $('resume').focus(); else (document.activeElement as HTMLElement | null)?.blur(); }
  function markDirty() { dirty = true; $('savestate').textContent = 'Unsaved changes'; }
  function hud() {
    const b = build(), p = PANELS[b.mount];
    $('ride').textContent = save.settings.rideHeight;
    $('facts').innerHTML = '';
    for (const [k, v] of [['Side protection', p.text], ['Cooling', `${ENGINES[b.engines[0]].teuPerEngine + ENGINES[b.engines[1]].teuPerEngine} Thermal Exchanger Units fitted`], ['Lift', `${b.emitters} matched emitters`]]) {
      const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; $('facts').append(dt, dd);
    }
  }

  // ---- parts bench
  const selects: [string, string, [string, string][], (b: CarBuild) => string, (b: CarBuild, v: string) => void][] = [
    ['finish', 'Finish', [['feeder', 'Feeder league'], ['league1', 'League One']], (b) => b.finish, (b, v) => (b.finish = v as CarBuild['finish'])],
    ['chassis', 'Chassis', Object.entries(CHASSIS), (b) => b.chassis, (b, v) => (b.chassis = v as CarBuild['chassis'])],
    ['mount', 'Engine mount', Object.entries(MOUNTS), (b) => b.mount, (b, v) => (b.mount = v as CarBuild['mount'])],
    ['eng0', 'Left engine', Object.entries(ENGINES).map(([k, v]) => [k, v.name]), (b) => b.engines[0], (b, v) => (b.engines[0] = v as CarBuild['engines'][0])],
    ['eng1', 'Right engine', Object.entries(ENGINES).map(([k, v]) => [k, v.name]), (b) => b.engines[1], (b, v) => (b.engines[1] = v as CarBuild['engines'][1])],
    ['emit', 'Emitters', [4, 5, 6, 7, 8].map((n) => [String(n), `${n} emitters`]), (b) => String(b.emitters), (b, v) => (b.emitters = Number(v) as CarBuild['emitters'])],
    ['ctrl', 'Control surfaces', Object.entries(CONTROLS), (b) => b.control, (b, v) => (b.control = v as CarBuild['control'])],
    ['livery', 'Livery', Object.entries(LIVERIES).map(([k, v]) => [k, v.name]), (b) => b.livery, (b, v) => (b.livery = v)],
  ];
  const syncs: (() => void)[] = [];
  for (const [id, label, opts, get, set] of selects) {
    const l = document.createElement('label'), s = document.createElement('select'); l.textContent = label; s.id = id;
    for (const [v, n] of opts) s.add(new Option(n, v));
    // In the car's own frame +x is its left, so engine 0 is the left engine in side-by-side mounts.
    s.onchange = () => { set(build(), s.value); markDirty(); rebuild(); hud(); presetMarks(); };
    l.append(s); $('parts').append(l); syncs.push(() => { s.value = get(build()); if (id === 'eng0') l.firstChild!.textContent = build().mount === 'stacked' ? 'Lower engine' : 'Left engine'; if (id === 'eng1') $(id).parentElement!.firstChild!.textContent = build().mount === 'stacked' ? 'Upper engine' : 'Right engine'; });
  }
  for (const [k, name] of [['frontWing', 'Front wing'], ['canards', 'Canards'], ['fenders', 'Fenders'], ['rearWing', 'Rear wing'], ['winglets', 'Winglets'], ['diffuser', 'Diffuser']] as const) {
    const l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.id = k;
    c.onchange = () => { build().aero[k] = c.checked; markDirty(); rebuild(); presetMarks(); };
    l.append(c, name); $('aero').append(l); syncs.push(() => (c.checked = build().aero[k]));
  }
  const presetMarks = () => document.querySelectorAll<HTMLButtonElement>('#presets button').forEach((x) => x.setAttribute('aria-pressed', String(JSON.stringify(PRESETS.find((p) => p.id === x.dataset.id)!.build) === JSON.stringify(build()))));
  const refresh = () => { for (const f of syncs) f(); hud(); presetMarks(); rebuild(); };
  for (const p of PRESETS) {
    const b = document.createElement('button'); b.dataset.id = p.id; b.innerHTML = `<b></b><span></span>`; b.querySelector('b')!.textContent = p.name; b.querySelector('span')!.textContent = p.note;
    b.onclick = () => { save.career.team.entries[0].build = clone(p.build); markDirty(); refresh(); }; $('presets').append(b);
  }
  $<HTMLInputElement>('damage').onchange = (e) => { damaged = (e.target as HTMLInputElement).checked; rebuild(); };

  // ---- camera
  const host = $('viewport'), el = renderer.domElement;
  let drag: { x: number; y: number } | null = null;
  el.addEventListener('pointerdown', (e) => { if (view !== 'hangar' || paused) return; drag = { x: e.clientX, y: e.clientY }; spin = false; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (!drag || paused) return; yaw -= (e.clientX - drag.x) * 0.008; pitch = Math.min(1.45, Math.max(-0.02, pitch + (e.clientY - drag.y) * 0.006)); drag = { x: e.clientX, y: e.clientY }; });
  el.addEventListener('pointerup', () => (drag = null)); el.addEventListener('pointercancel', () => (drag = null));
  el.addEventListener('wheel', (e) => { if (view !== 'hangar' || paused) return; e.preventDefault(); dist = Math.min(18, Math.max(6, dist + e.deltaY * 0.008)); }, { passive: false });
  for (const [name, y, p] of [['Front quarter', 0.72, 0.27], ['Side', Math.PI / 2, 0.08], ['Rear quarter', 2.5, 0.3], ['Top', Math.PI / 2, 1.45]] as const) {
    const b = document.createElement('button'); b.textContent = name; b.onclick = () => { yaw = y; pitch = p; spin = false; }; $('angles').append(b);
  }
  const turn = document.createElement('button'); turn.textContent = 'Turntable'; turn.onclick = () => (spin = !spin); $('angles').append(turn);

  // ---- views
  function show(v: typeof view) {
    view = v;
    for (const id of ['hangar', 'workshop', 'track', 'saves'] as const) { $(id).hidden = id !== v; $(`tab-${id}`).setAttribute('aria-selected', String(id === v)); }
    if (v === 'hangar' || v === 'workshop') (v === 'hangar' ? host : $('shopcar')).prepend(el);
    if (v === 'track') { const b = build(); $('carline').textContent = `Your car: #${b.number}, ${CHASSIS[b.chassis]}, ${MOUNTS[b.mount]}, ${b.emitters} emitters.`; }
    stage.hangar.visible = v === 'hangar'; stage.catcher.visible = v === 'workshop'; $('stand').hidden = true;
    stands.visible = v === 'workshop'; resize();
  }
  for (const id of ['hangar', 'workshop', 'track', 'saves'] as const) $(`tab-${id}`).onclick = () => show(id);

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
  const steel = new THREE.MeshStandardMaterial({ color: '#e0a126', metalness: 0.6, roughness: 0.45 }), grey = new THREE.MeshStandardMaterial({ color: '#3a404a', metalness: 0.8, roughness: 0.45 });
  for (const z of [-1.1, 0.9]) {
    const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; stands.add(o); };
    put(new THREE.BoxGeometry(1.5, 0.1, 0.22), steel, 0, 0.75);
    for (const s of [-1, 1]) { put(new THREE.CylinderGeometry(0.06, 0.09, 0.72, 12), grey, s * 0.58, 0.37); put(new THREE.CylinderGeometry(0.22, 0.25, 0.06, 20), grey, s * 0.58, 0.03); }
  }

  function resize() {
    if (race) return;
    const box = el.parentElement!, w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); syncOutline(renderer);
    if (view === 'workshop') {
      // Level camera with the principal point moved to the painted horizon, so car and room share one perspective.
      camera.fov = 41.6; camera.aspect = 1600 / 1140; camera.setViewOffset(1600, 1140, 0, 240, 1600, 900);
    } else { camera.clearViewOffset(); camera.fov = w / h < 1.2 ? 44 : 32; camera.aspect = w / h; }
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host); new ResizeObserver(resize).observe($('shopcar'));

  // ---- pause, fullscreen, saving
  $('pausebtn').onclick = () => setPause(true); $('resume').onclick = () => setPause(false);
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });
  $('full').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { $('savestate').textContent = 'Fullscreen is not available here'; } };
  const backup = $<HTMLTextAreaElement>('backup'), note = (m: string) => ($('savemsg').textContent = m);
  async function doSave() { save.savedAt = Date.now(); dirty = false; backup.value = JSON.stringify(save); $('savestate').textContent = 'Saving…'; const m = await write(save); note(m); $('savestate').textContent = m.startsWith('Could not') ? 'Not saved' : 'Saved'; }
  $('savebtn').onclick = doSave;
  $('copy').onclick = async () => { backup.value = JSON.stringify(save); try { await navigator.clipboard.writeText(backup.value); note('Backup copied. Paste it into a text file to keep it.'); } catch { backup.select(); note('Copy is blocked here. The text is selected: press Ctrl+C or Cmd+C.'); } };
  $('restore').onclick = () => { const s = parseSave(backup.value.trim()); if (!s) return note('That text is not a complete save backup. Nothing was changed.'); save = s; markDirty(); refresh(); note('Backup loaded. Press Save to keep it.'); };

  $('loading').hidden = true; show('hangar'); refresh(); backup.value = JSON.stringify(save);
  $('savestate').textContent = save.savedAt ? 'Save loaded' : 'New game';
  readCloud().then((s) => { if (s && s.savedAt > save.savedAt && !dirty) { save = s; refresh(); $('savestate').textContent = 'Save loaded'; backup.value = JSON.stringify(s); } });

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (race) { race.frame(dt, paused); renderer.render(race.scene, race.camera); return; }
    const showing = view === 'hangar' || view === 'workshop';
    if (paused || !showing || !car) { if (showing && paused) renderer.render(scene, camera); return; }
    t += dt; if (spin && view === 'hangar') yaw += dt * 0.22;
    car.update(t, dt, drive()); stage.key.intensity = LIGHT.keyPower * (view === 'workshop' ? shop.sun(t) / 0.95 : 1); if (view === 'workshop') shop.update(t);
    if (view === 'hangar') { const tx = 0, ty = 0.75; camera.position.set(tx + Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist); camera.lookAt(tx, ty, 0); car.group.position.set(0, 0, 0); car.group.rotation.y = 0; }
    else { camera.position.set(0, 2.05, 9.4); camera.rotation.set(0, 0, 0); car.group.position.set(-1.15, 0, 0); car.group.rotation.y = 0.8; }
    stands.position.copy(car.group.position); stands.rotation.y = car.group.rotation.y;
    renderer.render(scene, camera);
  });
}
start().catch((e) => { const l = $('loading'); l.hidden = false; l.textContent = 'The 3D view could not start. Check that hardware acceleration is on in your browser, then reload.'; console.error(e); });
