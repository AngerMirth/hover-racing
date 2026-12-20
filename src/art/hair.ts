import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { characterOutline, outlineHull } from './toon.ts';
import { canvas } from './kit.ts';
import { HEAD, headPoint, capGeo, faceZ, type BeardStyle, type HairStyle, type PartFn } from './people.ts';

/**
 * Hair, the stylised-game way: not one solid shape but several overlapping LOCKS (flattened, tapered, curved tubes) laid over a cap that follows the skull, so the silhouette
 * is clumped and has volume. Every piece wears the same painted strand texture (dark streaks, a soft highlight band) and an underlayer in a darker tone gives depth.
 * Pieces overlap, so the ink outline draws a line wherever one lock lies over another, which is what makes it read as cel-shaded hair.
 */
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;

/** one shared painted strand map: v runs root (0) to tip (1), u wraps; greyscale, multiplied by the hair colour */
let tex: THREE.Texture | null = null;
export function hairTexture() {
  return (tex ??= (() => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const t = canvas(128, 256, (c, w, h) => {
      const Y = (v: number) => (1 - v) * h;                                    // canvas top = tip, bottom = root
      c.fillStyle = '#e6e6e6'; c.fillRect(0, 0, w, h);
      const wrap = (fn: (dx: number) => void) => { fn(0); fn(-w); fn(w); };
      // broad soft light and dark bands running down the hair
      for (let i = 0; i < 9; i++) { const x = rnd() * w, bw = 8 + rnd() * 14, dark = i % 2 === 0; wrap((dx) => { const g = c.createLinearGradient(x + dx - bw, 0, x + dx + bw, 0); const a = dark ? 0.2 : 0.0; g.addColorStop(0, `rgba(0,0,0,0)`); g.addColorStop(0.5, dark ? `rgba(40,30,50,${a + 0.12})` : 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x + dx - bw, 0, bw * 2, h); }); }
      // dark strand streaks, wavy, root to near the tip
      for (let i = 0; i < 26; i++) {
        const x = rnd() * w, w0 = 1.6 + rnd() * 3.4, v0 = rnd() * 0.25, v1 = 0.55 + rnd() * 0.45, sway = (rnd() - 0.5) * 10;
        wrap((dx) => { c.strokeStyle = `rgba(35,25,45,${0.2 + rnd() * 0.22})`; c.lineWidth = w0; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + dx, Y(v0)); c.quadraticCurveTo(x + dx + sway, Y((v0 + v1) / 2), x + dx - sway * 0.4, Y(v1)); c.stroke(); });
      }
      // the highlight: a lighter band across the middle of the lock, broken up by gaps, plus a few bright strands
      for (let i = 0; i < 14; i++) {
        const x = rnd() * w, w1 = 2 + rnd() * 5, v0 = 0.3 + rnd() * 0.08, v1 = v0 + 0.16 + rnd() * 0.16;
        wrap((dx) => { const g = c.createLinearGradient(0, Y(v0), 0, Y(v1)); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x + dx - w1 / 2, Y(v1), w1, Y(v0) - Y(v1)); });
      }
      // roots in shadow, tips a touch darker
      let g = c.createLinearGradient(0, Y(0), 0, Y(0.26)); g.addColorStop(0, 'rgba(25,15,35,0.5)'); g.addColorStop(1, 'rgba(25,15,35,0)'); c.fillStyle = g; c.fillRect(0, Y(0.26), w, Y(0) - Y(0.26));
      g = c.createLinearGradient(0, Y(0.8), 0, Y(1)); g.addColorStop(0, 'rgba(25,15,35,0)'); g.addColorStop(1, 'rgba(25,15,35,0.28)'); c.fillStyle = g; c.fillRect(0, 0, w, Y(0.8));
    });
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; return t;
  })());
}
/** painted highlights as an emissive map (black = none), so even black hair shows a lit band and bright strands; v runs root to tip like the strand map */
let glow: THREE.Texture | null = null;
export function hairGlow() {
  return (glow ??= (() => {
    let seed = 91; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const t = canvas(128, 256, (c, w, h) => {
      const Y = (v: number) => (1 - v) * h; c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
      const wrap = (fn: (dx: number) => void) => { fn(0); fn(-w); fn(w); };
      for (let i = 0; i < 11; i++) {
        const x = rnd() * w, w1 = 3 + rnd() * 9, v0 = 0.26 + rnd() * 0.1, v1 = v0 + 0.2 + rnd() * 0.2, a = 0.5 + rnd() * 0.5;
        wrap((dx) => { const g = c.createLinearGradient(0, Y(v0), 0, Y(v1)); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x + dx - w1 / 2, Y(v1), w1, Y(v0) - Y(v1)); });
      }
      for (let i = 0; i < 10; i++) { const x = rnd() * w, v0 = 0.1 + rnd() * 0.4, v1 = v0 + 0.2 + rnd() * 0.3; wrap((dx) => { c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x + dx, Y(v0)); c.quadraticCurveTo(x + dx + 3, Y((v0 + v1) / 2), x + dx - 1, Y(v1)); c.stroke(); }); }
    });
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; return t;
  })());
}
/** the glow colour for a hair colour: the hair lightened, so the highlight is a lighter tone of itself */
export const glowColour = (hex: string) => { const c = new THREE.Color(hex); c.lerp(new THREE.Color('#ffffff'), 0.42).multiplyScalar(0.62); return c; };
/** the underlayer colour for a hair colour */
export const shadeColour = (hex: string, k = 0.66) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };

