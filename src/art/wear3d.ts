/**
 * The wardrobe on the new bodies.
 *
 * The wardrobe already says what every garment is in its own terms: a zone (torso, arm, leg), a height and an angle round it. So nothing is redrawn garment by
 * garment. Here each texel of the body's own texture is told where it sits in those terms (worked out once per body from the skeleton), and an outfit is then
 * painted by looking each texel up in the wardrobe's painted pictures. The body's texture layout has no overlaps, so left and right can differ (a chest patch
 * stays on one side), and edges are as fine as the picture, not as coarse as the mesh.
 */
import * as THREE from 'three';
import { paintCanvas, type PartSpec } from './dress.ts';
import type { Dressed, Op } from './wardrobe.ts';

const SIZE = 1024;
/** what a texel ends up as: nothing on it, the inner clothes, the outer layer, or footwear */
export const BARE = 0, INNER = 1, OUTER = 2, BOOT = 3;
const SPEC: Record<'torso' | 'arm' | 'leg', PartSpec> = {
  torso: { zone: 'torso', y0: -0.165, y1: 0.6, w: 512, h: 512, rad: 0.17 }, arm: { zone: 'arm', y0: 0, y1: 0.72, w: 192, h: 512, rad: 0.05 }, leg: { zone: 'leg', y0: 0, y1: 0.9, w: 256, h: 640, rad: 0.07 },
};
const ZONES = ['torso', 'arm', 'leg'] as const;

/** straight lines through the points given, carried on at both ends */
const track = (pts: [number, number][]) => (x: number) => {
  let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
  const a = pts[i], b = pts[i + 1]; return a[1] + (b[1] - a[1]) * ((x - a[0]) / (b[0] - a[0]));
};
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const DEG = 180 / Math.PI;

export interface Joints { (name: string): THREE.Vector3 }
export interface Sheet { zone: Uint8Array; at: Float32Array; from: Int32Array }

/** where on the wardrobe's zones each point of a body lies; `at` gives [picture column share, height] */
export function zonesOf(pos: ArrayLike<number>, at: Joints) {
  const arm0 = at('upperarm_l'), elbow = at('lowerarm_l'), wrist = at('hand_l'), neckY = at('neck_01').y, pelvisY = at('pelvis').y;
  const thigh = at('thigh_l'), knee = at('calf_l'), ankle = at('foot_l');
  const armX = Math.abs(arm0.x), armY = arm0.y, crotch = thigh.y - 0.085;
  // the trunk's width and depth at each height, so angles are measured round it as round an oval
  const STEP = 0.02, rows = new Map<number, [number, number, number]>();
  for (let i = 0; i < pos.length; i += 3) {
    const x = Math.abs(pos[i]), y = pos[i + 1], z = pos[i + 2];
    if (x > armX - 0.01 || y < crotch - 0.05 || y > neckY + 0.09) continue;
    const k = Math.round(y / STEP), r = rows.get(k) ?? rows.set(k, [0.02, 9, -9]).get(k)!;
    r[0] = Math.max(r[0], x); r[1] = Math.min(r[1], z); r[2] = Math.max(r[2], z);
  }
  const keys = [...rows.keys()].sort((a, b) => a - b);
  const table = keys.map((k) => {
    let w = 0, z0 = 0, z1 = 0, n = 0;
    for (let d = -3; d <= 3; d++) { const r = rows.get(k + d); if (r) { w += r[0]; z0 += r[1]; z1 += r[2]; n++; } }
    return [k * STEP, w / n, (z0 + z1) / n / 2, (z1 - z0) / n / 2] as const;
  });
  const oval = (y: number) => {
    let i = 0; while (i < table.length - 2 && y > table[i + 1][0]) i++;
    const a = table[i], b = table[i + 1], k = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
    return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, Math.max(0.03, a[3] + (b[3] - a[3]) * k)];
  };
  // heights: the wardrobe's (measured up from the hips) against this body's own landmarks
  const height = track([[crotch, -0.14], [pelvisY, -0.02], [pelvisY + 0.09, 0.055], [armY - 0.085, 0.33], [armY, 0.455], [neckY + 0.0, 0.535], [neckY + 0.032, 0.6]]);
  /** the neckline rides lower at the throat than at the nape */
  const collar = (z: number) => 0.028 - 0.3 * Math.max(-0.02, z);
  const along = track([[armX, 0], [Math.abs(elbow.x), 0.29], [Math.abs(wrist.x), 0.57], [Math.abs(wrist.x) + 0.19, 0.74]]);
  const down = track([[0, 0], [thigh.y - knee.y, 0.44], [thigh.y - ankle.y, 0.865]]);
  return (x: number, y: number, z: number, out: [number, number, number]) => {
    const ax = Math.abs(x), s = x >= 0 ? 1 : -1;
    if (y > armY - 0.2 && ax > armX - 0.012 + Math.max(0, armY - y) * 0.55) { // an arm (it stands straight out, so |x| runs along it)
      const t = clamp((ax - armX) / (Math.abs(wrist.x) - armX), 0, 1), cy = armY + (wrist.y - armY) * t, cz = arm0.z + (wrist.z - arm0.z) * t;
      out[0] = 1; out[1] = 0.5 + Math.atan2(z - cz, y - cy) * DEG / 360; out[2] = Math.max(0.001, along(ax)); return out;
    }
    if (y < crotch + Math.max(0, ax - 0.04) * 0.25 && ax < armX + 0.05) { // a leg
      const k = clamp((thigh.y - y) / (thigh.y - ankle.y), 0, 1), cx = Math.abs(thigh.x) + (Math.abs(ankle.x) - Math.abs(thigh.x)) * k;
      const cz = y > knee.y ? thigh.z + (knee.z - thigh.z) * clamp((thigh.y - y) / (thigh.y - knee.y), 0, 1) : knee.z + (ankle.z - knee.z) * clamp((knee.y - y) / (knee.y - ankle.y), 0, 1);
      out[0] = 2; out[1] = 0.5 + Math.atan2(z - cz, s * x - cx) * DEG / 360; out[2] = Math.max(0.001, down(thigh.y - y)); return out;
    }
    const [w, zc, d] = oval(y);
    out[0] = 0; out[1] = 0.5 + Math.atan2(x / w, (z - zc) / d) * DEG / 360;
    let h = height(y);
    if (y > neckY - 0.09) h = height(y - collar(z) * clamp((y - (neckY - 0.09)) / 0.09, 0, 1)); // ease into the collar line
    out[2] = y > neckY + 0.09 ? 9 : h; return out; // (above the collar is all skin)
  };
}

