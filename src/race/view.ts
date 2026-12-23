import * as THREE from 'three';
import { canvas, rng } from '../art/kit.ts';
import { INK, LIGHT, PALETTE } from '../art/tokens.ts';
import { bake, outlineHull, outlineMaterial, toon, type ToonOptions } from '../art/toon.ts';
import { sun } from '../art/life.ts';
import { buildVenue, type BoardInfo } from './venue.ts';
import { makeScatter, type Spot } from './scatter.ts';
import { BRANDS, drawBrand, brandMaterial, type Brand } from '../art/brands.ts';
import { type Track, elevAt, groundHeight, halfAt, sampleAt, project } from './track.ts';
import { PIT, laneOuter, leftHalf, pitGeo, wallT, zoneD } from './pit.ts';
import { type PitBox, buildPitBoxes } from '../art/pitbox.ts';
import { BUSH_LAND, dirtTexture, dressBush, shoulderTexture } from './bushscene.ts';

const FONT = "'Chakra Petch', 'Arial Narrow', sans-serif";
const repeat = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

/** Warm haze: the sky's horizon colour, the fog and the far ground all meet here, so distance reads as golden-hour air. */
const HAZE = '#f3c48c';
/** Where the sun is, as a direction from the world (the key light and the painted sun in the sky both use it, so shadows point away from it). */
export type Identity = 'prestige' | 'urban' | 'remote' | 'bush';
/** The key light's shadow box (metres across = 2 x SHADOW_HALF) follows the player; shadows fade out toward its edge. */
export const SHADOW_HALF = 56, SHADOW_MAP = 2048, SHADOW_DIST = 300;
export const SUN = new THREE.Vector3(24, 17, -11).normalize();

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