/** a lock: a flattened tube along the points, fat at the root and tapering to a rounded tip (blunt = a cut end), uv along its length for the strand texture */
interface LockOpts { w: number; tip?: number; flat?: number; blunt?: number; u0?: number; ur?: number }
export function lockGeo(pts: THREE.Vector3[], o: LockOpts) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), N = 18, R = 10, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const c = v3(0, HEAD.cy, 0), flat = o.flat ?? 0.62, tip = o.tip ?? 0.22, blunt = o.blunt ?? 3, u0 = o.u0 ?? 0, ur = o.ur ?? 0.3;
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = curve.getPoint(t), T = curve.getTangent(t), n1 = p.clone().sub(c); n1.addScaledVector(T, -n1.dot(T)); if (n1.lengthSq() < 1e-8) n1.set(0, 1, 0); n1.normalize();
    const b = T.clone().cross(n1).normalize(), a = Math.max(0.02, (1 - t ** blunt) ** 0.5) * o.w * (1 + (tip - 1) * t);
    for (let j = 0; j <= R; j++) {
      const th = (j / R) * Math.PI * 2, co = Math.cos(th), si = Math.sin(th);
      pos.push(p.x + b.x * co * a + n1.x * si * a * flat, p.y + b.y * co * a + n1.y * si * a * flat, p.z + b.z * co * a + n1.z * si * a * flat);
      const nx = b.x * co * flat + n1.x * si, ny = b.y * co * flat + n1.y * si, nz = b.z * co * flat + n1.z * si, l = Math.hypot(nx, ny, nz) || 1; nor.push(nx / l, ny / l, nz / l);
      uv.push(u0 + (j / R) * ur, t);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + 1, d = a + R + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

/** give a cap its strand uv: u round the head, v from the crown (0) down to the hairline, so the strands radiate from the crown like parted hair */
function withUV(g0: THREE.BufferGeometry, reps = 1.2, vs = 1.25) {
  const g = g0.toNonIndexed(), p = g.getAttribute('position'), uv = new Float32Array(p.count * 2), c = v3(0, HEAD.cy, 0), d = v3();
  for (let i = 0; i < p.count; i += 3) {
    const us: number[] = [], vv: number[] = [];
    for (let k = 0; k < 3; k++) { d.fromBufferAttribute(p, i + k).sub(c); us.push(Math.hypot(d.x, d.z) < 2e-3 ? NaN : Math.atan2(d.x, d.z) / (2 * Math.PI)); vv.push(Math.acos(clamp(d.y / (d.length() || 1), -1, 1)) / vs); }
    const ok = us.filter((x) => !Number.isNaN(x)); if (Math.max(...ok) - Math.min(...ok) > 0.5) for (let k = 0; k < 3; k++) if (us[k] < 0) us[k] += 1;
    const avg = ok.length ? ok.reduce((s, x) => s + x, 0) / ok.length : 0;
    for (let k = 0; k < 3; k++) { uv[(i + k) * 2] = (Number.isNaN(us[k]) ? avg : us[k]) * reps; uv[(i + k) * 2 + 1] = vv[k]; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

interface Cap { front: number; side: number; back: number; k: number; up?: number }
const CAPS: Record<HairStyle, Cap | null> = {
  bald: null, mohawk: null,
  crop: { front: 0.58, side: 0.2, back: -0.25, k: 1.04 },
  side: { front: 0.62, side: 0.12, back: -0.5, k: 1.06 },
  quiff: { front: 0.62, side: 0.12, back: -0.5, k: 1.05 },
  long: { front: 0.62, side: 0.02, back: -0.62, k: 1.07 },
  bob: { front: 0.62, side: 0.1, back: -0.42, k: 1.07 },
  pony: { front: 0.62, side: 0.12, back: -0.5, k: 1.05 },
  bun: { front: 0.62, side: 0.12, back: -0.5, k: 1.05 },
  curly: { front: 0.42, side: 0.0, back: -0.3, k: 1.14, up: 1.05 },
};

/** A hairstyle or beard is many small pieces; they are collected and merged into one mesh per material plus one shared outline hull, so the whole style costs a few draw calls instead of dozens. */
interface Piece { geo: THREE.BufferGeometry; mat: THREE.Material; ink: boolean }
function combine(g: THREE.Group, items: Piece[]) {
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>(), inked: THREE.BufferGeometry[] = [];
  for (const it of items) { const n = it.geo.index ? it.geo.toNonIndexed() : it.geo; if (!by.has(it.mat)) by.set(it.mat, []); by.get(it.mat)!.push(n); if (it.ink) inked.push(n); }
  for (const [mat, list] of by) { const merged = mergeGeometries(list, false); if (!merged) continue; const m = new THREE.Mesh(merged, mat); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  const hull = inked.length ? outlineHull(inked, characterOutline) : null; if (hull) g.add(hull);
}

/**
 * A curtain of hair: a smooth sheet round the sides and back that hangs from under the cap to a (wavy) hem, flaring out from the head. It fills the gaps between locks so no light shows
 * through; the locks lie over it. az0..az1 in degrees from the front (+ toward +x), top = where it starts (inside the cap), hem(az) = the y it ends at, out = its radius at the hem.
 */
function curtainGeo(az0: number, az1: number, top: number, hem: (az: number) => number, out: number, rows = 14, cols = 40) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= cols; j++) {
    const az = az0 + ((az1 - az0) * j) / cols, a = (az * Math.PI) / 180, yb = hem(az);
    for (let i = 0; i <= rows; i++) {
      const t = i / rows, y = top + (yb - top) * t, e = t * t * (3 - 2 * t), r = (0.158 + (out - 0.158) * e) * (1 + 0.05 * Math.sin(t * Math.PI));
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r * 0.97 - 0.004); uv.push((az / 360) * 2.2, t);
    }
  }
  for (let j = 0; j < cols; j++) for (let i = 0; i < rows; i++) { const a = j * (rows + 1) + i, b = a + 1, c = a + rows + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/**
 * Build a hairstyle on `head`. `mat` is the hair colour (carries the strand map), `matD` a darker tone of it for the underlayer.
 * Returns a group so a style can be swapped out.
 */
export function buildHair(style: HairStyle, _part: PartFn, mat: THREE.Material, matD: THREE.Material, head: THREE.Group) {
  const g = new THREE.Group(); head.add(g); let uc = 0; const items: Piece[] = [], add = (geo: THREE.BufferGeometry, m: THREE.Material, _p: unknown, ink = true) => { items.push({ geo, mat: m, ink }); };
  /** a point on the head, az round from the front (+ = toward +x), el up from the horizon, k = how far out */
  const S = (az: number, el: number, k = 1.08) => { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; return headPoint(v3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), k); };
  const at = (p: THREE.Vector3, x = 0, y = 0, z = 0) => p.clone().add(v3(x, y, z));
  const lock = (pts: THREE.Vector3[], w: number, o: Partial<LockOpts> = {}, dark = false, ink = true) => {
    // an extra first point sunk into the head buries the root, so its end never pokes through the cap
    const r0 = pts[0].clone().sub(v3(0, HEAD.cy, 0)).normalize().multiplyScalar(-0.05).add(pts[0]);
    return add(lockGeo([r0, ...pts], { w, u0: (uc++ * 0.37) % 1, ...o }), dark ? matD : mat, g, ink);
  };
  const blob = (r: number, p: THREE.Vector3, sx = 1, sy = 1, sz = 1, dark = false, ink = false) => { const geo = new THREE.SphereGeometry(r, 14, 10); geo.scale(sx, sy, sz); geo.translate(p.x, p.y, p.z); add(geo, dark ? matD : mat, g, ink); };
  const cap = CAPS[style];
  if (cap) add(withUV(capGeo(cap.front, cap.side, cap.back, cap.k, cap.up)), mat, g);
  /** hair that hangs down the back from the crown: azimuths in degrees, how far down (y at the tip), how far out */
  const back = (azs: number[], lens: (i: number) => number, out: number, dark: boolean, curl = 0, w = 0.075, blunt = 3) => azs.forEach((az, i) => {
    const a = (az * Math.PI) / 180, L = lens(i), sx = Math.sin(a), sz = Math.cos(a);
    lock([S(az, 72, 1.04), S(az, 28, 1.13), S(az, -18, 1.16), v3(sx * (out - curl), L, sz * (out - curl))], w, { blunt, tip: 0.5 }, dark);
  });
  /** a fringe: locks that start at the crown front and sweep over the forehead */
  const fringe = (azs: number[], sweep: number, endEl: number, w: number, blunt = 3) => azs.forEach((az, i) => {
    lock([S(az + sweep * 0.3, 76, 1.05), S(az + sweep * 0.6, 66 - i % 2 * 3, 1.15), S(az + sweep, endEl + (i % 2) * 4, 1.14)], w, { blunt, tip: 0.3, flat: 0.55 });
  });
  switch (style) {
    case 'crop':
      for (let i = 0; i < 9; i++) { const az = -160 + i * 40; lock([S(az, 84, 1.04), S(az, 66, 1.12), S(az, 46, 1.12)], 0.03, { tip: 0.4 }, i % 2 === 1); }
      fringe([-22, 0, 22], 0, 52, 0.034);
      break;
    case 'side':
      fringe([30, 22, 14, 6], -52, 48, 0.048);
      for (const [az, el] of [[52, 70], [62, 52], [72, 36]]) lock([S(az, el + 12, 1.05), S(az + 8, el, 1.14), S(az + 16, el - 18, 1.1)], 0.04, { tip: 0.3 });
      lock([S(150, 60, 1.05), S(170, 30, 1.14), S(180, 6, 1.1)], 0.05, { tip: 0.4 }, true);
      break;
    case 'quiff':
      for (let i = 0; i < 6; i++) { const az = -35 + i * 14, r = S(az, 44, 1.06), mid = at(S(az * 0.9, 60, 1.2), 0, 0.045, 0.06), end = at(S(az * 0.75, 78, 1.17), 0, 0.03, -0.075); lock([r, mid, end], 0.05 - Math.abs(az) * 0.0004, { tip: 0.4, flat: 0.7 }, i % 2 === 1); }
      for (const s of [-1, 1]) lock([S(s * 60, 66, 1.05), S(s * 78, 44, 1.14), S(s * 88, 22, 1.1)], 0.04, { tip: 0.4 }, true);
      break;
    case 'long':
      add(curtainGeo(78, 282, 0.3, (az) => -0.05 - 0.04 * Math.sin(az * 0.21) ** 2, 0.2), matD, g, true);
      back([95, 120, 145, 170, 195, 220, 245, 265], (i) => -0.03 - (i % 3) * 0.03, 0.17, true, 0, 0.085);
      back([105, 130, 155, 180, 205, 230, 255], (i) => -0.08 - ((i + 1) % 3) * 0.03, 0.19, false, 0.01, 0.078);
      for (const s of [-1, 1]) { lock([S(s * 74, 68, 1.05), S(s * 86, 30, 1.14), v3(s * 0.178, -0.02, 0.03)], 0.05, { tip: 0.45 }); lock([S(s * 70, 70, 1.06), S(s * 80, 40, 1.14), v3(s * 0.168, 0.07, 0.07)], 0.032, { tip: 0.4 }, true); }
      fringe([-34, -14, 6, 26], -26, 50, 0.046);
      break;
    case 'bob':
      add(curtainGeo(78, 282, 0.3, (az) => 0.075 + 0.012 * Math.sin(az * 0.2), 0.195), matD, g, true);
      back([95, 120, 145, 170, 195, 220, 245, 265], () => 0.08, 0.17, true, 0.01, 0.085, 6);
      back([105, 135, 165, 195, 225, 255], (i) => 0.06 + (i % 2) * 0.012, 0.19, false, 0.03, 0.09, 6);
      for (const s of [-1, 1]) lock([S(s * 74, 66, 1.05), S(s * 86, 32, 1.14), v3(s * 0.176, 0.1, 0.03), v3(s * 0.158, 0.065, 0.06)], 0.055, { tip: 0.6, blunt: 6 });
      fringe([-40, -20, 0, 20, 40], 0, 48, 0.044, 6);
      break;
    case 'pony': {
      const tie = at(S(180, 46, 1.1), 0, 0, 0);
      blob(0.03, tie, 1, 0.8, 1, true, true);
      [-0.036, -0.012, 0.012, 0.036].forEach((x, i) => lock([at(tie, x * 0.5), at(tie, x * 1.1, -0.07, -0.05), at(tie, x * 1.7, -0.17, -0.07 + (i % 2) * 0.01), at(tie, x * 1.2, -0.29 + (i % 2) * 0.03, -0.05)], 0.034, { tip: 0.25, blunt: 4 }, i % 2 === 1));
      fringe([-26, -8, 10, 28], -34, 50, 0.04);
      for (const s of [-1, 1]) lock([S(s * 66, 68, 1.05), S(s * 82, 40, 1.13), S(s * 96, 22, 1.1)], 0.036, { tip: 0.4 });
      break;
    }
    case 'bun': {
      const c0 = at(S(180, 72, 1.0), 0, 0.045, -0.035);
      blob(0.07, c0, 1, 0.9, 1, false, true);
      for (let i = 0; i < 3; i++) lock([at(c0, -0.075, -0.005 + i * 0.02, 0.0), at(c0, 0, 0.055 - i * 0.012, -0.075), at(c0, 0.075, -0.005 + i * 0.02, 0.0)], 0.022, { tip: 0.8, blunt: 6, flat: 0.9 }, i === 1, false);
      fringe([-30, -10, 10, 30], -30, 50, 0.04);
      for (const s of [-1, 1]) lock([S(s * 66, 68, 1.05), S(s * 82, 40, 1.13), S(s * 96, 22, 1.1)], 0.036, { tip: 0.4 });
      break;
    }
    case 'curly': {
      // chunky ringlets: short fat hooked locks standing off the scalp, an inner dark layer under a lighter outer one
      const rng = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * Math.PI * 2 * 2.3 + 0.3, tl = 0.18 + (i * 0.37 % 1) * 0.8, u = v3(Math.sin(a) * Math.sin(tl * 1.7), Math.cos(tl * 1.7), Math.cos(a) * Math.sin(tl * 1.7));
        if (u.z > 0.55 && u.y < 0.5) continue;
        const dark = i % 3 === 0, root = headPoint(u, 1.06), n = u.clone().normalize(), tg = v3(-n.z, 0, n.x).normalize().multiplyScalar(rng(i, 2) > 0.5 ? 1 : -1);
        const L = 0.05 + rng(i, 3) * 0.025, pts = [root, root.clone().addScaledVector(n, L), root.clone().addScaledVector(n, L * 1.3).addScaledVector(tg, L * 0.8), root.clone().addScaledVector(n, L * 0.7).addScaledVector(tg, L * 1.5).add(v3(0, -L * 0.5, 0))];
        lock(pts, 0.036 + rng(i, 4) * 0.012, { tip: 0.55, blunt: 5, flat: 0.95 }, dark, false);
      }
      break;
    }
    case 'mohawk': {
      add(withUV(capGeo(0.62, 0.3, -0.1, 1.012)), matD, g, false);
      for (let i = 0; i < 8; i++) {
        const f = i / 7, ph = ((58 + f * 98) * Math.PI) / 180, d = v3(0, Math.sin(ph), Math.cos(ph)), root = headPoint(d, 1.02), h = 0.1 - Math.abs(f - 0.4) * 0.06, tilt = v3(0, -Math.cos(ph) * 0.35, -Math.sin(ph) * 0.35).multiplyScalar(0.3);
        lock([at(root, 0, -0.01, 0), root.clone().addScaledVector(d, h * 0.55), root.clone().addScaledVector(d, h).add(tilt)], 0.032, { tip: 0.2, flat: 2.0, blunt: 2 }, i % 2 === 1);
      }
      break;
    }
    default: break;
  }
  combine(g, items);
  return g;
}

// ---------------------------------------------------------------- facial hair
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** a patch of the face: the skull surface kept where `keep` says (head space), pushed out by `kf`; its strand uv runs down the face from the cheek (root) to the chin (tip) */
function faceShell(keep: (x: number, y: number, z: number) => boolean, kf: (x: number, y: number, z: number) => number) {
  const sph = new THREE.SphereGeometry(1, 110, 76), pos = sph.getAttribute('position'), ix = sph.getIndex()!, c0 = v3(0, HEAD.cy, 0), P: THREE.Vector3[] = [], u = v3(), out: number[] = [];
  for (let i = 0; i < pos.count; i++) P.push(headPoint(u.fromBufferAttribute(pos, i), 1));
  for (let i = 0; i < ix.count; i += 3) {
    const a = P[ix.getX(i)], b = P[ix.getX(i + 1)], c = P[ix.getX(i + 2)], mx = (a.x + b.x + c.x) / 3, my = (a.y + b.y + c.y) / 3, mz = (a.z + b.z + c.z) / 3;
    if (!keep(mx, my, mz)) continue;
    for (const p of [a, b, c]) { const k = kf(p.x, p.y, p.z); out.push(c0.x + p.x * k, c0.y + (p.y - c0.y) * k, c0.z + p.z * k); }
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g = mergeVertices(g, 1e-4); g.computeVertexNormals();
  const q = g.getAttribute('position'), uv = new Float32Array(q.count * 2); for (let i = 0; i < q.count; i++) { uv[i * 2] = q.getX(i) * 5; uv[i * 2 + 1] = clamp((0.2 - q.getY(i)) / 0.26, 0, 1); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
const lowerFace = (x: number, y: number, z: number) => z > -0.02 && y < 0.125 + 0.075 * sm(0.06, 0.14, Math.abs(x));
const mouthHole = (x: number, y: number, z: number) => z > 0.05 && (x / 0.052) ** 2 + ((y - 0.097) / 0.02) ** 2 < 1;

/** facial hair on `head`: stubble (a tinted skin-tone patch), moustache, goatee, short and full beards; same strand texture as the hair, in the hair colour */
export function buildBeard(style: BeardStyle, _part: PartFn, mat: THREE.Material, matS: THREE.Material, head: THREE.Group) {
  const g = new THREE.Group(); head.add(g); if (style === 'none') return g; const items: Piece[] = [], add = (geo: THREE.BufferGeometry, m: THREE.Material, _p: unknown, ink = true) => { items.push({ geo, mat: m, ink }); };
  const shell = (keep: (x: number, y: number, z: number) => boolean, kf: (x: number, y: number, z: number) => number, m: THREE.Material, ink: boolean) => add(faceShell(keep, kf), m, g, ink);
  const stache = (w: number, drop: number, thick = 0.62) => { for (const s of [-1, 1]) { const P = (x: number, y: number, up = 0.008) => v3(s * x, y, faceZ(x, y) + up); add(lockGeo([P(0.004, 0.121), P(0.03, 0.119, 0.012), P(0.058, 0.108 - drop * 0.3, 0.01), P(0.074, 0.094 - drop, 0.004)], { w, tip: 0.45, flat: thick, blunt: 4, u0: s * 0.2 }), mat, g, true); } };
  switch (style) {
    case 'stubble': shell((x, y, z) => (lowerFace(x, y, z) || (Math.abs(x) < 0.07 && y > 0.1 && y < 0.138 && z > 0.07)) && !mouthHole(x, y, z), () => 1.01, matS, false); break;
    case 'moustache': stache(0.02, 0.012); break;
    case 'goatee': shell((x, y, z) => Math.abs(x) < 0.05 + 0.02 * sm(0.05, 0.0, y) && y < 0.074 && z > 0.02 && !mouthHole(x, y, z), (x, y) => 1.05 + 0.05 * sm(0.07, 0.0, y), mat, true); stache(0.02, 0.012); break;
    case 'short': shell((x, y, z) => lowerFace(x, y, z) && y < 0.115 + 0.08 * sm(0.07, 0.14, Math.abs(x)) && !mouthHole(x, y, z), (x, y) => 1.035 + 0.02 * sm(0.07, 0.0, y), mat, true); stache(0.02, 0.012); break;
    case 'full':
      shell((x, y, z) => lowerFace(x, y, z) && !mouthHole(x, y, z), (x, y) => 1.05 + 0.07 * sm(0.1, 0.0, y), mat, true); stache(0.026, 0.016, 0.7);
      add(lockGeo([v3(0, 0.03, faceZ(0, 0.03) + 0.005), v3(0, -0.012, faceZ(0, 0.02) + 0.04), v3(0, -0.06, 0.12), v3(0, -0.095, 0.1)], { w: 0.06, tip: 0.35, flat: 0.8, blunt: 3 }), mat, g, true);
      break;
    default: break;
  }
  combine(g, items);
  return g;
}