/** lay the body's triangles out in its texture and note, for every texel, where on the wardrobe's zones it is */
export function sheetOf(geo: THREE.BufferGeometry, at: Joints, skip: (x: number, y: number, z: number) => boolean): Sheet {
  const pos = geo.getAttribute('position').array as ArrayLike<number>, uv = geo.getAttribute('uv'), ix = geo.getIndex()!.array, where = zonesOf(pos, at);
  const zone = new Uint8Array(SIZE * SIZE).fill(255), where_ = new Float32Array(SIZE * SIZE * 2), tmp: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < ix.length; i += 3) {
    const v = [ix[i], ix[i + 1], ix[i + 2]], u = v.map((k) => uv.getX(k) * SIZE - 0.5), w = v.map((k) => uv.getY(k) * SIZE - 0.5);
    const den = (u[1] - u[0]) * (w[2] - w[0]) - (u[2] - u[0]) * (w[1] - w[0]); if (Math.abs(den) < 1e-9) continue;
    // which zone the whole triangle is in is decided at its middle, so angles never wrap across a zone boundary
    for (let y = Math.max(0, Math.floor(Math.min(...w))); y <= Math.min(SIZE - 1, Math.ceil(Math.max(...w))); y++) for (let x = Math.max(0, Math.floor(Math.min(...u))); x <= Math.min(SIZE - 1, Math.ceil(Math.max(...u))); x++) {
      const b = ((x - u[0]) * (w[2] - w[0]) - (u[2] - u[0]) * (y - w[0])) / den, c = ((u[1] - u[0]) * (y - w[0]) - (x - u[0]) * (w[1] - w[0])) / den, a = 1 - b - c;
      if (a < -0.02 || b < -0.02 || c < -0.02) continue;
      const p = [0, 1, 2].map((k) => a * pos[v[0] * 3 + k] + b * pos[v[1] * 3 + k] + c * pos[v[2] * 3 + k]);
      if (skip(p[0], p[1], p[2])) continue;
      where(p[0], p[1], p[2], tmp);
      const n = y * SIZE + x; zone[n] = tmp[0]; where_[n * 2] = tmp[1]; where_[n * 2 + 1] = tmp[2];
    }
  }
  // the gutters between islands copy their nearest neighbour, so no seam shows when the texture is filtered
  const from = new Int32Array(SIZE * SIZE).map((_, i) => (zone[i] === 255 ? -1 : i));
  for (let r = 0; r < 4; r++) {
    const was = from.slice();
    for (let i = 0; i < was.length; i++) if (was[i] < 0) for (const d of [-1, 1, -SIZE, SIZE]) { const j = i + d; if (j >= 0 && j < was.length && was[j] >= 0) { from[i] = was[j]; break; } }
  }
  return { zone, at: where_, from };
}