/** Painted sign board with an inked border. */
const board = (text: string, bg: string, fg: string, w = 512, h = 96) => canvas(w, h, (c) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = `italic 700 ${h * 0.62}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 2, w - 40);
  c.strokeStyle = INK; c.lineWidth = 10; c.strokeRect(0, 0, w, h);
});

/** The painted sky: stepped colour bands, a hard-edged sun, flat clouds and three layers of hazy ridges. Wrapped on a dome that follows the camera. */
function skyTexture() {
  return canvas(2048, 1024, (c, w, h) => {
    const hz = h / 2, cuts = [0, 0.2, 0.38, 0.54, 0.68, 0.8, 0.9, 0.96, 1], cols = ['#3b7fe0', '#4f95ee', '#66adf5', '#88c3fa', '#b2d9f8', '#f6e0b4', '#ffd79e', '#ffcb8c'];
    cols.forEach((col, i) => { c.fillStyle = col; c.fillRect(0, cuts[i] * hz, w, (cuts[i + 1] - cuts[i]) * hz + 1); });
    c.fillStyle = HAZE; c.fillRect(0, hz, w, hz);
    // the sun, placed where the key light is
    let phi = Math.atan2(SUN.z, -SUN.x); if (phi < 0) phi += Math.PI * 2;
    const sx = (phi / (Math.PI * 2)) * w, sy = h * (0.5 - Math.asin(SUN.y) / Math.PI);
    for (const [r, col, a] of [[92, '#fff0c0', 0.25], [60, '#ffeaa8', 0.38], [38, '#fff4cc', 1], [26, '#fffdf0', 1]] as const) { c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.arc(sx, sy, r, 0, 7); c.fill(); }
    c.globalAlpha = 1;
    // flat clouds: a shaded body, a lit top, a flat underside, a thin cool ink line
    const r = rng(31);
    for (let i = 0; i < 18; i++) {
      const x = 260 + r() * (w - 520), y = hz - (0.14 + r() * 0.5) * hz * 0.8 - 40, sp = 44 + r() * 26, n = 4 + ((r() * 3) | 0);
      if (Math.hypot(x - sx, y - sy) < 260) continue;
      const bumps = Array.from({ length: n }, (_, k) => ({ x: x + k * sp, r: 30 + r() * 34 }));
      const shape = (dx: number, dy: number, shrink: number) => { c.beginPath(); for (const b of bumps) { c.moveTo(b.x + dx + b.r - shrink, y + dy); c.arc(b.x + dx, y + dy, Math.max(4, b.r - shrink), 0, 7); } };
      c.save(); c.beginPath(); c.rect(x - 200, y - 260, n * sp + 400, 260 + 14); c.clip();
      c.fillStyle = '#f2c7ad'; c.strokeStyle = '#6b5a92'; c.lineWidth = 5; shape(0, 0, 0); c.fill(); c.stroke();
      c.fillStyle = '#fff8e8'; shape(-5, -9, 7); c.fill();
      c.restore();
    }
    // ridges
    const ridge = (col: string, amp: number, fs: number[], ph: number, lip: string | null) => {
      c.beginPath(); c.moveTo(0, hz + 30);
      for (let x = 0; x <= w; x += 4) { const a = x / w * Math.PI * 2; let v = 0; fs.forEach((f, k) => { v += Math.sin(f * a + ph * (k + 1)) * [0.55, 0.3, 0.15][k]; }); c.lineTo(x, hz - amp * (0.5 + 0.5 * v) - 6); }
      c.lineTo(w, hz + 30); c.closePath(); c.fillStyle = col; c.fill(); if (lip) { c.strokeStyle = lip; c.lineWidth = 3; c.stroke(); }
    };
    ridge('#e2adaa', 70, [3, 8, 17], 1.1, null);
    ridge('#c68ea8', 52, [5, 11, 23], 2.3, null);
    ridge('#9a739f', 34, [7, 15, 31], 0.4, '#5a4a82');
    c.fillStyle = HAZE; c.fillRect(0, hz + 6, w, 40); // the ridges stand in the haze
  });
}

export function buildTrackScene(t: Track, environment: THREE.Texture | null, boxes: PitBox[] = []) {
  const scene = new THREE.Scene(), r = rng(7);
  scene.environment = environment; scene.environmentIntensity = 0.3;
  scene.background = new THREE.Color(HAZE);
  scene.fog = new THREE.Fog(HAZE, 110, 640);
  /** Flat, stepped-light surface from the shared toon ramp (one shader program for everything in the world). */
  const tn = (color: string, o: ToonOptions = {}) => toon({ color, spec: 0, rim: 0, side: THREE.DoubleSide, ...o });
  const lit = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  /** Add an inked outline to one mesh (a smoothed back-face shell, constant screen width). */
  const inked = <T extends THREE.Mesh>(m: T) => { const h = outlineHull([m.geometry]); if (h) m.add(h); return m; };

  // sky dome: follows the camera, so it never parallaxes; painted bands, sun, clouds and ridges
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1200, 48, 24), new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);

  const key = new THREE.DirectionalLight('#ffd49a', LIGHT.keyPower); key.castShadow = true; key.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  Object.assign(key.shadow.camera, { left: -SHADOW_HALF, right: SHADOW_HALF, top: SHADOW_HALF, bottom: -SHADOW_HALF, far: 640 }); key.shadow.normalBias = 0.03; key.shadow.intensity = 0.82;
  scene.add(key, key.target, new THREE.HemisphereLight('#9fcfff', '#e3a56c', 1.15));

  // the land: broad hand-painted patches of two or three greens and ochres, repeated across the whole ground
  // circuit identity: the same toolkit dresses a prestige international venue, a dense city circuit or a remote landscape circuit differently
  const identity: Identity = ((typeof location !== 'undefined' && new URLSearchParams(location.search).get('venue')) as Identity | null) || (t.id === 'kestrel' ? 'prestige' : t.id === 'bush' ? 'bush' : 'urban');
  const bush = identity === 'bush'; // a country road: none of the circuit's furniture (see bushscene.ts)
  const pal = bush ? BUSH_LAND : identity === 'remote' ? { base: '#d9b26f', patch: ['#cfa561', '#e2c184', '#c4915a'], blade: '#a9774a', tint: ['#ffffff', '#f6dcb0', '#e9b98a', '#d99a6e'] } : { base: '#a9b457', patch: ['#9aaa4e', '#b9c462', '#c6b25c'], blade: '#7f9444', tint: ['#ffffff', '#f2e8c6', '#e3d3a4', '#d4c08a'] };
  const amp = bush ? { base: 3, hill: 30 } : identity === 'remote' ? { base: 10, hill: 80 } : identity === 'urban' ? { base: 1, hill: 7 } : { base: 4, hill: 46 };
  const landTex = repeat(canvas(512, 512, (c) => {
    c.fillStyle = pal.base; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26; i++) { c.fillStyle = pal.patch[i % 3]; c.beginPath(); c.ellipse(r() * 512, r() * 512, 30 + r() * 70, 18 + r() * 40, r() * 3, 0, 7); c.fill(); }
    c.fillStyle = pal.blade; for (let i = 0; i < 70; i++) { const x = r() * 512, y = r() * 512; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 6, y - 15); c.lineTo(x + 12, y); c.closePath(); c.fill(); }
  }));
  // the lowest road sets the level of the surrounding land; embankments and verges rise from it to the road
  const gy = Math.min(0, ...t.elev) - 0.08, xs = t.samples.map((q) => q.x), zs = t.samples.map((q) => q.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  // the land: flat beside the circuit, rolling up into terraced hills beyond it (stepped tints make the contours read in flat-shaded light)
  // (a point-to-point road is only ever seen along the stretch that is raced, so the country is centred on that)
  const raced = bush ? t.samples.filter((q) => q.s > t.length - 3700 || q.s < 500) : null, rx = raced?.map((q) => q.x) ?? [], rz = raced?.map((q) => q.z) ?? [];
  const SIZE = raced ? Math.ceil(Math.max(Math.max(...rx) - Math.min(...rx), Math.max(...rz) - Math.min(...rz)) + 2000) : 2600, GRID = raced ? Math.ceil(SIZE / 20) : 130, CELL = SIZE / GRID, ox = (raced ? (Math.min(...rx) + Math.max(...rx)) / 2 : cx) - SIZE / 2, oz = (raced ? (Math.min(...rz) + Math.max(...rz)) / 2 : cz) - SIZE / 2, V = GRID + 1, hgt = new Float32Array(V * V), dist = new Float32Array(V * V).fill(1e9);
  for (const q of t.samples) {
    const i0 = Math.max(0, Math.floor((q.x - 340 - ox) / CELL)), i1 = Math.min(GRID, Math.ceil((q.x + 340 - ox) / CELL)), j0 = Math.max(0, Math.floor((q.z - 340 - oz) / CELL)), j1 = Math.min(GRID, Math.ceil((q.z + 340 - oz) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(ox + i * CELL - q.x, oz + j * CELL - q.z); if (d < dist[j * V + i]) dist[j * V + i] = d; }
  }
  const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const gpos = new Float32Array(V * V * 3), guv = new Float32Array(V * V * 2), gcol = new Float32Array(V * V * 3), gidx: number[] = [], tint = pal.tint.map((c) => new THREE.Color(c));
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const k = j * V + i, x = ox + i * CELL, z = oz + j * CELL, n = 0.5 + 0.25 * Math.sin(x * 0.0041 + 1.3) * Math.sin(z * 0.0036 + 0.4) + 0.2 * Math.sin(x * 0.0093 - z * 0.0071 + 2.1) + 0.1 * Math.sin(z * 0.017 + x * 0.006);
    hgt[k] = gy + smooth(150, 360, dist[k]) * (amp.base + amp.hill * n * n);
    const c = tint[Math.max(0, Math.min(3, Math.floor((hgt[k] - gy) / 9)))]; gpos.set([x, hgt[k], z], k * 3); guv.set([i / GRID, j / GRID], k * 2); gcol.set([c.r, c.g, c.b], k * 3);
  }
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * V + i, c = a + V; gidx.push(a, c, a + 1, a + 1, c, c + 1); }
  const landGeo = new THREE.BufferGeometry(); landGeo.setAttribute('position', new THREE.BufferAttribute(gpos, 3)); landGeo.setAttribute('uv', new THREE.BufferAttribute(guv, 2)); landGeo.setAttribute('color', new THREE.BufferAttribute(gcol, 3)); landGeo.setIndex(gidx); landGeo.computeVertexNormals();
  const landY = (x: number, z: number) => { const fx = Math.min(GRID - 0.001, Math.max(0, (x - ox) / CELL)), fz = Math.min(GRID - 0.001, Math.max(0, (z - oz) / CELL)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j; return hgt[j * V + i] * (1 - u) * (1 - w) + hgt[j * V + i + 1] * u * (1 - w) + hgt[(j + 1) * V + i] * (1 - u) * w + hgt[(j + 1) * V + i + 1] * u * w; };
  landTex.repeat.set(SIZE / 100, SIZE / 100);
  const ground = new THREE.Mesh(landGeo, tn('#ffffff', { map: landTex, vertexColors: true })); ground.receiveShadow = true; scene.add(ground);

  // racing surface: flat slate with painted slabs, an inked edge, yellow edge lines and cream lane dashes
  const asphalt = repeat(canvas(512, 512, (c) => {
    c.fillStyle = '#5a6479'; c.fillRect(0, 0, 512, 512);
    c.fillStyle = '#515b70'; for (let y = 0; y < 512; y += 128) c.fillRect(30, y, 452, 64); // alternating slabs every 6 m
    c.fillStyle = INK; c.fillRect(0, 0, 8, 512); c.fillRect(504, 0, 8, 512); c.fillRect(0, 0, 512, 0);
    c.fillStyle = '#ffc23d'; c.fillRect(8, 0, 12, 512); c.fillRect(492, 0, 12, 512);
    c.fillStyle = INK; c.fillRect(20, 0, 3, 512); c.fillRect(489, 0, 3, 512);
    c.fillStyle = '#fff3d6'; for (let y = 0; y < 512; y += 64) { c.fillRect(168, y + 8, 6, 28); c.fillRect(339, y + 8, 6, 28); } // short lane dashes every 3 m
    c.fillStyle = 'rgba(255,243,214,.55)'; for (let y = 0; y < 512; y += 32) { c.fillRect(28, y + 4, 14, 5); c.fillRect(470, y + 4, 14, 5); } // edge ticks every 1.5 m
    c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(44, 440, 424, 16);
  }));
  const core = (s: number) => Math.min(t.core, halfAt(t, s));
  scene.add(ribbon(t, 0, t.length, 8, 2, (s, i) => { const h = core(s); return [h - (i / 8) * h * 2, elevAt(t, s)]; }, 24, tn('#ffffff', { map: bush ? dirtTexture() : asphalt })));
  // runoff: paved recovery area between the racing surface and the barrier, wide where a mistake is likely
  const runoffTex = repeat(canvas(256, 256, (c) => {
    c.fillStyle = '#a9b4c8'; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#d9604c'; c.lineWidth = 9; for (let k = -256; k < 512; k += 96) { c.beginPath(); c.moveTo(k, 256); c.lineTo(k + 256, 0); c.stroke(); }
    c.fillStyle = INK; c.fillRect(0, 0, 4, 256); c.fillRect(252, 0, 4, 256);
  }));
  // the barrier line on the left is the pit wall's line through the pit zone (race/pit.ts): `hw` is the half-width on a side, `outer` the far edge of the paved ground
  const hw = (side: number, s: number) => (side < 0 ? leftHalf(t, s) : halfAt(t, s)), outer = (side: number, s: number) => (side < 0 ? laneOuter(t, s) : halfAt(t, s));
  for (const side of [1, -1]) scene.add(ribbon(t, 0, t.length, 1, 3, (s, i) => [side * (core(s) + i * (hw(side, s) - core(s))), elevAt(t, s) - 0.01], 14, tn('#ffffff', { map: bush ? shoulderTexture() : runoffTex })));
  // raised kerbs at the inside edge of the racing surface through corners (painted for now; they do not yet act on the car)
  const kerbTex = repeat(canvas(32, 64, (c) => { c.fillStyle = '#fff3d6'; c.fillRect(0, 0, 32, 64); c.fillStyle = '#e8412f'; c.fillRect(0, 0, 32, 32); c.fillStyle = INK; c.fillRect(0, 0, 32, 3); c.fillRect(0, 32, 32, 3); c.fillRect(0, 0, 3, 64); c.fillRect(29, 0, 3, 64); }));
  const kerbMat = tn('#ffffff', { map: kerbTex }); for (const k of [kerbMat]) { k.polygonOffset = true; k.polygonOffsetFactor = -2; k.polygonOffsetUnits = -4; }
  for (let i = 0, from = -1; i <= t.samples.length; i++) {
    const q = t.samples[i % t.samples.length], on = !bush && i < t.samples.length && Math.abs(q.k) > 1 / 240 && halfAt(t, q.s) > t.core + 1.5;
    if (on && from < 0) from = i; if ((!on || i === t.samples.length) && from >= 0) {
      const a = t.samples[from].s, b = t.samples[i - 1].s, side = Math.sign(t.samples[from + Math.floor((i - from) / 2)].k);
      // kerbs stop short of broken surface and jumps that reach the same part of the road (the ground there changes faster than a kerb can follow)
      let spans: [number, number][] = [[a, b]];
      const blockers = [...t.rough.map((z) => ({ s: z.s, len: z.length, lo: z.latMin, hi: z.latMax })), ...t.jumps.map((j) => ({ s: j.s, len: j.length, lo: j.latMin, hi: j.latMax }))];
      for (const z of blockers) {
        const mid = (a + b) / 2, e0 = side * core(mid), e1 = side * (core(mid) + 1.7);
        if (Math.max(e0, e1) < z.lo - 1.5 || Math.min(e0, e1) > z.hi + 1.5) continue; // a different part of the road
        const z0 = z.s - 10, z1 = z.s + z.len + 10, next: [number, number][] = [];
        for (const [x, y] of spans) { if (z1 <= x || z0 >= y) next.push([x, y]); else { if (z0 > x) next.push([x, z0]); if (z1 < y) next.push([z1, y]); } }
        spans = next;
      }
      for (const [x, y] of spans) if (y - x > 14) scene.add(ribbon(t, x, y, 1, 2, (s, k) => { const lat = side * (core(s) + 0.1 + k * 1.5); return [lat, groundHeight(t, s, lat) + 0.07]; }, 6, kerbMat));
      from = -1;
    }
  }
  // verges: a level shelf of packed earth for the lamp posts and boards, then a grassy embankment down to the land
  const vergeTex = repeat(canvas(64, 64, (c) => {
    c.fillStyle = '#d6b078'; c.fillRect(0, 0, 32, 64); c.fillStyle = '#c29a60'; for (let i = 0; i < 9; i++) c.fillRect(r() * 30, r() * 60, 5, 3);
    c.fillStyle = '#93a24c'; c.fillRect(32, 0, 32, 64); c.fillStyle = '#7f9444'; for (let i = 0; i < 6; i++) c.fillRect(34 + r() * 26, r() * 60, 3, 8);
    c.fillStyle = INK; c.fillRect(0, 0, 2, 64);
  }));
  if (bush) { vergeTex.image = canvas(64, 64, (c) => { c.fillStyle = '#c0a262'; c.fillRect(0, 0, 32, 64); c.fillStyle = '#b39a55'; c.fillRect(32, 0, 32, 64); c.fillStyle = '#9a8c42'; for (let i = 0; i < 16; i++) c.fillRect(r() * 62, r() * 60, 2, 6); }).image; }
  for (const side of [1, -1]) scene.add(ribbon(t, 0, t.length, 2, 4, (s, i) => { const h = outer(side, s), e = elevAt(t, s), drop = Math.max(10, (e - gy) * 3); return [side * (h + [0, 7, 7 + drop][i]), i === 2 ? gy : e - 0.02]; }, 20, tn('#ffffff', { map: vergeTex })));

  const chevrons = repeat(canvas(256, 256, (c) => { c.fillStyle = '#2b2540'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#ffc23d'; for (let y = 0; y < 256; y += 85) { c.beginPath(); c.moveTo(0, y); c.lineTo(128, y + 55); c.lineTo(256, y); c.lineTo(256, y + 30); c.lineTo(128, y + 85); c.lineTo(0, y + 30); c.fill(); } }));
  chevrons.repeat.set(4, 1);
  for (const j of t.jumps) {
    const a = Math.max(-halfAt(t, j.s), j.latMin), b = Math.min(halfAt(t, j.s), j.latMax);
    scene.add(ribbon(t, j.s, j.s + j.length, 8, 1, (s, i) => { const lat = b - (i / 8) * (b - a); return [lat, groundHeight(t, Math.min(s, j.s + j.length - 0.001), lat) + 0.03]; }, 9, tn('#ffffff', { map: chevrons })));
    scene.add(ribbon(t, j.s + j.length - 0.1, j.s + j.length, 1, 0.1, (s, i) => [i ? a : b, elevAt(t, j.s + j.length) + (s < j.s + j.length - 0.05 ? j.height : 0)], 1, tn('#e8412f')));
    for (const lat of [a, b]) scene.add(ribbon(t, j.s, j.s + j.length, 1, 1, (s, i) => [lat, i ? groundHeight(t, Math.min(s, j.s + j.length - 0.001), lat) + 0.03 : elevAt(t, s)], 9, tn(PALETTE.steelDark)));
  }

  // broken surface: warm brown, patched and cracked, shaped to match the bumps the cars feel
  const brokenTex = repeat(canvas(256, 256, (c) => {
    c.fillStyle = '#7a665c'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 14; i++) { c.fillStyle = i % 2 ? '#665349' : '#8d7a6e'; c.beginPath(); c.ellipse(r() * 256, r() * 256, 14 + r() * 26, 9 + r() * 16, r() * 3, 0, 7); c.fill(); }
    c.strokeStyle = INK; c.lineWidth = 3; for (let i = 0; i < 10; i++) { let x = r() * 256, y = r() * 256; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 44; y += (r() - 0.3) * 30; c.lineTo(x, y); } c.stroke(); }
    c.fillStyle = '#ffc23d'; for (let y = 0; y < 256; y += 64) { c.fillRect(0, y, 256, 10); c.fillStyle = INK; c.fillRect(0, y, 256, 2); c.fillRect(0, y + 8, 256, 2); c.fillStyle = '#ffc23d'; }
  }));
  for (const z of t.rough) {
    const a = Math.max(-halfAt(t, z.s + z.length / 2), z.latMin), b = Math.min(halfAt(t, z.s + z.length / 2), z.latMax);
    scene.add(ribbon(t, z.s, z.s + z.length, 8, 1, (s, i) => { const lat = b - (i / 8) * (b - a); return [lat, groundHeight(t, s, lat) + 0.035]; }, 8, tn('#ffffff', { map: brokenTex })));
  }

  // wall panels follow the commercial hierarchy: series and sponsors recur most, makers punctuate, teams fill the gaps
  const wallOrder = ['hover', 'ferro', 'okka', 'cyclone', 'skyline', 'halverson', 'prism', 'lance', 'meridian', 'hover', 'nova', 'ferro', 'vanta', 'skyline', 'corvid', 'cyclone'];
  const wallTex = repeat(canvas(4096, 64, (c) => wallOrder.forEach((id, k) => drawBrand(c, BRANDS[id], k * 256, 0, 256, 64))));
  if (!bush) for (const side of [1, -1]) {
    const tex = wallTex.clone(); tex.needsUpdate = true;
    const fh = (s: number) => (side < 0 && zoneD(t, s) >= 0 ? wallT(t, s) / PIT.wall : 1); // the left barrier stands only where the pit wall does: the entry and exit roads are open
    const g = ribbon(t, 0, t.length, 1, 3, (s, i) => [side * hw(side, s), (side > 0 ? i : 1 - i) * 1.15 * fh(s) + elevAt(t, s)], 1, tn('#ffffff', { map: tex }));
    const uv = g.geometry.getAttribute('uv'); for (let k = 0; k < uv.count; k++) { const across = uv.getX(k), s = uv.getY(k); uv.setXY(k, (side > 0 ? s : -s) / 70, side > 0 ? across : 1 - across); }
    // the coping: a bright cap (teal on the right-hand wall, ember on the left) with an inked underside
    scene.add(g, ribbon(t, 0, t.length, 1, 3, (s, i) => [side * hw(side, s), (1.15 + i * 0.12) * fh(s) + elevAt(t, s)], 1, lit(side > 0 ? PALETTE.teal : PALETTE.ember)));
  }

  // the pit road (race/pit.ts): entry road, lane and exit road as one carriageway beside the track, with the pit wall between them and the box markings along the lane
  if (!t.noPit) {
    const g = pitGeo(t), s0 = g.sa, s1 = g.sa + g.span;
    const laneTex = repeat(canvas(256, 256, (c) => {
      c.fillStyle = '#626b84'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#59627a'; for (let y = 0; y < 256; y += 128) c.fillRect(10, y, 236, 64);
      c.fillStyle = INK; c.fillRect(0, 0, 4, 256); c.fillRect(252, 0, 4, 256); c.fillStyle = '#fff3d6'; c.fillRect(4, 0, 8, 256); c.fillRect(244, 0, 8, 256);
      c.fillStyle = '#ffc23d'; for (let y = 0; y < 256; y += 64) c.fillRect(104, y + 8, 5, 30); // the edge of the fast lane
      c.fillStyle = INK; c.fillRect(208, 0, 3, 256); c.fillStyle = 'rgba(255,243,214,.22)'; c.fillRect(211, 0, 33, 256); // the crews' apron along the garages
    }));
    scene.add(ribbon(t, s0, s1, 4, 3, (s, i) => { const hl = leftHalf(t, s), T = wallT(t, s), o = laneOuter(t, s); return [-(hl + T + (i / 4) * (o - hl - T)), elevAt(t, s) - 0.005]; }, 20, tn('#ffffff', { map: laneTex })));
    // the pit wall: thick, with a steel top and a plain lane-side face (the track-side face is the ordinary barrier above)
    const wallM = tn('#d8d0c0'), steelM = new THREE.MeshBasicMaterial({ color: '#2a2540', toneMapped: false, side: THREE.DoubleSide }), // two-sided: the ribbons run outward from the track, which faces them down
     topM = new THREE.MeshBasicMaterial({ color: '#c9c2d2', toneMapped: false, side: THREE.DoubleSide }), h = 1.15, fh = (s: number) => wallT(t, s) / PIT.wall;
    scene.add(ribbon(t, s0, s1, 1, 3, (s, i) => [-(leftHalf(t, s) + wallT(t, s) * i), h * fh(s) + elevAt(t, s) + 0.01], 1, topM)); // the wall's top: a pale concrete deck the masts and lamp posts stand on
    scene.add(ribbon(t, s0, s1, 1, 3, (s, i) => [-(leftHalf(t, s) + wallT(t, s)), (1 - i) * h * fh(s) + elevAt(t, s)], 1, wallM));
    // the garages' side of the lane: a low wall along its outer edge
    const outerWall = tn('#8d86a0'); scene.add(ribbon(t, s0, s1, 1, 3, (s, i) => [-laneOuter(t, s), i * 1.1 + elevAt(t, s)], 1, outerWall), ribbon(t, s0, s1, 1, 3, (s, i) => [-laneOuter(t, s) - i * 0.5, 1.1 + elevAt(t, s) + 0.01], 1, steelM));
    // the speed-limiter line across the entry and a 'PIT' board on the wall: painted for the player to see where the lane begins
    const entryTex = repeat(canvas(64, 64, (c) => { c.fillStyle = '#ffc23d'; c.fillRect(0, 0, 64, 64); c.fillStyle = INK; c.fillRect(0, 0, 64, 6); c.fillRect(0, 58, 64, 6); for (let k = -64; k < 128; k += 32) { c.beginPath(); c.moveTo(k, 64); c.lineTo(k + 16, 64); c.lineTo(k + 48, 0); c.lineTo(k + 32, 0); c.fill(); } }));
    const eMat = tn('#ffffff', { map: entryTex }); eMat.polygonOffset = true; eMat.polygonOffsetFactor = -3; eMat.polygonOffsetUnits = -6;
    scene.add(ribbon(t, s0 + PIT.run - 6, s0 + PIT.run, 1, 1, (s, i) => [-(g.W + PIT.wall + i * PIT.lane), elevAt(t, s) + 0.03], 3, eMat));
  }

  // a box for every car, numbered, and the light marker over the player's
  const pits = t.noPit ? { group: new THREE.Group(), update() {} } as unknown as ReturnType<typeof buildPitBoxes> : buildPitBoxes(t, boxes); scene.add(pits.group);

  // repeated trackside objects give the eye something to measure speed against
  const scatter = makeScatter(scene);
  const posts: { x: number; y: number; z: number }[] = [];
  for (let s = 0; !bush && s < t.length; s += 18) for (const side of [1, -1]) {
    // along the pit road the lamp posts stand on the pit wall between the track and the lane, and only where the wall stands
    const zd = side < 0 ? zoneD(t, s) : -1, inZone = zd >= 0, onWall = inZone && wallT(t, s) >= PIT.wall - 0.01; if (inZone && !onWall) continue;
    const off = onWall ? leftHalf(t, s) + PIT.wall / 2 : halfAt(t, s) + 2, a = sampleAt(t, s);
    posts.push({ x: a.x + a.tz * side * off, y: elevAt(t, s) + (onWall ? 1.15 : 0), z: a.z - a.tx * side * off });
  }
  scatter(new THREE.BoxGeometry(0.22, 5, 0.22), tn(PALETTE.steelDark), posts.map((p) => ({ ...p, y: p.y + 2.5 })), true, true);
  scatter(new THREE.BoxGeometry(0.5, 0.6, 0.5), tn(PALETTE.sun, { emissive: new THREE.Color(PALETTE.sun), emissiveIntensity: 0.25 }), posts.map((p) => ({ ...p, y: p.y + 5.2 })), true);

  // sponsor hoardings: a board every ~35 m, alternating sides, set back behind the lamp posts, each on two short legs
  const sponsors = ['cyclone', 'lance', 'ferro', 'skyline', 'prism', 'okka', 'corvid', 'brasa', 'tallow'];
  const legs = (() => { const a = new THREE.BoxGeometry(0.22, 0.9, 0.22); a.translate(-3, -1.1, -0.14); const b = a.clone().translate(6, 0, 0); return outlineMerge([a, b]); })();
  sponsors.forEach((id, k) => {
    const list: { x: number; y: number; z: number; ry: number }[] = [];
    for (let s = k * 35 + 12, n = 0; !bush && s < t.length; s += 9 * 35, n++) { const side = (n + k) % 2 ? 1 : -1, a = sampleAt(t, s), lat = side * (halfAt(t, s) + 4.6); if (side < 0 && zoneD(t, s) >= 0) continue; list.push({ x: a.x + a.tz * lat, y: 1.55 + elevAt(t, s), z: a.z - a.tx * lat, ry: Math.atan2(-side * a.tz, side * a.tx) }); }
    scatter(new THREE.PlaneGeometry(8, 1.7), brandMaterial(BRANDS[id], 512, 108, THREE.DoubleSide), list);
    scatter(legs, tn(PALETTE.steelDark), list);
  });

  // bend markers point the way before tight corners
  const arrow = (dir: number) => canvas(256, 128, (c) => { c.fillStyle = '#ffc23d'; c.fillRect(0, 0, 256, 128); c.fillStyle = INK; if (dir < 0) { c.translate(256, 0); c.scale(-1, 1); } for (const x of [30, 110]) { c.beginPath(); c.moveTo(x, 14); c.lineTo(x + 70, 64); c.lineTo(x, 114); c.lineTo(x + 38, 114); c.lineTo(x + 108, 64); c.lineTo(x + 38, 14); c.fill(); } c.strokeStyle = INK; c.lineWidth = 12; c.strokeRect(0, 0, 256, 128); });
  const arrows = [new THREE.MeshBasicMaterial({ map: arrow(-1), side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ map: arrow(1), side: THREE.DoubleSide })];
  let last = -100;
  for (const p of t.samples) if (Math.abs(p.k) > 1 / 85 && p.s - last > 16) {
    const left = p.k > 0; if (left && zoneD(t, p.s) >= 0) continue; const lat = (left ? -1 : 1) * (halfAt(t, p.s) + 0.9), o = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), arrows[left ? 0 : 1]);
    o.position.set(p.x + p.tz * lat, 2.5 + elevAt(t, p.s), p.z - p.tx * lat); o.rotation.y = Math.atan2(-p.tx, -p.tz) + (left ? -0.5 : 0.5); scene.add(o); last = p.s;
  }

  const gantries: { s: number; top: THREE.Group }[] = [];
  const warn = new THREE.MeshBasicMaterial({ map: board('ROUGH SURFACE', '#ffc23d', INK, 512, 96), side: THREE.DoubleSide });
  for (const z of t.rough) for (const side of [1, -1]) {
    const a = sampleAt(t, z.s - 12), lat = side * (halfAt(t, z.s - 12) + 1.1), o = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.9), warn);
    o.position.set(a.x + a.tz * lat, 1.5 + elevAt(t, z.s - 12), a.z - a.tx * lat); o.rotation.y = Math.atan2(-a.tx, -a.tz) + side * 0.35; scene.add(o);
  }
  // overhead gantries: trussed bridges carrying sponsor panels (the top hides as the camera passes under)
  const gantry = (s: number, brands: Brand[], start = false) => {
    const half = halfAt(t, s), a = sampleAt(t, s), g = new THREE.Group(); g.position.set(a.x, elevAt(t, s), a.z); g.rotation.y = Math.atan2(a.tx, a.tz);
    const span = half * 2 + 4, steel = tn('#2a2540');
    for (const x of [-1, 1]) { const p = inked(new THREE.Mesh(new THREE.BoxGeometry(1.3, 10, 1.3), steel)); p.position.set(x * (half + 1.6), 5, 0); p.castShadow = true; g.add(p); const c = inked(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 1.5), tn(brands[0].c1))); c.position.set(x * (half + 1.6), 10.2, 0); g.add(c); }
    const top = new THREE.Group(); g.add(top); gantries.push({ s, top });
    for (const y of [7.1, 10.1]) { const ch = inked(new THREE.Mesh(new THREE.BoxGeometry(span, 0.5, 1.0), steel)); ch.position.y = y; top.add(ch); }
    for (let x = -span / 2 + 1; x <= span / 2; x += 4) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3, 0.25), steel); st.position.set(x, 8.6, 0.3); top.add(st); }
    const n = brands.length, w = (span - 2) / n;
    brands.forEach((b, k) => { const m = brandMaterial(b, 1024, 128); const f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, 2.5), m); f.position.set(-span / 2 + 1 + w * (k + 0.5), 8.6, -0.55); f.rotation.y = Math.PI; top.add(f); const back = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, 2.5), tn('#2a2540')); back.position.set(f.position.x, 8.6, -0.5); back.rotation.y = 0; top.add(back); });
    if (start) for (let k = 0; k < 5; k++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.3, 10), new THREE.MeshBasicMaterial({ color: '#e8412f' })); l.rotation.x = Math.PI / 2; l.position.set((k - 2) * 1.2, 6.5, -0.7); top.add(l); }
    scene.add(g);
  };
  if (!bush) gantry(2, [BRANDS.aurelia, BRANDS.hover, BRANDS.aurelia], true);
  if (!bush) [[BRANDS.ferro, BRANDS.skyline, BRANDS.ferro], [BRANDS.prism, BRANDS.cyclone, BRANDS.prism], [BRANDS.lance, BRANDS.skyline, BRANDS.lance]].forEach((b, i) => gantry(t.length * [0.24, 0.47, 0.7][i], b));
  const line = repeat(canvas(128, 32, (c) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? '#fff3d6' : INK; c.fillRect(x * 16, y * 16, 16, 16); } }));
  const lineMat = tn('#ffffff', { map: line }); lineMat.polygonOffset = true; lineMat.polygonOffsetFactor = -4; lineMat.polygonOffsetUnits = -8; // the start line sits 2 cm above the road: without an offset it z-fights away at distance
  if (!bush) scene.add(ribbon(t, 0, 3, 1, 1, (s, i) => { const h = halfAt(t, s); return [h - i * h * 2, elevAt(t, s) + 0.03]; }, 3, lineMat));

  // the venue: grandstands, pit complex, paddock, bridge, masts, flags, screens, crew and background traffic (race/venue.ts)
  const venue = bush ? null : buildVenue({ scene, t, bounds: { x0, x1, z0, z1 }, full: identity === 'prestige', landY });
  gantries.push(...(venue?.gantries ?? []));
  const country = bush ? dressBush({ scene, t, tn, landY, ribbon: (from, to, at, m, ds = 3) => ribbon(t, from, to, 1, ds, at, 1, m) }) : null;

  const inPaddock = (x: number, z: number) => { const q = project(t, x, z).sample; if (zoneD(t, q.s) < 0) return false; const lat = (x - q.x) * q.tz - (z - q.z) * q.tx; return lat < 0 && -lat < laneOuter(t, q.s) + 72; };
  // the land beyond the barriers: stylised trees (a trunk and a cone or two) in teal, green and gold, standing on the level of the land
  const trees: Spot[] = [], canopies: Spot[] = [], bushes: Spot[] = [], palette = ['#2fa39a', '#4cb86a', '#3a9f5a', '#e0a23a', '#2f8f8a'];
  for (let s = 6; !bush && s < t.length; s += 9 + r() * 12) {
    const a = sampleAt(t, s), side = r() < 0.5 ? 1 : -1, h = halfAt(t, s), drop = Math.max(10, (elevAt(t, s) - gy) * 3), lat = side * (h + 7 + drop + 4 + r() * 38);
    const x = a.x + a.tz * lat, z = a.z - a.tx * lat, near = project(t, x, z), d = Math.hypot(x - near.sample.x, z - near.sample.z), nh = halfAt(t, near.sample.s), nd = Math.max(10, (elevAt(t, near.sample.s) - gy) * 3);
    if (d < nh + 7 + nd + 3 || inPaddock(x, z) || (identity === 'remote' && r() < 0.55)) continue;
    const k = 0.8 + r() * 0.8, ry = r() * 6;
    const ly = landY(x, z), round = r() < 0.45; trees.push({ x, y: ly + 1 * k, z, sx: k, sy: k, sz: k, ry });
    (round ? bushes : canopies).push({ x, y: ly + (round ? 3.6 : 4.2) * k, z, sx: k, sy: k * (round ? 1.15 : 1), sz: k, ry, c: palette[(r() * palette.length) | 0] });
  }
  if (trees.length) {
    // the same palette colour per tree on both tiers of a fir; shaded dark under the canopy and lighter toward the tips, and every tree casts a shadow
    const fir = tn('#ffffff', { scenery: { base: -2.7, h: 5, lo: 0.58, hi: 1.12 } }), fir2 = tn('#ffffff', { scenery: { base: -2, h: 3.6, lo: 0.78, hi: 1.14 } });
    scatter(new THREE.CylinderGeometry(0.22, 0.34, 2, 6), tn('#7a4f3a', { scenery: { base: -1, h: 2, lo: 0.7 } }), trees, true, true);
    scatter(new THREE.ConeGeometry(2.1, 5.4, 7), fir, canopies, true, true);
    scatter(new THREE.ConeGeometry(1.45, 4, 7), fir2, canopies.map((c) => ({ ...c, y: c.y + 2.5 * (c.sy ?? 1), sx: (c.sx ?? 1) * 0.92, sz: (c.sz ?? 1) * 0.92 })), true, true);
    scatter(new THREE.IcosahedronGeometry(2.4, 0), tn('#ffffff', { scenery: { base: -2.4, h: 4.6, lo: 0.62, hi: 1.1 } }), bushes, true, true);
  }

  // the city beyond: pastel towers in warm haze. Inked only where the ink would not look black through the fog.
  const windows = canvas(64, 128, (c) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 64, 128); for (let x = 6; x < 58; x += 14) for (let y = 8; y < 122; y += 14) { c.fillStyle = r() > 0.82 ? '#fff6c8' : '#8a93b8'; c.fillRect(x, y, 7, 8); } });
  const towers: (Spot & { v: number })[] = [], pastel = ['#f6c58a', '#ffd9a0', '#d4b0e0', '#9fd0ea', '#fff3d6', '#eba286', '#b8d8a0'];
  const want = bush || identity === 'remote' ? 0 : Math.max(260, Math.min(identity === 'urban' ? 900 : 520, Math.round(((x1 - x0 + 600) * (z1 - z0 + 600)) / (identity === 'urban' ? 1700 : 3500))));
  const extras: ((time: number) => void)[] = [];
  // an elevated road, parallel to the straightest stretch of the circuit and kept well clear of it (city circuits)
  function planViaduct() {
    let best = 0, bk = 1e9;
    for (let q = 0; q + 420 < t.length; q += 40) { let k = 0; for (let d = 0; d <= 420; d += 30) k += Math.abs(sampleAt(t, q + d).k); if (k < bk) { bk = k; best = q; } }
    const a = sampleAt(t, best), b = sampleAt(t, best + 420);
    for (const side of [1, -1]) {
      const off = side * (halfAt(t, best) + 85), A = { x: a.x + a.tz * off, z: a.z - a.tx * off }, B = { x: b.x + b.tz * off, z: b.z - b.tx * off };
      let ok = true; for (let f = 0; f <= 1.001; f += 0.1) { const x = A.x + (B.x - A.x) * f, z = A.z + (B.z - A.z) * f, q = project(t, x, z).sample; if (Math.hypot(x - q.x, z - q.z) < 62) ok = false; }
      if (ok) { const len = Math.hypot(B.x - A.x, B.z - A.z); return { A, B, len, near(x: number, z: number, m: number) { const dx = (B.x - A.x) / len, dz = (B.z - A.z) / len, u = Math.min(len, Math.max(0, (x - A.x) * dx + (z - A.z) * dz)); return Math.hypot(x - (A.x + dx * u), z - (A.z + dz * u)) < m; } }; }
    }
    return null;
  }
  const viaduct = identity === 'urban' ? planViaduct() : null;
  for (let tries = 0; towers.length < want && tries < 9000; tries++) {
    const x = x0 - 300 + r() * (x1 - x0 + 600), z = z0 - 300 + r() * (z1 - z0 + 600), near = project(t, x, z), d = Math.hypot(x - near.sample.x, z - near.sample.z);
    if (d < (identity === 'urban' ? 66 : 72) || inPaddock(x, z) || (viaduct && viaduct.near(x, z, 34))) continue;
    const h = identity === 'urban' ? (d < 120 ? 16 + r() * 30 : 34 + r() * 100) : d < 90 ? 6 + r() * 14 : 18 + r() * 60, v = (r() * 4) | 0; towers.push({ v, x, y: landY(x, z) + h / 2, z, sx: 9 + r() * 16, sy: h, sz: 9 + r() * 16, ry: r() * 3, c: pastel[(r() * pastel.length) | 0] });
  }
  // four silhouettes: a slab, a stepped tower, a drum with a crown, and a tapering spire with a mast
  const box = (w: number, h: number, d: number, y: number) => new THREE.BoxGeometry(w, h, d).translate(0, y, 0);
  const taper = new THREE.CylinderGeometry(0.28, 0.5, 1, 4).rotateY(Math.PI / 4), drum = new THREE.CylinderGeometry(0.5, 0.5, 1, 14), crown = new THREE.CylinderGeometry(0.6, 0.6, 0.05, 14).translate(0, 0.46, 0);
  const shapes = [new THREE.BoxGeometry(1, 1, 1), outlineMerge([box(1, 0.62, 1, -0.19), box(0.64, 0.38, 0.64, 0.31)]), outlineMerge([drum, crown]), outlineMerge([taper, box(0.04, 0.3, 0.04, 0.65)])];
  const towerMat = tn('#ffffff', { map: windows, scenery: { base: -0.5, h: 10, lo: 0.58 } });
  const away = (p: Spot) => { const q = project(t, p.x, p.z).sample; return Math.hypot(p.x - q.x, p.z - q.z); };
  const nearSet = new Set(towers.filter((p) => away(p) < 170));
  shapes.forEach((g, v) => { const mine = towers.filter((p) => p.v === v); scatter(g, towerMat, mine.filter((p) => nearSet.has(p)), true, true); scatter(g, towerMat, mine.filter((p) => !nearSet.has(p)), false, true); });
  if (identity === 'urban') {
    // rooftop billboards carrying the sponsors, sized to read from the pulled-back camera
    const ids = ['aurelia', 'ferro', 'skyline', 'prism', 'cyclone', 'lance', 'hover'], flat = towers.filter((p) => p.v < 2 && (p.sy ?? 0) > 26 && nearSet.has(p)).slice(0, 56), slab = new THREE.BoxGeometry(26.6, 9, 0.5).translate(0, 0, -0.32), bar = new THREE.BoxGeometry(22, 3, 0.5);
    ids.forEach((id, k) => {
      const list: Spot[] = flat.filter((_, i) => i % ids.length === k).map((p) => { const q = project(t, p.x, p.z).sample; return { x: p.x, y: p.y + (p.sy ?? 0) / 2 + 6.5, z: p.z, ry: Math.atan2(q.x - p.x, q.z - p.z) }; });
      scatter(new THREE.PlaneGeometry(26, 8), brandMaterial(BRANDS[id], 1024, 315, THREE.DoubleSide), list); scatter(slab, tn('#2a2540'), list, true); scatter(bar, tn(PALETTE.steelDark), list.map((l) => ({ ...l, y: l.y - 5.2 })));
    });
    if (viaduct) {
      const { A, B, len } = viaduct, dx = (B.x - A.x) / len, dz = (B.z - A.z) / len, ry = -Math.atan2(dz, dx), deckY = gy + 15, mid = { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 };
      const deck = inked(new THREE.Mesh(new THREE.BoxGeometry(len, 1.6, 14), tn('#dcd2c3'))); deck.position.set(mid.x, deckY, mid.z); deck.rotation.y = ry; scene.add(deck);
      for (const sd of [-1, 1]) { const rail = inked(new THREE.Mesh(new THREE.BoxGeometry(len, 1.1, 0.4), tn(sd > 0 ? PALETTE.teal : PALETTE.ember))); rail.position.set(mid.x - dz * sd * 6.8, deckY + 1.3, mid.z + dx * sd * 6.8); rail.rotation.y = ry; scene.add(rail); }
      const pillars: Spot[] = []; for (let u = 10; u < len; u += 28) pillars.push({ x: A.x + dx * u, y: gy + 7.2, z: A.z + dz * u, ry });
      scatter(new THREE.BoxGeometry(2.4, 14.4, 4.4), tn('#a9a095'), pillars, true);
      // moving traffic on the deck (a pure function of the race clock)
      const NV = 18, veh = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 1.3, 1.8), tn('#ffffff'), NV), dm = new THREE.Object3D(), vc = ['#e8412f', '#ffc23d', '#2f6fe0', '#fff3d6', '#14c4b8', '#ff6b3d'].map((c) => new THREE.Color(c));
      for (let i = 0; i < NV; i++) veh.setColorAt(i, vc[i % vc.length]); veh.frustumCulled = false; scene.add(veh);
      extras.push((time) => { for (let i = 0; i < NV; i++) { const dir = i % 2 ? 1 : -1, sp = 9 + (i % 5) * 2.2, f = (((time * sp * dir + i * 53) % len) + len) % len, lane = dir * (2.6 + (i % 3) * 1.3); dm.position.set(A.x + dx * f - dz * lane, deckY + 1.5, A.z + dz * f + dx * lane); dm.rotation.set(0, ry + (dir > 0 ? 0 : Math.PI), 0); dm.updateMatrix(); veh.setMatrixAt(i, dm.matrix); } veh.instanceMatrix.needsUpdate = true; });
    }
  }
  if (identity === 'remote') {
    // open land: rocky outcrops, distant mesas and wind turbines turning on the ridges
    const rocks: (Spot & { far: boolean })[] = [], mesas: Spot[] = [], rc = ['#c9895a', '#b8744c', '#d9a273', '#a8664a'];
    for (let tries = 0; rocks.length < 120 && tries < 6000; tries++) {
      const x = x0 - 400 + r() * (x1 - x0 + 800), z = z0 - 400 + r() * (z1 - z0 + 800), d = Math.hypot(x - project(t, x, z).sample.x, z - project(t, x, z).sample.z); if (d < 58) continue;
      const k = 2 + r() * 7; rocks.push({ far: d > 130, x, y: landY(x, z) + k * 0.35, z, sx: k * (0.8 + r() * 0.8), sy: k * (0.6 + r() * 0.7), sz: k * (0.8 + r() * 0.8), ry: r() * 6, c: rc[(r() * rc.length) | 0] });
    }
    for (let tries = 0; mesas.length < 18 && tries < 4000; tries++) {
      const x = x0 - 1000 + r() * (x1 - x0 + 2000), z = z0 - 1000 + r() * (z1 - z0 + 2000), d = Math.hypot(x - project(t, x, z).sample.x, z - project(t, x, z).sample.z); if (d < 380) continue;
      const hh = 40 + r() * 70; mesas.push({ x, y: landY(x, z) + hh / 2 - 3, z, sx: 60 + r() * 90, sy: hh, sz: 50 + r() * 80, ry: r() * 6, c: rc[(r() * rc.length) | 0] });
    }
    const rg = new THREE.IcosahedronGeometry(1, 0);
    const rockMat = tn('#ffffff', { scenery: { base: -1, h: 3, lo: 0.66 } }), mesaMat = tn('#ffffff', { scenery: { base: -0.5, h: 30, lo: 0.6 } });
    scatter(rg, rockMat, rocks.filter((q) => !q.far), true, true); scatter(rg, rockMat, rocks.filter((q) => q.far), false, true); scatter(new THREE.CylinderGeometry(0.8, 1, 1, 7), mesaMat, mesas, false, true);
    const white = tn('#dfe7f2'), blades: THREE.Group[] = [];
    for (let tries = 0; blades.length < 9 && tries < 3000; tries++) {
      const x = x0 - 300 + r() * (x1 - x0 + 600), z = z0 - 300 + r() * (z1 - z0 + 600), d = Math.hypot(x - project(t, x, z).sample.x, z - project(t, x, z).sample.z); if (d < 120 || d > 460) continue;
      const g = new THREE.Group(), ly = landY(x, z); g.position.set(x, ly, z); g.rotation.y = 0.9;
      const tw = (new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.95, 54, 8), white)); tw.position.y = 27; g.add(tw);
      const hub = new THREE.Group(); hub.position.set(0, 54, 1.3); g.add(hub); const nose = (new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), white)); nose.position.z = 0.4; hub.add(nose);
      const rot = new THREE.Group(); hub.add(rot); for (let k = 0; k < 3; k++) { const pv = new THREE.Group(); pv.rotation.z = (k * Math.PI * 2) / 3; const bl = (new THREE.Mesh(new THREE.BoxGeometry(1.1, 26, 0.35), white)); bl.position.y = 13.5; pv.add(bl); rot.add(pv); }
      scene.add(g); const ph = r() * 6; blades.push(rot); extras.push((time) => { rot.rotation.z = time * 0.7 + ph; });
    }
  }

  // sparks for impacts (opaque orange in daylight: additive light would vanish against a bright world)
  const MAX = 220, p = new Float32Array(MAX * 3).fill(-99), v = Array.from({ length: MAX }, () => ({ x: 0, y: 0, z: 0, life: 0 }));
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ff8a2a', size: 0.3, transparent: true, depthWrite: false, toneMapped: false }));
  sparks.frustumCulled = false; scene.add(sparks);
  // anime style: sparks become inked four-point glints
  const glint = canvas(64, 64, (c) => { c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, r = i % 2 ? 9 : 29; c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } c.closePath(); c.fillStyle = '#fff3b0'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); });
  const sparkMat = sparks.material as THREE.PointsMaterial, glintMat = new THREE.PointsMaterial({ map: glint, size: 0.85, transparent: true, alphaTest: 0.4, depthWrite: false, toneMapped: false });
  let anime = false;
  let next = 0;
  const wind = createWind(scene);
  // dust and smoke: flat soft discs that swell and fade. A tiny shader gives each puff its own size, colour and fade without sorting.
  const DN = 280, dp = new Float32Array(DN * 3).fill(-99), dcol = new Float32Array(DN * 3), dpf = new Float32Array(DN * 2), dv = Array.from({ length: DN }, () => ({ x: 0, y: 0, z: 0, age: 0, life: 0, size: 1, grow: 1 }));
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dgeo.setAttribute('aColor', new THREE.BufferAttribute(dcol, 3)); dgeo.setAttribute('aPuff', new THREE.BufferAttribute(dpf, 2));
  const dustMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uScale: { value: 620 }, uAnime: { value: 0 } },
    vertexShader: 'attribute vec3 aColor; attribute vec2 aPuff; varying vec3 vC; varying float vA; uniform float uScale; uniform float uAnime; void main(){ vC = aColor; vA = aPuff.x; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aPuff.y * uScale / max(1.0, -mv.z) * mix(1.0, smoothstep(0.1, 0.5, aPuff.x), uAnime); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vC; varying float vA; uniform float uAnime; void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q); if (r > 0.5) discard; if (uAnime > 0.5) { if (vA < 0.1) discard; vec3 col = mix(vC * 0.8, mix(vC, vec3(1.0), 0.5), step(length(q - vec2(-0.1, 0.1)), 0.32)); gl_FragColor = vec4(mix(col, vec3(0.078, 0.071, 0.122), step(0.42, r)), 1.0); return; } gl_FragColor = vec4(vC, vA * 0.7 * smoothstep(0.5, 0.4, r)); }' });
  const dust = new THREE.Points(dgeo, dustMat); dust.frustumCulled = false; scene.add(dust);
  const tones = ['#b89a72', '#e8d6b4', '#bdb6c9'].map((c) => new THREE.Color(c));
  let dnext = 0;
  // chips of debris: small dark shards thrown by hard impacts (they bounce once)
  const CN = 90, cp = new Float32Array(CN * 3).fill(-99), cv = Array.from({ length: CN }, () => ({ x: 0, y: 0, z: 0, life: 0 }));
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(cp, 3));
  const chips = new THREE.Points(cg, new THREE.PointsMaterial({ color: '#2a2540', size: 0.55, toneMapped: false })); chips.frustumCulled = false; scene.add(chips);
  let cnext = 0;
  return {
    scene, key, gantries, pits,
    /** where the spectators are (none on a country road) */
    crowds: venue?.crowds ?? [],
    /** Keep the sky centred on the camera. */
    follow(pos: THREE.Vector3) { dome.position.copy(pos); },
    /** Everything alive in the world, as a pure function of the race clock: light drift, flags, crowds, screens, traffic. */
    update(time: number, info?: BoardInfo) { key.intensity = LIGHT.keyPower * sun(time) / 0.95; venue?.update(time, info); country?.update(time); for (const f of extras) f(time); },
    /** the country road's own moving parts (null on a circuit) */
    country,
    /** Call each frame with the car's position and velocity; amount is 0..1. */
    /** Switch the anime look for impacts (glint sparks, cartoon puffs). Only has an effect when the comic impacts are enabled. */
    setAnime(on: boolean, impacts = false) { anime = on; sparks.material = on && impacts ? glintMat : sparkMat; dustMat.uniforms.uAnime.value = on && impacts ? 1 : 0; },
    /** Wind streaks, flowing past the car. */
    streak: wind,
    /** Sparks scale with the impact; hard ones also throw chips of debris and a puff of smoke. */
    burst(x: number, y: number, z: number, vx: number, vz: number, n: number) {
      for (let i = 0; i < n; i++) { const k = next++ % MAX; p.set([x, y, z], k * 3); v[k] = { x: vx * 0.6 + (Math.random() - 0.5) * 14, y: Math.random() * 7, z: vz * 0.6 + (Math.random() - 0.5) * 14, life: 0.3 + Math.random() * 0.4 }; }
      if (n > 16) for (let i = 0; i < Math.round(n / 4); i++) { const k = cnext++ % CN; cp.set([x, y + 0.2, z], k * 3); cv[k] = { x: vx * 0.4 + (Math.random() - 0.5) * 9, y: 2 + Math.random() * 6, z: vz * 0.4 + (Math.random() - 0.5) * 9, life: 1.1 + Math.random() * 0.6 }; }
      if (n > 12) this.dust(x, y, z, vx * 0.15, vz * 0.15, 3 + Math.round(n / 8), 2);
    },
    /** A few puffs of dust kicked up at a point (tone 0 broken ground, 1 pale grit, 2 smoke). */
    dust(x: number, y: number, z: number, vx: number, vz: number, n: number, tone = 0) {
      for (let i = 0; i < n; i++) { const k = dnext++ % DN, c = tones[tone]; dp.set([x + (Math.random() - 0.5) * 1.2, y, z + (Math.random() - 0.5) * 1.2], k * 3); dcol.set([c.r, c.g, c.b], k * 3); dv[k] = { x: vx * -0.25 + (Math.random() - 0.5) * 3, y: 0.8 + Math.random() * 2.2, z: vz * -0.25 + (Math.random() - 0.5) * 3, age: 0, life: 0.7 + Math.random() * 0.8, size: 1.0 + Math.random() * 1.2, grow: 1.6 + Math.random() * 1.6 }; }
    },
    /** Match the puff size to the camera: pixels per world metre at 1 m distance. */
    lens(heightPx: number, fovDeg: number) { dustMat.uniforms.uScale.value = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360)); },
    tick(dt: number) {
      for (let k = 0; k < DN; k++) { const d = dv[k]; if (d.life <= 0) continue; d.age += dt; if (d.age >= d.life) { d.life = 0; dp[k * 3 + 1] = -99; dpf[k * 2] = 0; continue; } const f = d.age / d.life; dp[k * 3] += d.x * dt; dp[k * 3 + 1] += d.y * dt; dp[k * 3 + 2] += d.z * dt; d.y *= Math.exp(-1.6 * dt); d.x *= Math.exp(-1.2 * dt); d.z *= Math.exp(-1.2 * dt); dpf[k * 2] = (1 - f) * Math.min(1, f * 8); dpf[k * 2 + 1] = d.size + d.grow * f; }
      dgeo.attributes.position.needsUpdate = true; dgeo.attributes.aPuff.needsUpdate = true; dgeo.attributes.aColor.needsUpdate = true;
      for (let k = 0; k < CN; k++) { const c = cv[k]; if (c.life <= 0) continue; c.life -= dt; c.y -= 22 * dt; cp[k * 3] += c.x * dt; cp[k * 3 + 2] += c.z * dt; let y = cp[k * 3 + 1] + c.y * dt; if (y < 0.08) { y = 0.08; c.y = Math.abs(c.y) * 0.35; c.x *= 0.6; c.z *= 0.6; } cp[k * 3 + 1] = c.life > 0 ? y : -99; }
      cg.attributes.position.needsUpdate = true;
      for (let k = 0; k < MAX; k++) { const s = v[k]; if (s.life <= 0) continue; s.life -= dt; s.y -= 20 * dt; p[k * 3] += s.x * dt; p[k * 3 + 1] = s.life > 0 ? Math.max(0.05, p[k * 3 + 1] + s.y * dt) : -99; p[k * 3 + 2] += s.z * dt; } sg.attributes.position.needsUpdate = true; },
    dispose() { glintMat.map?.dispose(); glintMat.dispose(); scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.LineSegments) { o.geometry.dispose(); for (const m of [o.material].flat()) { if (m === outlineMaterial) continue; (m as THREE.MeshBasicMaterial).map?.dispose(); m.dispose(); } } }); },
  };
}

/**
 * Wind lines: long, faint streaks that flow past a car along its direction of travel, starting beside and above it (never far ahead).
 * One set follows the player in a race; the opening hangs a set on every car while the race is held still.
 * `spread` starts them already strung out along the car, so they look right on a frozen frame. Call with the car's position and velocity; amount is 0..1.
 */
export function createWind(scene: THREE.Object3D, spread = false) {
  const SN = 56, sp = new Float32Array(SN * 6), sc = new Float32Array(SN * 8);
  const place = (low: boolean) => ({ lat: (Math.random() < 0.5 ? -1 : 1) * (1.7 + Math.random() * 4.6), h: (low ? 0.4 : 0.3) + Math.random() * (low ? 1.6 : 3.4), len: 0.6 + Math.random() * 0.8 });
  const sx = Array.from({ length: SN }, () => (spread ? { ...place(false), ahead: -18 + Math.random() * 26 } : { lat: 0, h: 0, ahead: -99, len: 1 }));
  for (let i = 0; i < SN; i++) sc.set([1, 1, 1, 1, 1, 1, 1, 0], i * 8); // solid at the head, fading to nothing
  const stg = new THREE.BufferGeometry(); stg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); stg.setAttribute('color', new THREE.BufferAttribute(sc, 4));
  const streakMat = new THREE.LineBasicMaterial({ vertexColors: true, color: '#fffaf0', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const streaks = new THREE.LineSegments(stg, streakMat); streaks.frustumCulled = false; scene.add(streaks);
  let wdx = 0, wdz = 1, first = spread;
  return (x: number, y: number, z: number, vx: number, vz: number, amount: number, dt: number, low = false) => {
    streaks.visible = amount > 0.01;
    streakMat.opacity = amount * 0.5; if (!streaks.visible) return;
    const sp2 = Math.hypot(vx, vz) || 1, k = first ? 1 : 1 - Math.exp(-9 * dt); first = false;
    wdx += (vx / sp2 - wdx) * k; wdz += (vz / sp2 - wdz) * k; const wl = Math.hypot(wdx, wdz) || 1, dx = wdx / wl, dz = wdz / wl;
    const len = Math.min(7, 1.2 + 0.07 * sp2) * (0.6 + 0.4 * amount);
    for (let i = 0; i < SN; i++) {
      const q = sx[i]; q.ahead -= sp2 * 0.8 * dt;
      if (q.ahead < -18) Object.assign(q, place(low), { ahead: 2 + Math.random() * 8 });
      const px = x + dx * q.ahead + dz * q.lat, pz = z + dz * q.ahead - dx * q.lat, L = len * q.len;
      sp.set([px, y + q.h, pz, px + dx * L, y + q.h, pz + dz * L], i * 6);
    }
    stg.attributes.position.needsUpdate = true;
  };
}

/** Merge a few small geometries into one (position, normal and uv only). */
function outlineMerge(geos: THREE.BufferGeometry[]) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const g of geos) {
    const base = pos.length / 3, p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u.getX(i), u.getY(i)); }
    for (const i of g.index!.array) idx.push(base + i);
  }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.setIndex(idx);
  return m;
}
