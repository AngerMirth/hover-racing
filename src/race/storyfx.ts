/**
 * The effects that belong to the opening only: the comic speed streaks that hang behind the cars while the race is held still,
 * and everything thrown about by the crash (a rolling dust cloud, wreckage, water out of the holed tank and the puddle it makes).
 * Pure presentation. Times passed in are world time, so slow motion slows all of it together.
 */
import * as THREE from 'three';
import { canvas, rng } from '../art/kit.ts';
import { outlineHull, toon } from '../art/toon.ts';
import { INK } from '../art/tokens.ts';

export interface Mover { x: number; y: number; z: number; heading: number }

export function createStoryFx(scene: THREE.Scene) {
  const root = new THREE.Group(); scene.add(root);
  const r = rng(77), V = () => new THREE.Vector3();

  // ---- speed streaks: tapered strokes trailing each car, turned to face the camera, redrawn "on twos" like hand-drawn ones
  const PER = 16, MAXCARS = 5, N = PER * MAXCARS;
  const strokes = (colour: string, opacity: number, order: number) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 9), 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.frustumCulled = false; m.renderOrder = order; m.visible = false; root.add(m); return m;
  };
  const ink = strokes(INK, 0.45, 4), white = strokes('#fffaf0', 0.92, 5);
  // where each stroke sits about its car: to one side (+ left), up, and how far behind it starts; its length and weight
  const lines = Array.from({ length: PER }, (_, i) => {
    const side = i % 2 ? 1 : -1, over = i % 5 === 4;
    return { lat: over ? (r() - 0.5) * 1.4 : side * (1.15 + r() * 1.15), up: over ? 0.95 + r() * 0.8 : -0.55 + r() * 1.35, back: -1.2 + r() * 3.4, len: 3 + r() * 5.4, w: 0.026 + r() * 0.046 };
  });
  const dir = V(), across = V(), head = V(), tail = V(), eye = V();
  let strength = 0;
  function streaks(cars: Mover[], camera: THREE.Camera, amount: number, time: number) {
    strength = amount;
    white.visible = ink.visible = amount > 0.02; if (!white.visible) return;
    (white.material as THREE.MeshBasicMaterial).opacity = 0.92 * amount; (ink.material as THREE.MeshBasicMaterial).opacity = 0.45 * amount;
    const frame = Math.floor(time * 12), wp = white.geometry.getAttribute('position') as THREE.BufferAttribute, ip = ink.geometry.getAttribute('position') as THREE.BufferAttribute;
    eye.copy(camera.position);
    for (let c = 0; c < MAXCARS; c++) for (let i = 0; i < PER; i++) {
      const k = (c * PER + i) * 3, car = cars[c];
      if (!car) { for (let j = 0; j < 3; j++) { wp.setXYZ(k + j, 0, -99, 0); ip.setXYZ(k + j, 0, -99, 0); } continue; }
      const q = lines[i], j1 = Math.sin(frame * 12.9898 + i * 78.233 + c * 37.7) * 43758.5453, n = j1 - Math.floor(j1), j2 = n * 31.7 - Math.floor(n * 31.7);
      dir.set(Math.sin(car.heading), 0, Math.cos(car.heading));
      head.set(car.x - dir.x * (q.back + n * 0.7) + dir.z * q.lat, car.y + q.up + (j2 - 0.5) * 0.12, car.z - dir.z * (q.back + n * 0.7) - dir.x * q.lat);
      tail.copy(head).addScaledVector(dir, -q.len * (0.65 + j2 * 0.7));
      across.copy(eye).sub(head).cross(dir).normalize();
      const w = q.w * (0.8 + n * 0.5) * Math.min(1, Math.max(0.0, (eye.distanceTo(head) - 1) / 9)); // thin away close to the lens, or one stroke fills the picture
      wp.setXYZ(k, head.x + across.x * w, head.y + across.y * w, head.z + across.z * w); wp.setXYZ(k + 1, head.x - across.x * w, head.y - across.y * w, head.z - across.z * w); wp.setXYZ(k + 2, tail.x, tail.y, tail.z);
      head.addScaledVector(dir, 0.14); tail.addScaledVector(dir, -0.3); const W = w * 2;
      ip.setXYZ(k, head.x + across.x * W, head.y + across.y * W, head.z + across.z * W); ip.setXYZ(k + 1, head.x - across.x * W, head.y - across.y * W, head.z - across.z * W); ip.setXYZ(k + 2, tail.x, tail.y, tail.z);
    }
    wp.needsUpdate = true; ip.needsUpdate = true;
  }

  // ---- the dust cloud: soft billows that boil out from the hit, hang, and thin away
  const puffTex = canvas(128, 128, (c) => {
    const q = rng(5);
    for (let i = 0; i < 26; i++) {
      const a = q() * 6.283, d = Math.sqrt(q()) * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, s = 14 + q() * 16;
      const gr = c.createRadialGradient(x - s * 0.25, y - s * 0.3, 1, x, y, s); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.7, 'rgba(208,200,190,.8)'); gr.addColorStop(1, 'rgba(190,180,168,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill();
    }
  });
  // (one of each thing that will appear later sits hidden from the start, so the graphics card has it ready and the hit does not stutter)
  { const ready = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false })); ready.visible = false; root.add(ready); }
  const puffs: { s: THREE.Sprite; v: THREE.Vector3; age: number; life: number; size: number; spin: number }[] = [];
  function cloud(at: THREE.Vector3, push: THREE.Vector3, n: number, spread: number, size: number, life: number) {
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, u = r(), out = V().set(Math.cos(a), 0, Math.sin(a)), tone = ['#c9a170', '#dcc096', '#b08a62', '#e6d3b0'][(r() * 4) | 0];
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: tone, transparent: true, depthWrite: false, opacity: 0, rotation: r() * 6.283 })); s.renderOrder = 6;
      s.position.copy(at).addScaledVector(out, u * spread * 0.55); s.position.y = Math.max(0.3, at.y + (r() - 0.45) * spread * 0.8); root.add(s);
      puffs.push({ s, v: out.multiplyScalar(spread * (0.8 + r() * 1.6)).addScaledVector(push, 0.3 + r() * 0.7).setY(r() * 2.2), age: -r() * 0.09, life: life * (0.7 + r() * 0.6), size: size * (0.65 + r() * 0.7), spin: (r() - 0.5) * 0.9 });
    }
  }

  // ---- wreckage: panels, shards, rings and spars that fly, tumble, bounce and lie where they fall
  const shapes = [
    new THREE.BoxGeometry(0.62, 0.05, 0.38), new THREE.BoxGeometry(0.16, 0.07, 0.9), new THREE.TetrahedronGeometry(0.2), new THREE.TorusGeometry(0.22, 0.05, 6, 14), new THREE.CylinderGeometry(0.17, 0.2, 0.52, 9), new THREE.ConeGeometry(0.09, 0.42, 4),
  ];
  const bits: { m: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3; rest: boolean }[] = [];
  function debris(at: THREE.Vector3, push: THREE.Vector3, n: number, colours: string[], spread = 1) {
    const mats = colours.map((c) => toon({ color: c, spec: 0.3 }));
    for (let i = 0; i < n; i++) {
      const gi = i < n * 0.4 ? (i % 2) : (r() * shapes.length) | 0, geo = shapes[gi], m = new THREE.Mesh(geo, mats[(r() * mats.length) | 0]), k = 0.45 + r() * 0.9;
      m.scale.setScalar(k); m.castShadow = true; if (k > 0.85) { const h = outlineHull([geo]); if (h) m.add(h); }
      m.position.copy(at); m.position.x += (r() - 0.5) * 1.4; m.position.z += (r() - 0.5) * 1.4; m.position.y += r() * 0.6; m.rotation.set(r() * 6, r() * 6, r() * 6); root.add(m);
      bits.push({ m, v: V().set((r() - 0.5) * 13 * spread, 2 + r() * 8.5, (r() - 0.5) * 13 * spread).addScaledVector(push, 0.35 + r() * 0.9), w: V().set((r() - 0.5) * 18, (r() - 0.5) * 18, (r() - 0.5) * 18), rest: false });
    }
  }

  // ---- water: jets out of the hole, falling, and a puddle that spreads where they land
  const DROPS = 440;
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.043, 0), new THREE.MeshBasicMaterial({ color: '#cdeeff', transparent: true, opacity: 0.9, toneMapped: false }), DROPS);
  drops.frustumCulled = false; drops.visible = false; root.add(drops);
  const water = Array.from({ length: DROPS }, () => ({ p: V().set(0, -99, 0), v: V(), live: false }));
  const pudTex = canvas(256, 256, (c) => {
    const q = rng(9); c.fillStyle = 'rgba(78,108,126,.82)';
    c.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.283, d = 92 + q() * 26 + Math.sin(a * 5) * 7; c.lineTo(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); } c.fill();
    for (let i = 0; i < 40; i++) { const a = q() * 6.283, d = 100 + q() * 26; c.beginPath(); c.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 1 + q() * 4, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(210,235,250,.65)'; c.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = q() * 6.283, d = q() * 62; c.beginPath(); c.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 8 + q() * 18, 2 + q() * 4, 0.3, 0, 7); c.stroke(); }
  });
  const puddle = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pudTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
  puddle.visible = false; root.add(puddle);
  let leak: null | { at: THREE.Vector3; n: THREE.Vector3; t: number } = null, emit = 0, next = 0;
  const spray = (p: THREE.Vector3, v: THREE.Vector3) => { const d = water[next++ % DROPS]; d.p.copy(p); d.v.copy(v); d.live = true; };
  /** the tank is holed at `at`, facing `n`; `lie` is where the water collects */
  function gush(at: THREE.Vector3, n: THREE.Vector3, lie: THREE.Vector3) {
    leak = { at: at.clone(), n: n.clone().normalize(), t: 0 }; drops.visible = puddle.visible = true; puddle.position.set(lie.x, 0.03, lie.z);
    const side = V().set(n.z, 0, -n.x);
    for (let i = 0; i < 220; i++) spray(at, V().copy(n).multiplyScalar(2 + r() * 8).addScaledVector(side, (r() - 0.5) * 9).setY(r() * 7));
  }
  /** someone's boots hit the puddle */
  function splash(x: number, z: number) { for (let i = 0; i < 45; i++) { const a = r() * 6.283; spray(V().set(x, 0.08, z), V().set(Math.cos(a) * (0.6 + r() * 2), 1 + r() * 2.6, Math.sin(a) * (0.6 + r() * 2))); } }

  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), sc = V(), up = V().set(0, 1, 0);
  function tick(dt: number) {
    if (dt <= 0) return;
    for (const p of puffs) {
      if (!p.s.visible) continue; p.age += dt; if (p.age < 0) continue;
      if (p.age >= p.life) { p.s.visible = false; continue; }
      const f = p.age / p.life; p.s.position.addScaledVector(p.v, dt); const drag = Math.exp(-4.5 * dt); p.v.x *= drag; p.v.z *= drag; p.v.y = p.v.y * drag + 0.35 * dt;
      const sz = p.size * (0.35 + 0.65 * Math.min(1, p.age / 0.16) + 0.5 * f); p.s.scale.set(sz, sz, 1);
      const m = p.s.material; m.opacity = Math.min(1, p.age / 0.05) * (f < 0.45 ? 1 : 1 - (f - 0.45) / 0.55); m.rotation += p.spin * dt;
    }
    for (const b of bits) {
      if (b.rest) continue; b.v.y -= 17 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += b.w.x * dt; b.m.rotation.y += b.w.y * dt; b.m.rotation.z += b.w.z * dt;
      const floor = 0.06 * b.m.scale.y;
      if (b.m.position.y < floor) {
        b.m.position.y = floor; b.v.y = Math.abs(b.v.y) * 0.34; b.v.x *= 0.62; b.v.z *= 0.62; b.w.multiplyScalar(0.55);
        if (b.v.length() < 1.2) { b.rest = true; const g = b.m.geometry.type; if (g !== 'TetrahedronGeometry') b.m.rotation.set(g === 'TorusGeometry' ? Math.PI / 2 : 0, b.m.rotation.y, g === 'CylinderGeometry' || g === 'ConeGeometry' ? Math.PI / 2 : 0); }
      }
    }
    if (leak) {
      leak.t += dt; emit += dt * Math.max(90, 260 - leak.t * 50);
      const n = leak.n, side = V().set(n.z, 0, -n.x), press = Math.max(0.35, 1 - leak.t * 0.09);
      while (emit >= 1) { // two hard jets either side of the nose, and a slop over the bottom of the hole
        emit -= 1; const jet = r() < 0.66 ? (r() < 0.5 ? 1 : -1) : 0;
        spray(V().copy(leak.at).addScaledVector(side, jet * 0.38).setY(leak.at.y + (jet ? 0.12 : -0.28)), V().copy(n).multiplyScalar((jet ? 3.4 : 1.3) * press + r() * 0.7).addScaledVector(side, jet * (1.9 * press + r() * 0.6) + (r() - 0.5) * 0.5).setY(jet ? 1.7 * press + r() * 0.8 : r() * 0.5));
      }
      const s = 1 + 6.5 * (1 - Math.exp(-leak.t * 0.55)); puddle.scale.set(s, 1, s);
    }
    water.forEach((d, i) => {
      if (d.live) { d.v.y -= 11 * dt; d.p.addScaledVector(d.v, dt); if (d.p.y < 0.05) { d.live = false; d.p.y = -99; } }
      const speed = d.v.length(); q4.setFromUnitVectors(up, sc.copy(d.v).normalize()); sc.set(1, 1 + Math.min(3, speed * 0.34), 1); if (!d.live) sc.set(0, 0, 0);
      drops.setMatrixAt(i, m4.compose(d.p, q4, sc));
    });
    drops.instanceMatrix.needsUpdate = true;
  }

  return { streaks, get streakStrength() { return strength; }, cloud, debris, gush, splash, tick, dispose() { root.removeFromParent(); } };
}
export type StoryFx = ReturnType<typeof createStoryFx>;
