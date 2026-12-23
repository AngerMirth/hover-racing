/**
 * Draws the shots in shots.ts with the game's own track, car model and materials, writes the lesson's captions over them and hands each frame back as a JPEG.
 * Driven by render.mjs; not part of the game.
 */
import * as THREE from 'three';
import { buildCar, damageSig } from '../../src/art/car.ts';
import { createStage } from '../../src/art/stage.ts';
import { syncOutline } from '../../src/art/toon.ts';
import { bakeFarShadow } from '../../src/race/farshadow.ts';
import { ahead, boxS } from '../../src/race/pit.ts';
import { groundHeight, roughness, sampleAt } from '../../src/race/track.ts';
import { SHADOW_DIST, SHADOW_HALF, SHADOW_MAP, SUN, buildTrackScene } from '../../src/race/view.ts';
import font from '@fontsource/chakra-petch/files/chakra-petch-latin-700-normal.woff2?url';
import { PIT_BAY, PLAYER, SHOTS, TRACK, type Frame, type Look } from './shots.ts';

const W = 960, H = 540, out = document.getElementById('out') as HTMLCanvasElement, c2 = out.getContext('2d')!;
const stage = createStage(), renderer = stage.renderer; renderer.setPixelRatio(1); renderer.setSize(W, H, false); syncOutline(renderer);
let view: ReturnType<typeof buildTrackScene>, model: ReturnType<typeof buildCar> | null = null, sig = '', frames: Generator<Frame>, t = 0, wasAir = false;
const camera = new THREE.PerspectiveCamera(30, W / H, 0.5, 1500), target = new THREE.Vector3(), side = new THREE.Vector3();

// ---- what is written over the picture, on a 480 x 270 sheet
const INK = '#14121f', CREAM = '#fff3d6', AMBER = '#e2a336', RED = '#ff5a48';
function box(x: number, y: number, w: number, h: number, fill: string, r = 4) { c2.beginPath(); c2.roundRect(x, y, w, h, r); c2.fillStyle = fill; c2.fill(); c2.lineWidth = 2.5; c2.strokeStyle = INK; c2.stroke(); }
function label(text: string, x: number, y: number, colour = CREAM, size = 14) {
  c2.font = `700 ${size}px "Chakra Petch"`; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.lineJoin = 'round'; c2.lineWidth = 4; c2.strokeStyle = INK; c2.strokeText(text, x, y); c2.fillStyle = colour; c2.fillText(text, x, y);
}
const key = (k: string, x: number, y: number, on: boolean, w = 30) => { box(x, y, w, 28, on ? AMBER : 'rgba(27,34,46,.9)', 3); label(k, x + w / 2, y + 15, on ? '#fff' : CREAM, 13); };
function overlay(l: Look) {
  c2.setTransform(2, 0, 0, 2, 0, 0);
  if (l.keys) { key('W', 414, 178, l.keys.w); key('A', 380, 210, l.keys.a); key('S', 414, 210, l.keys.s); key('D', 448, 210, l.keys.d); }
  if (l.ride) { key('Space', 16, 16, l.ride.space, 70); (['high', 'medium', 'low'] as const).forEach((r, i) => { const on = r === l.ride!.now; box(390, 16 + i * 30, 74, 26, on ? AMBER : 'rgba(27,34,46,.9)', 3); label(r === 'medium' ? 'MID' : r.toUpperCase(), 427, 30 + i * 30, on ? '#fff' : CREAM, 13); }); }
  if (l.pit) key('B', 16, 16, l.pit.b, 34);
  if (l.banner) label(l.banner.text, 240, 52, l.banner.bad ? RED : AMBER, 19);
  label(l.caption, 240, 252, CREAM, 14);
  if (l.fade) { c2.globalAlpha = Math.min(1, l.fade); c2.fillStyle = INK; c2.fillRect(0, 0, 480, 270); c2.globalAlpha = 1; }
  c2.setTransform(1, 0, 0, 1, 0, 0);
}

