import * as THREE from 'three';
import { canvas, rng } from '../art/kit.ts';
import { type Track, elevAt, groundHeight, halfAt, sampleAt, project } from './track.ts';

const FONT = "'Chakra Petch', 'Arial Narrow', sans-serif";
const repeat = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

/** A strip following the track. at(s, i) returns [lateral, height] for across-step i. */
function ribbon(t: Track, from: number, to: number, across: number, ds: number, at: (s: number, i: number) => [number, number], vScale: number, m: THREE.Material) {
  const n = Math.max(1, Math.ceil((to - from) / ds)), pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= n; j++) {
    const s = from + ((to - from) * j) / n, a = sampleAt(t, s), extra = s - Math.round(s / t.step) * t.step;
    for (let i = 0; i <= across; i++) { const [lat, y] = at(s, i); pos.push(a.x + a.tz * lat + a.tx * extra, y, a.z - a.tx * lat + a.tz * extra); uv.push(i / across, s / vScale); }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < across; i++) { const p = j * (across + 1) + i, q = p + across + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; return o;
}

const board = (text: string, bg: string, fg: string, w = 512, h = 96) => canvas(w, h, (c) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = `italic 700 ${h * 0.62}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2, w - 30); c.fillStyle = '#12151b'; c.fillRect(0, 0, w, 6); c.fillRect(0, h - 6, w, 6); });

export function buildTrackScene(t: Track, environment: THREE.Texture | null) {
  const scene = new THREE.Scene(), r = rng(7);
  scene.environment = environment; scene.environmentIntensity = 0.55;
  scene.background = canvas(8, 512, (c) => { const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#0d1330'); g.addColorStop(0.34, '#3a2c5e'); g.addColorStop(0.47, '#b5566b'); g.addColorStop(0.52, '#e08a5a'); g.addColorStop(0.62, '#4a3550'); g.addColorStop(1, '#1a1c28'); c.fillStyle = g; c.fillRect(0, 0, 8, 512); });
  scene.fog = new THREE.Fog('#5a3a58', 130, 620);
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o });
  const lit = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false });

  const key = new THREE.DirectionalLight('#ffd9b0', 2.1); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 80 }); key.shadow.normalBias = 0.03;
  scene.add(key, key.target, new THREE.HemisphereLight('#7fa6ff', '#3a2430', 0.9));

  const gridTex = repeat(canvas(256, 256, (c) => { c.fillStyle = '#242a35'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#3a4354'; c.lineWidth = 4; c.strokeRect(0, 0, 256, 256); for (let i = 0; i < 300; i++) { c.fillStyle = r() > 0.5 ? '#2c3340' : '#1d222c'; c.fillRect(r() * 256, r() * 256, 6, 6); } }));
  gridTex.repeat.set(220, 220);
  // the lowest road sets the level of the surrounding land; embankments and verges rise from it to the road
  const gy = Math.min(0, ...t.elev) - 0.08, xs = t.samples.map((q) => q.x), zs = t.samples.map((q) => q.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), std({ map: gridTex, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.set(cx, gy, cz); scene.add(ground);

  const asphalt = repeat(canvas(512, 512, (c) => {
    c.fillStyle = '#30353f'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) { c.fillStyle = r() > 0.5 ? '#3a404b' : '#272b34'; c.fillRect(r() * 512, r() * 512, 3, 3 + r() * 6); }
    c.fillStyle = '#f2a900'; c.fillRect(8, 0, 10, 512); c.fillRect(494, 0, 10, 512);
    c.fillStyle = '#e9edf3'; for (let y = 0; y < 512; y += 64) { c.fillRect(168, y + 8, 5, 28); c.fillRect(339, y + 8, 5, 28); } // short lane dashes every 3 m
    c.fillStyle = 'rgba(233,237,243,.55)'; for (let y = 0; y < 512; y += 32) { c.fillRect(24, y + 4, 14, 5); c.fillRect(474, y + 4, 14, 5); } // edge ticks every 1.5 m
    c.fillStyle = 'rgba(255,255,255,.1)'; for (let y = 0; y < 512; y += 128) c.fillRect(44, y + 96, 424, 7); // faint cross bands every 6 m
    c.fillStyle = 'rgba(255,255,255,.13)'; c.fillRect(20, 440, 472, 16);
  }));
  const core = (s: number) => Math.min(t.core, halfAt(t, s));
  scene.add(ribbon(t, 0, t.length, 8, 2, (s, i) => { const h = core(s); return [h - (i / 8) * h * 2, elevAt(t, s)]; }, 24, std({ map: asphalt, roughness: 0.78 })));
  // runoff: paved recovery area between the racing surface and the barrier, wide where a mistake is likely
  const runoffTex = repeat(canvas(256, 256, (c) => { c.fillStyle = '#3a4650'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 2500; i++) { c.fillStyle = r() > 0.5 ? '#44515c' : '#303a43'; c.fillRect(r() * 256, r() * 256, 3, 3 + r() * 5); } c.strokeStyle = 'rgba(196,72,58,.35)'; c.lineWidth = 9; for (let k = -256; k < 512; k += 64) { c.beginPath(); c.moveTo(k, 256); c.lineTo(k + 256, 0); c.stroke(); } }));
  for (const side of [1, -1]) scene.add(ribbon(t, 0, t.length, 1, 3, (s, i) => [side * (core(s) + i * (halfAt(t, s) - core(s))), elevAt(t, s) - 0.01], 14, std({ map: runoffTex, roughness: 0.9 })));
  // raised kerbs at the inside edge of the racing surface through corners (painted for now; they do not yet act on the car)
  const kerbTex = repeat(canvas(32, 64, (c) => { c.fillStyle = '#d6d2c8'; c.fillRect(0, 0, 32, 64); c.fillStyle = '#c0392b'; c.fillRect(0, 0, 32, 32); }));
  for (let i = 0, from = -1; i <= t.samples.length; i++) {
    const q = t.samples[i % t.samples.length], on = i < t.samples.length && Math.abs(q.k) > 1 / 240 && halfAt(t, q.s) > t.core + 1.5;
    if (on && from < 0) from = i; if ((!on || i === t.samples.length) && from >= 0) {
      const a = t.samples[from].s, b = t.samples[i - 1].s, side = Math.sign(t.samples[from + Math.floor((i - from) / 2)].k);
      if (b - a > 14) scene.add(ribbon(t, a, b, 1, 2, (s, k) => [side * (core(s) + 0.1 + k * 1.5), elevAt(t, s) + 0.05], 6, std({ map: kerbTex, roughness: 0.6 })));
      from = -1;
    }
  }
  // verges: a level shelf for the lamp posts and boards, then an embankment down to the land
  for (const side of [1, -1]) scene.add(ribbon(t, 0, t.length, 2, 4, (s, i) => { const h = halfAt(t, s), e = elevAt(t, s), drop = Math.max(10, (e - gy) * 3); return [side * (h + [0, 7, 7 + drop][i]), i === 2 ? gy : e - 0.02]; }, 20, std({ color: '#262c37', roughness: 1 })));

  const chevrons = repeat(canvas(256, 256, (c) => { c.fillStyle = '#20242c'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#ffb21e'; for (let y = 0; y < 256; y += 85) { c.beginPath(); c.moveTo(0, y); c.lineTo(128, y + 55); c.lineTo(256, y); c.lineTo(256, y + 30); c.lineTo(128, y + 85); c.lineTo(0, y + 30); c.fill(); } }));
  chevrons.repeat.set(4, 1);
  for (const j of t.jumps) {
    const a = Math.max(-halfAt(t, j.s), j.latMin), b = Math.min(halfAt(t, j.s), j.latMax), ramp = std({ map: chevrons, color: '#d9b48a', roughness: 0.85 });
    scene.add(ribbon(t, j.s, j.s + j.length, 8, 1, (s, i) => { const lat = b - (i / 8) * (b - a); return [lat, groundHeight(t, Math.min(s, j.s + j.length - 0.001), lat) + 0.03]; }, 9, ramp));
    scene.add(ribbon(t, j.s + j.length - 0.1, j.s + j.length, 1, 0.1, (s, i) => [i ? a : b, elevAt(t, j.s + j.length) + (s < j.s + j.length - 0.05 ? j.height : 0)], 1, std({ color: '#d94f2a', roughness: 0.5 })));
    for (const lat of [a, b]) scene.add(ribbon(t, j.s, j.s + j.length, 1, 1, (s, i) => [lat, i ? groundHeight(t, Math.min(s, j.s + j.length - 0.001), lat) + 0.03 : elevAt(t, s)], 9, std({ color: '#2b303a' })));
  }

  // broken surface: dark, pitted and shaped to match the bumps the cars feel
  const brokenTex = repeat(canvas(256, 256, (c) => { c.fillStyle = '#3b3633'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 700; i++) { c.fillStyle = r() > 0.5 ? '#2a2623' : '#4c4540'; c.fillRect(r() * 256, r() * 256, 4 + r() * 10, 3 + r() * 6); } c.fillStyle = '#d89a18'; for (let y = 0; y < 256; y += 64) c.fillRect(0, y, 256, 10); }));
  for (const z of t.rough) {
    const a = Math.max(-halfAt(t, z.s + z.length / 2), z.latMin), b = Math.min(halfAt(t, z.s + z.length / 2), z.latMax);
    scene.add(ribbon(t, z.s, z.s + z.length, 8, 1, (s, i) => { const lat = b - (i / 8) * (b - a); return [lat, groundHeight(t, s, lat) + 0.035]; }, 8, std({ map: brokenTex, roughness: 0.95 })));
  }

  const ads = ['OKKA', 'HALVERSEN', 'VANTA CELL', 'MERIDIAN', 'NOVA TEU'];
  const wallTex = repeat(canvas(2048, 64, (c) => { const cols = ['#b8402c', '#e9e6dc', '#244a58', '#d89a18', '#1b1e26']; ads.forEach((a, i) => { c.fillStyle = cols[i]; c.fillRect(i * 410, 0, 410, 64); c.fillStyle = i === 1 || i === 3 ? '#14171d' : '#f4efe2'; c.font = `italic 700 40px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(a, i * 410 + 205, 34, 370); c.fillStyle = '#12151b'; c.fillRect(i * 410, 0, 8, 64); }); }));
  for (const side of [1, -1]) {
    const tex = wallTex.clone(); tex.needsUpdate = true;
    const g = ribbon(t, 0, t.length, 1, 3, (s, i) => [side * halfAt(t, s), (side > 0 ? i : 1 - i) * 1.15 + elevAt(t, s)], 1, std({ map: tex, roughness: 0.7 }));
    const uv = g.geometry.getAttribute('uv'); for (let k = 0; k < uv.count; k++) { const across = uv.getX(k), s = uv.getY(k); uv.setXY(k, (side > 0 ? s : -s) / 70, side > 0 ? across : 1 - across); }
    scene.add(g, ribbon(t, 0, t.length, 1, 3, (s, i) => [side * halfAt(t, s), 1.15 + i * 0.09 + elevAt(t, s)], 1, lit(side > 0 ? '#4fe0e6' : '#ff8a4c')));
  }

  // repeated trackside objects give the eye something to measure speed against
  const dummy = new THREE.Object3D();
  const scatter = (g: THREE.BufferGeometry, m: THREE.Material, list: { x: number; y: number; z: number; ry?: number; sx?: number; sy?: number; sz?: number }[]) => {
    const o = new THREE.InstancedMesh(g, m, list.length);
    list.forEach((p, i) => { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.ry ?? 0, 0); dummy.scale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1); dummy.updateMatrix(); o.setMatrixAt(i, dummy.matrix); });
    scene.add(o); return o;
  };
  const posts: { x: number; y: number; z: number }[] = [];
  for (let s = 0; s < t.length; s += 18) for (const side of [1, -1]) { const a = sampleAt(t, s); posts.push({ x: a.x + a.tz * side * (halfAt(t, s) + 2), y: elevAt(t, s), z: a.z - a.tx * side * (halfAt(t, s) + 2) }); }
  scatter(new THREE.BoxGeometry(0.22, 5, 0.22), std({ color: '#161a22' }), posts.map((p) => ({ ...p, y: p.y + 2.5 })));
  scatter(new THREE.BoxGeometry(0.42, 0.7, 0.42), lit('#ffe6ad'), posts.map((p) => ({ ...p, y: p.y + 5.2 })));

  // sponsor hoardings: a board every ~35 m, alternating sides, set back behind the lamp posts
  const sponsors = ['OKKA', 'HALVERSEN', 'VANTA CELL', 'MERIDIAN', 'NOVA TEU', 'CORVID', 'BRASA', 'TALLOW', 'RIDGELINE'], hoardCols = ['#b8402c', '#e9e6dc', '#244a58', '#d89a18', '#1b1e26', '#2f8f4e', '#c04fb2', '#1f4fd8', '#5b6573'];
  sponsors.forEach((name, k) => {
    const list: { x: number; y: number; z: number; ry: number }[] = [];
    for (let s = k * 35 + 12, n = 0; s < t.length; s += 9 * 35, n++) { const side = (n + k) % 2 ? 1 : -1, a = sampleAt(t, s), lat = side * (halfAt(t, s) + 4.6); list.push({ x: a.x + a.tz * lat, y: 1.55 + elevAt(t, s), z: a.z - a.tx * lat, ry: Math.atan2(-side * a.tz, side * a.tx) }); }
    scatter(new THREE.PlaneGeometry(8, 1.7), new THREE.MeshBasicMaterial({ map: board(name, hoardCols[k], k === 1 || k === 3 ? '#14171d' : '#f4efe2', 512, 108), side: THREE.DoubleSide }), list);
  });

  // bend markers point the way before tight corners
  const arrow = (dir: number) => canvas(256, 128, (c) => { c.fillStyle = '#ffb21e'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#14171d'; if (dir < 0) { c.translate(256, 0); c.scale(-1, 1); } for (const x of [30, 110]) { c.beginPath(); c.moveTo(x, 14); c.lineTo(x + 70, 64); c.lineTo(x, 114); c.lineTo(x + 38, 114); c.lineTo(x + 108, 64); c.lineTo(x + 38, 14); c.fill(); } });
  const arrows = [new THREE.MeshBasicMaterial({ map: arrow(-1), side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ map: arrow(1), side: THREE.DoubleSide })];
  let last = -100;
  for (const p of t.samples) if (Math.abs(p.k) > 1 / 85 && p.s - last > 16) {
    const left = p.k > 0, lat = (left ? -1 : 1) * (halfAt(t, p.s) + 0.9), o = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), arrows[left ? 0 : 1]);
    o.position.set(p.x + p.tz * lat, 2.5 + elevAt(t, p.s), p.z - p.tx * lat); o.rotation.y = Math.atan2(-p.tx, -p.tz) + (left ? -0.5 : 0.5); scene.add(o); last = p.s;
  }

  const gantries: { s: number; top: THREE.Group }[] = [];
  const warn = new THREE.MeshBasicMaterial({ map: board('ROUGH SURFACE', '#d89a18', '#14171d', 512, 96), side: THREE.DoubleSide });
  for (const z of t.rough) for (const side of [1, -1]) {
    const a = sampleAt(t, z.s - 12), lat = side * (halfAt(t, z.s - 12) + 1.1), o = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.9), warn);
    o.position.set(a.x + a.tz * lat, 1.5 + elevAt(t, z.s - 12), a.z - a.tx * lat); o.rotation.y = Math.atan2(-a.tx, -a.tz) + side * 0.35; scene.add(o);
  }
  const gantry = (s: number, text: string, start = false) => {
    const half = halfAt(t, s), a = sampleAt(t, s), g = new THREE.Group(); g.position.set(a.x, elevAt(t, s), a.z); g.rotation.y = Math.atan2(a.tx, a.tz);
    for (const x of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9, 0.8), std({ color: '#d89a18' })); p.position.set(x * (half + 1.2), 4.5, 0); g.add(p); }
    const top = new THREE.Group(); g.add(top); gantries.push({ s, top });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 3.4, 2.2, 0.7), std({ color: '#1b1e26' })); beam.position.y = 8; top.add(beam);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(half * 1.7, 1.8), new THREE.MeshBasicMaterial({ map: board(text, start ? '#b8402c' : '#12303a', '#f4efe2', 1024, 108) })); sign.position.set(0, 8, -0.37); sign.rotation.y = Math.PI; top.add(sign); scene.add(g);
  };
  gantry(2, `${t.name.toUpperCase()}  ·  START`, true);
  [0.24, 0.47, 0.7].forEach((f, i) => gantry(t.length * f, ads[i]));
  const line = repeat(canvas(128, 32, (c) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? '#f4efe2' : '#14171d'; c.fillRect(x * 16, y * 16, 16, 16); } }));
  scene.add(ribbon(t, 0, 3, 1, 1, (s, i) => { const h = halfAt(t, s); return [h - i * h * 2, elevAt(t, s) + 0.02]; }, 3, std({ map: line })));

  // grandstands along the main straight, city beyond
  const crowd = canvas(512, 128, (c) => { c.fillStyle = '#262b38'; c.fillRect(0, 0, 512, 128); for (let i = 0; i < 1500; i++) { c.fillStyle = ['#e9e6dc', '#d94f2a', '#ffb21e', '#4fe0e6', '#8a63e8'][(r() * 5) | 0]; c.fillRect(r() * 512, 8 + r() * 112, 4, 5); } });
  for (let s = -50; s < 90; s += 34) for (const side of [1, -1]) {
    const a = sampleAt(t, s), g = new THREE.Group(), lat = side * (halfAt(t, s) + 13); g.position.set(a.x + a.tz * lat, elevAt(t, s), a.z - a.tx * lat); g.rotation.y = Math.atan2(a.tx, a.tz) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    for (let row = 0; row < 3; row++) { const b = new THREE.Mesh(new THREE.BoxGeometry(30, 2.2, 3), std({ map: crowd })); b.position.set(0, 1.1 + row * 2, -row * 3); g.add(b); }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(32, 0.4, 11), std({ color: '#b8402c' })); roof.position.set(0, 10, -3); g.add(roof); scene.add(g);
  }
  const windows = canvas(64, 128, (c) => { c.fillStyle = '#10132a'; c.fillRect(0, 0, 64, 128); for (let x = 5; x < 60; x += 14) for (let y = 6; y < 124; y += 12) if (r() > 0.5) { c.fillStyle = r() > 0.3 ? '#ffd27a' : '#6fe8f0'; c.fillRect(x, y, 6, 5); } });
  const towers: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }[] = [];
  const want = Math.max(260, Math.min(520, Math.round(((x1 - x0 + 600) * (z1 - z0 + 600)) / 3500)));
  for (let tries = 0; towers.length < want && tries < 9000; tries++) {
    const x = x0 - 300 + r() * (x1 - x0 + 600), z = z0 - 300 + r() * (z1 - z0 + 600), near = project(t, x, z), d = Math.hypot(x - near.sample.x, z - near.sample.z);
    if (d < 72) continue;
    const h = d < 90 ? 6 + r() * 14 : 18 + r() * 60; towers.push({ x, y: gy + h / 2, z, sx: 9 + r() * 16, sy: h, sz: 9 + r() * 16, ry: r() * 3 });
  }
  scatter(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ map: windows }), towers);

  // sparks for impacts
  const MAX = 220, p = new Float32Array(MAX * 3).fill(-99), v = Array.from({ length: MAX }, () => ({ x: 0, y: 0, z: 0, life: 0 }));
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffc457', size: 0.22, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
  sparks.frustumCulled = false; scene.add(sparks);
  let next = 0;
  // wind: long, faint streaks that flow past the car along its direction of travel, starting beside and above it (never far ahead)
  const SN = 56, sp = new Float32Array(SN * 6), sc = new Float32Array(SN * 6), sx = Array.from({ length: SN }, () => ({ lat: 0, h: 0, ahead: -99, len: 1 }));
  for (let i = 0; i < SN; i++) sc.set([1, 1, 1, 0, 0, 0], i * 6); // bright at the head, fading to nothing
  const stg = new THREE.BufferGeometry(); stg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); stg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  const streakMat = new THREE.LineBasicMaterial({ vertexColors: true, color: '#cfe4ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const streaks = new THREE.LineSegments(stg, streakMat); streaks.frustumCulled = false; scene.add(streaks);
  let wdx = 0, wdz = 1;
  return {
    scene, key, gantries,
    /** Call each frame with the car's position and velocity; amount is 0..1. */
    streak(x: number, y: number, z: number, vx: number, vz: number, amount: number, dt: number, low = false) {
      streakMat.opacity = amount * 0.42; streaks.visible = amount > 0.01; if (!streaks.visible) return;
      const sp2 = Math.hypot(vx, vz) || 1, k = 1 - Math.exp(-9 * dt);
      wdx += (vx / sp2 - wdx) * k; wdz += (vz / sp2 - wdz) * k; const wl = Math.hypot(wdx, wdz) || 1, dx = wdx / wl, dz = wdz / wl;
      const len = Math.min(7, 1.2 + 0.07 * sp2) * (0.6 + 0.4 * amount);
      for (let i = 0; i < SN; i++) {
        const q = sx[i]; q.ahead -= sp2 * 0.8 * dt;
        if (q.ahead < -18) { q.ahead = 2 + Math.random() * 8; q.lat = (Math.random() < 0.5 ? -1 : 1) * (1.7 + Math.random() * 4.6); q.h = (low ? 0.4 : 0.3) + Math.random() * (low ? 1.6 : 3.4); q.len = 0.6 + Math.random() * 0.8; }
        const px = x + dx * q.ahead + dz * q.lat, pz = z + dz * q.ahead - dx * q.lat, L = len * q.len;
        sp.set([px, y + q.h, pz, px + dx * L, y + q.h, pz + dz * L], i * 6);
      }
      stg.attributes.position.needsUpdate = true;
    },
    burst(x: number, y: number, z: number, vx: number, vz: number, n: number) { for (let i = 0; i < n; i++) { const k = next++ % MAX; p.set([x, y, z], k * 3); v[k] = { x: vx * 0.6 + (Math.random() - 0.5) * 14, y: Math.random() * 7, z: vz * 0.6 + (Math.random() - 0.5) * 14, life: 0.3 + Math.random() * 0.4 }; } },
    tick(dt: number) { for (let k = 0; k < MAX; k++) { const s = v[k]; if (s.life <= 0) continue; s.life -= dt; s.y -= 20 * dt; p[k * 3] += s.x * dt; p[k * 3 + 1] = s.life > 0 ? Math.max(0.05, p[k * 3 + 1] + s.y * dt) : -99; p[k * 3 + 2] += s.z * dt; } sg.attributes.position.needsUpdate = true; },
    dispose() { scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) { o.geometry.dispose(); for (const m of [o.material].flat()) { (m as THREE.MeshBasicMaterial).map?.dispose(); m.dispose(); } } }); (scene.background as THREE.Texture).dispose(); },
  };
}
