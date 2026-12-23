import * as THREE from 'three';
import { canvas } from './kit.ts';
import { INK } from './tokens.ts';
import { type Track, elevAt, sampleAt } from '../race/track.ts';
import { PIT, pitGeo } from '../race/pit.ts';

/** Who stops where: one entry per car in the race. */
export interface PitBox { bay: number; number: number; color: string; player: boolean }
export interface PitMarkState { /** a stop is wanted, or the player is on the pit road */ active: boolean; serving: boolean; /** metres along the lap from the player to their box */ dist: number; /** draw everything once, unseen, so showing it later never stalls a frame */ warm: boolean }
export interface PitBoxes { group: THREE.Group; update(time: number, st: PitMarkState): void }

const FONT = "'Chakra Petch', 'Arial Narrow', sans-serif", MINE = '#19e6d2', DONE = '#7bef6a';
const sm = (u: number) => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x); };

/** A strip on the ground from `a` to `b` metres along the lap; `edge(s)` gives the two lateral positions, `uv(s, i)` the texture coordinate. */
function strip(t: Track, a: number, b: number, ds: number, lift: number, edge: (s: number) => [number, number], uv: (s: number, i: number) => [number, number]) {
  const n = Math.max(1, Math.ceil((b - a) / ds)), pos: number[] = [], tex: number[] = [], idx: number[] = [];
  for (let j = 0; j <= n; j++) {
    const s = a + ((b - a) * j) / n, q = sampleAt(t, s), extra = s - Math.round(s / t.step) * t.step, lats = edge(s);
    for (let i = 0; i < 2; i++) { pos.push(q.x + q.tz * lats[i] + q.tx * extra, elevAt(t, s) + lift, q.z - q.tx * lats[i] + q.tz * extra); tex.push(...uv(s, i)); }
  }
  for (let j = 0; j < n; j++) { const p = j * 2; idx.push(p, p + 2, p + 1, p + 2, p + 3, p + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2)); g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

/** The painted boxes: one per car in its own colour with its number. The player's is solid teal and says so. */
function atlas(boxes: PitBox[]) {
  const W = 128, H = 208, N = PIT.boxes;
  const tex = canvas(W * N, H, (c) => {
    for (let k = 0; k < N; k++) {
      const b = boxes.find((x) => x.bay % N === k), x = k * W;
      if (b) { c.globalAlpha = b.player ? 0.92 : 0.62; c.fillStyle = b.player ? MINE : b.color; c.fillRect(x + 6, 6, W - 12, H - 12); c.globalAlpha = 1; }
      c.strokeStyle = '#fff3d6'; c.lineWidth = 9; c.strokeRect(x + 7, 7, W - 14, H - 14);
      c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(x + 1.5, 1.5, W - 3, H - 3);
      if (!b) continue;
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      const word = (text: string, y: number, size: number) => { c.font = `italic 700 ${size}px ${FONT}`; c.lineWidth = 9; c.strokeStyle = INK; c.strokeText(text, x + W / 2, y, W - 20); c.fillStyle = '#fff3d6'; c.fillText(text, x + W / 2, y, W - 20); };
      word(String(b.number), H * (b.player ? 0.4 : 0.5), 82);
      if (b.player) word('YOU', H * 0.76, 46);
    }
  });
  tex.anisotropy = 8; return tex;
}

export function buildPitBoxes(t: Track, boxes: PitBox[]): PitBoxes {
  const group = new THREE.Group(), g = pitGeo(t), rowS = g.sa + PIT.run, col = g.W + PIT.col, half = PIT.boxD / 2;
  const flat = (o: THREE.MeshBasicMaterialParameters, order = 0) => new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 - order, polygonOffsetUnits: -6 - order * 4, ...o });

  const paint = flat({ map: atlas(boxes) });
  for (let k = 0; k < PIT.boxes; k++) {
    const a = rowS + k * PIT.boxW + 0.5, b = a + PIT.boxW - 1;
    const m = new THREE.Mesh(strip(t, a, b, 3, 0.03, () => [-(col - half), -(col + half)], (s, i) => [(k + i) / PIT.boxes, (s - a) / (b - a)]), paint); m.renderOrder = 1; group.add(m);
  }

  const mine = boxes.find((b) => b.player);
  if (!mine) return { group, update() {} };
  const sc = rowS + ((mine.bay % PIT.boxes) + 0.5) * PIT.boxW, q = sampleAt(t, sc), y = elevAt(t, sc);
  // the marker: a projector pad in the box throwing a low wall of light round it, and (when a stop is on) a beam, an arrow, a sign and lit chevrons down the lane
  const mark = new THREE.Group(); mark.position.set(q.x - q.tz * col, y, q.z + q.tx * col); mark.rotation.y = Math.atan2(q.tx, q.tz); group.add(mark);
  const fade = canvas(64, 128, (c) => { const gr = c.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 128); c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(0, 118, 64, 10); });
  const wall = flat({ map: fade, color: MINE, opacity: 0.4 }), len = PIT.boxW - 1;
  const side = (w: number, x: number, z: number, ry: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.2), wall); m.position.set(x, 1.1, z); m.rotation.y = ry; m.renderOrder = 3; mark.add(m); };
  side(len, half, 0, Math.PI / 2); side(len, -half, 0, Math.PI / 2); side(PIT.boxD, 0, len / 2, 0); side(PIT.boxD, 0, -len / 2, 0);

  const beamMat = flat({ map: fade, color: MINE, opacity: 0, fog: false }), beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.7, 34, 20, 1, true), beamMat); beam.position.y = 17; beam.renderOrder = 4; mark.add(beam);
  const arrow = new THREE.Group(); mark.add(arrow);
  const head = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2, 4), new THREE.MeshBasicMaterial({ color: MINE, toneMapped: false, transparent: true })), ink = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.35, 4), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, toneMapped: false, transparent: true }));
  for (const m of [ink, head]) { m.rotation.x = Math.PI; arrow.add(m); }
  const signTex = canvas(512, 128, (c) => {
    c.fillStyle = INK; c.fillRect(0, 0, 512, 128); c.fillStyle = MINE; c.fillRect(8, 8, 496, 112);
    c.fillStyle = INK; c.font = `italic 700 70px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`YOUR BOX  ${mine.number}`, 256, 68, 470);
  });
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex, toneMapped: false, fog: false, depthWrite: false })); sign.scale.set(9, 2.25, 1); arrow.add(sign); sign.position.y = 2.9; sign.renderOrder = 6; head.renderOrder = ink.renderOrder = 5; // drawn after the beam, so it never washes over the words

  // chevrons down the fast lane, peeling into the box along the same line the car is driven on
  const chev = canvas(64, 128, (c) => { c.lineCap = 'butt'; c.lineJoin = 'miter'; for (const [w, col2] of [[30, INK], [18, '#ffffff']] as const) { c.strokeStyle = col2; c.lineWidth = w; c.beginPath(); c.moveTo(8, 84); c.lineTo(32, 46); c.lineTo(56, 84); c.stroke(); } });
  chev.wrapS = chev.wrapT = THREE.RepeatWrapping;
  const guideMat = flat({ map: chev, color: MINE, opacity: 0 }, 1);
  const path = (s: number) => -(g.W + PIT.fast + (PIT.col - PIT.fast) * sm((PIT.turnIn - (sc - s)) / (PIT.turnIn - 2)));
  const guide = new THREE.Mesh(strip(t, sc - 85, sc - 4, 2, 0.05, (s) => [path(s) + 1.3, path(s) - 1.3], (s, i) => [1 - i, s / 5]), guideMat); guide.renderOrder = 2; group.add(guide);

  let shown = 0, last = 0;
  return {
    group,
    update(time, st) {
      const dt = Math.min(0.1, Math.max(0, time - last)); last = time;
      shown += ((st.active || st.serving ? 1 : 0) - shown) * Math.min(1, dt * 7);
      const near = sm((Math.abs(st.dist) - 7) / 16), pulse = 0.5 + 0.5 * Math.sin(time * 5);
      wall.color.set(st.serving ? DONE : MINE); wall.opacity = 0.34 + shown * (0.34 + 0.2 * pulse);
      beamMat.opacity = shown * near * 0.55; guideMat.opacity = shown * (st.serving ? 0 : 0.95);
      const a = shown * near; (head.material as THREE.MeshBasicMaterial).opacity = a; (ink.material as THREE.MeshBasicMaterial).opacity = a; (sign.material as THREE.SpriteMaterial).opacity = a;
      arrow.position.y = 5.2 + Math.sin(time * 4) * 0.45; head.rotation.y = ink.rotation.y = time * 1.6;
      chev.offset.y = -(time * 1.8) % 1;
      beam.visible = st.warm || beamMat.opacity > 0.01; guide.visible = st.warm || guideMat.opacity > 0.01; arrow.visible = st.warm || a > 0.01;
    },
  };
}