let jumped = false;
function draw({ car: c, look: f, dt }: Frame) {
  t += dt; const l = jumped ? { ...f, cut: true } : f; jumped = false;
  const now = damageSig(c.dmg);
  if (!model || now !== sig) { if (model) { view.scene.remove(model.group); model.dispose(); } model = buildCar(PLAYER, c.dmg); sig = now; view.scene.add(model.group); }
  const ground = groundHeight(TRACK, c.s, c.lat), speed = Math.hypot(c.vx, c.vz), slope = Math.atan2(groundHeight(TRACK, c.s + 2, c.lat) - groundHeight(TRACK, c.s - 2, c.lat), 4);
  model.group.position.set(c.x, ground, c.z); model.group.rotation.y = c.heading; model.setOutline(true);
  model.update(t, l.cut ? 1 : dt, { ride: c.ride, steer: c.steer, throttle: c.throttle, altitude: c.y - ground, pitch: -Math.max(-0.2, Math.min(0.2, slope)), fx: 1 });
  const k = l.cut ? 1 : 1 - Math.exp(-6 * dt);
  if (l.view === 'top') {
    const want = new THREE.Vector3(c.x + c.vx * 0.3, ground, c.z + c.vz * 0.3); target.lerp(want, k);
    const height = l.size / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
    camera.up.set(l.up![0], 0, l.up![1]); camera.position.set(target.x, target.y + height, target.z); camera.lookAt(target);
  } else {
    const p = sampleAt(TRACK, c.s), to = new THREE.Vector3(-p.tz, 0, p.tx); if (l.cut) side.copy(to); else side.lerp(to, k).normalize();
    target.set(c.x, ground + 0.9, c.z); camera.up.set(0, 1, 0);
    camera.position.set(c.x + side.x * l.size, ground + 2.1, c.z + side.z * l.size); camera.lookAt(target);
  }
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  view.follow(camera.position); view.update(t); view.tick(dt); view.lens(renderer.domElement.height, camera.fov);
  view.pits.update(t, { active: !!l.pit && (c.wantPit || c.road), serving: !!c.pit, dist: ahead(TRACK, c.s, boxS(TRACK, c.bay)), warm: false });
  if (wasAir && !c.airborne) view.dust(c.x, c.ground + 0.1, c.z, c.vx * 0.3, c.vz * 0.3, 12, 1); wasAir = c.airborne;
  const rough = roughness(TRACK, c.s, c.lat), want = (rough > 0.05 ? 24 * rough : 0) + c.compression * 10;
  if (speed > 12 && Math.random() < want * dt) view.dust(c.x - c.vx * 0.05, c.ground + 0.1, c.z - c.vz * 0.05, c.vx, c.vz, 1, 0);
  { // the shadow box follows the car in whole shadow-map texels, so static shadows never crawl
    const sl = SUN.length(), lx = SUN.x / sl, ly = SUN.y / sl, lz = SUN.z / sl, rl = Math.hypot(lz, lx) || 1, rx = lz / rl, rz = -lx / rl, ux = ly * rz, uy = lz * rx - lx * rz, uz = -ly * rx, texel = (2 * SHADOW_HALF) / SHADOW_MAP;
    let x = c.x, y = c.y - 1, z = c.z; const a1 = x * rx + z * rz, a2 = x * ux + y * uy + z * uz, d1 = Math.round(a1 / texel) * texel - a1, d2 = Math.round(a2 / texel) * texel - a2;
    x += rx * d1 + ux * d2; y += uy * d2; z += rz * d1 + uz * d2; view.key.position.set(x + lx * SHADOW_DIST, y + ly * SHADOW_DIST, z + lz * SHADOW_DIST); view.key.target.position.set(x, y, z);
  }
  renderer.render(view.scene, camera);
  c2.drawImage(renderer.domElement, 0, 0, W, H);
  overlay(l);
}

const api = {
  ready: (async () => { const f = new FontFace('Chakra Petch', `url(${font})`, { weight: '700' }); await f.load(); document.fonts.add(f); view = buildTrackScene(TRACK, stage.scene.environment, [{ bay: PIT_BAY, number: PLAYER.number, player: true }]); bakeFarShadow(renderer, view.scene, TRACK, SUN); })(),
  begin(name: keyof typeof SHOTS) { frames = SHOTS[name](); t = 0; },
  /** `skip` steps the shot without drawing (for trying single frames) */
  next(skip = false): string | null { const f = frames.next(); if (f.done) return null; if (skip) { t += f.value.dt; jumped = true; return ''; } draw(f.value); return out.toDataURL('image/jpeg', 0.93); },
};
(window as unknown as { clips: typeof api }).clips = api;