export interface Picture { texture: THREE.DataTexture; layerAt: (u: number, v: number) => number }

export interface Extras {
  /** a shoe's colour and how far up the leg it comes, measured down from the hip */
  boot?: { col: string; from: number };
  /** painted last, straight onto the skin: stubble and the like */
  skin?: (x: Uint8Array) => void;
}

/** the operations an outfit puts on each zone, in the order they go on */
export function layersOf(d: Dressed): { inner: Op[]; outer: Op[] } {
  const belt: Op[] = d.belt ? [{ z: 'torso', k: 'band', y0: 0.015, y1: 0.065, col: d.belt.col }, { z: 'torso', k: 'band', y0: 0.02, y1: 0.06, col: '#c9ced8', az: 0, hw: 9 }, { z: 'torso', k: 'band', y0: 0.03, y1: 0.05, col: d.belt.col, az: 0, hw: 5 }] : [];
  const glove: Op[] = d.glove ? [{ z: 'arm', k: 'band', y0: 0.53, y1: 0.8, col: d.glove }] : [];
  const neck: Op[] = d.neck && d.neck !== '@skin' ? [{ z: 'torso', k: 'band', y0: 0.5, y1: 0.58, col: d.neck }] : [];
  return { inner: [...d.inner.torso, ...d.inner.arm, ...d.inner.leg, ...neck, ...belt, ...glove], outer: d.outer.on ? [...d.outer.torso, ...d.outer.arm] : [] };
}

/** paint an outfit over the body's texture space; where nothing is worn the picture is clear and the skin shows */
export function paintOutfit(sheet: Sheet, d: Dressed | null, extras: Extras = {}): Picture {
  const data = new Uint8Array(SIZE * SIZE * 4), layer = new Uint8Array(SIZE * SIZE);
  if (d) {
    const L = layersOf(d), pixels = (ops: Op[]) => ZONES.map((z) => paintCanvas(SPEC[z], ops, '').getContext('2d')!.getImageData(0, 0, SPEC[z].w, SPEC[z].h).data);
    const inner = pixels(L.inner), outer = d.outer.on ? pixels(L.outer) : null, b = extras.boot, boot = b ? new THREE.Color(b.col).getHex(THREE.SRGBColorSpace) : 0;
    const sleeve = d.outer.sleeve;
    for (let i = 0; i < SIZE * SIZE; i++) {
      const j = sheet.from[i]; if (j < 0) continue;
      const z = sheet.zone[j], s = SPEC[ZONES[z]], u = sheet.at[j * 2], h = sheet.at[j * 2 + 1];
      if (b && z === 2 && h >= b.from) { data[i * 4] = boot >> 16; data[i * 4 + 1] = (boot >> 8) & 255; data[i * 4 + 2] = boot & 255; data[i * 4 + 3] = 255; layer[i] = BOOT; continue; }
      const row = Math.floor((1 - (h - s.y0) / (s.y1 - s.y0)) * s.h); if (row < 0 || row >= s.h) continue;
      const k = (row * s.w + Math.min(s.w - 1, Math.max(0, Math.floor(u * s.w)))) * 4;
      // an outer layer ends at its own hem and cuff
      const inOuter = outer && z !== 2 && !(z === 1 && h > sleeve) && !(z === 0 && h < d.outer.hem) && outer[z][k + 3] > 127;
      const src = inOuter ? outer![z] : inner[z];
      if (src[k + 3] > 127) { data[i * 4] = src[k]; data[i * 4 + 1] = src[k + 1]; data[i * 4 + 2] = src[k + 2]; data[i * 4 + 3] = 255; layer[i] = inOuter ? OUTER : INNER; }
    }
  }
  extras.skin?.(data);
  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace; texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.anisotropy = 4; texture.needsUpdate = true;
  return { texture, layerAt: (u, v) => layer[clamp(Math.floor(v * SIZE), 0, SIZE - 1) * SIZE + clamp(Math.floor(u * SIZE), 0, SIZE - 1)] };
}
export const SHEET_SIZE = SIZE;
